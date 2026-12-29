# Performance, Operations & Quota Guide (`ai-job-intelligence`)

This document describes the current scheduling, resource budgets, safety controls, BYOK configuration, database retention, and monitoring setup that keep `job-intel` fast and well within **Vercel Hobby Fluid Compute** limits (**4 CPU-hours/month Active CPU**, **max 300s duration**).

---

## 1. Cron Schedule & Inngest Functions

All functions are served from [`apps/web/app/api/inngest/route.ts`](../apps/web/app/api/inngest/route.ts) (`runtime = "nodejs"`, `maxDuration = 60`).

| Function ID | Trigger | Retries | Concurrency | Checkpointing | Purpose |
|---|---|---|---|---|---|
| `periodic-job-sync` | `JOB_SYNC_CRON` (default `0 17 * * *`, 1×/day at 17:00 UTC) + `job-intel/sync.requested` | `0` | `1` | `false` (each step gets its own fresh `60s` request) | Auto-purges expired `DISCOVERED` jobs (`> 15 days`), selects a balanced batch of `18` native ATS + `4` Firecrawl/crawl companies ordered by `updatedAt asc`, and runs direct per-user `discover-ats-${userId}` and `score-jobs-${userId}` steps. |
| `sync-user-jobs-worker` | `job-intel/sync.user` | `1` | `1` (throttled `2/1m`) | default | Retained legacy event worker for any manually queued `job-intel/sync.user` events. |
| `daily-job-report-trigger` | `0 19 * * *` (1×/day at 19:00 UTC / 12:30 AM IST) | `1` | `1` | default | Per-user daily intelligence summary email + Excel attachment. |
| `daily-health-summary` | `0 8 * * *` (1×/day at 08:00 UTC) | `1` | `1` | default | 6 lightweight DB count queries + operator health email. |

> **Why direct per-user steps instead of `step.sendEvent` fan-out?**
> After adding a new worker function (`sync-user-jobs-worker`), `periodic-job-sync` dropped events until Inngest Cloud was manually re-synced. Running `discover-ats-${userId}` and `score-jobs-${userId}` directly inside `periodic-job-sync` with `checkpointing: false` ensures automatic discovery works immediately after every Vercel deploy while still giving each step its own `60s` execution budget.

---

## 2. Environment Variables & Safety Controls

| Env Var | Default | Purpose |
|---|---|---|
| `JOB_SYNC_ENABLED` | `true` | **Kill switch.** Set to `false` in Vercel to immediately skip `periodic-job-sync` with zero DB queries. |
| `JOB_SYNC_CRON` | `0 17 * * *` | Override cron expression for `periodic-job-sync` (requires Inngest Sync after changing). |
| `SYNC_MAX_EXTERNAL_CALLS` | `32` | Max outbound ATS/scraper requests per sync run (fits 18 native + 4 crawl + open platforms). |
| `SYNC_MAX_LLM_CALLS` | `8` | Max LLM explanation calls per sync run (jobs scoring `< 55%` always use deterministic templates). |
| `SYNC_MAX_RUNTIME_MS` | `42000` | Soft run-level deadline (leaves ~18s buffer inside `maxDuration = 60`). |
| `SYNC_CIRCUIT_BREAKER_THRESHOLD` | `3` | Consecutive failures before auto-pausing sync for 24h (`SYNC_CIRCUIT_BREAKER_COOLDOWN_MS`). |
| `ALERT_EMAIL` | `SMTP_FROM` | Recipient for circuit-breaker failure alerts. |
| `DRY_RUN` | `false` | Set `true` to validate sync/cron planning without external HTTP calls, LLM calls, or DB writes. |
| `INNGEST_AI_GATEWAY_ENABLED` | `false` | Set `true` to offload batched Gemini explanations to `step.ai.infer` (0ms Vercel wait time). |
| `ALLOW_PREVIEW_INNGEST` | `false` | Blocks Vercel `preview` deployments (`VERCEL_ENV=preview`) from executing cron functions. |
| `LOG_LEVEL` | `info` | Set `warn` or `error` in production to trim JSON logging CPU. |
| `FIRECRAWL_API_KEY`, `FIRECRAWL_API_KEY2`, `FIRECRAWL_API_KEY3` | — | Firecrawl **v2** (`/v2/scrape`) failover key pool (v1 returns HTTP `410`). Rotates automatically on `401`/`402`/`403`/`429`. |
| `BYOK_ENCRYPTION_KEY` | — | **Required for BYOK.** 32-byte key (64 hex chars or base64) used for AES-256-GCM encryption of user-provided LLM API keys (`user_api_keys`). Keep backed up; changing it requires users to re-enter saved keys. |

---

## 3. Data Retention, BYOK Isolation & Scraping

- **15-Day Job Retention (`JOB_RETENTION_DAYS = 15`)**:
  - Newly discovered jobs set `expiresAt = discoveredAt + 15 days`.
  - Both `periodic-job-sync` (`load-sync-plan`) and the manual `Cleanup (15d)` button (`jobs.cleanupExpired`) delete `status: "DISCOVERED"` jobs where `expiresAt <= now` OR `discoveredAt <= 15 days ago`. Tracked/saved/applied jobs are never auto-deleted.
- **Balanced Company Rotation**:
  - `selectBalancedCompanies({ maxNative: 18, maxCrawl: 4 })` queries least-recently-updated companies (`updatedAt asc`) and prevents slow/custom crawl sites from starving fast native ATS boards (`Greenhouse`, `Lever`, `Ashby`, `Workday`, `SmartRecruiters`, `Workable`).
- **Firecrawl v2 Failover**:
  - Upgraded from deprecated `/v1/scrape` (`HTTP 410`) to `/v2/scrape` with support for `FIRECRAWL_API_KEY3` / `FIRECRAWL_API_KEY_3` and automatic cooldown rotation across up to 5 keys.
- **BYOK (Bring Your Own Key)**:
  - Users can configure a **Main** and optional **Backup** LLM key on `/profile` (`GEMINI`, `GROQ`, `OPENAI`, `ANTHROPIC`, `OPENROUTER`) with optional model overrides and live connectivity testing.
  - Keys are encrypted at rest with AES-256-GCM in the separate `user_api_keys` table and decrypted only in server memory (never passed into Inngest step payloads or returned raw to the browser).
  - **Strict isolation**: whenever a user saves at least one key slot (`hasUserKeys === true`), platform env keys (`geminiKeyPool` / `groqKeyPool` / platform embeddings) are **completely bypassed** — even if decryption or both user keys fail.

---

## 4. API, Database & Frontend Speed Optimizations

- **Region Co-Location**: `apps/web/app/api/trpc/[trpc]/route.ts` and `apps/web/app/api/health-db/route.ts` pin `preferredRegion = "sin1"` to stay co-located with Neon Postgres (`ap-southeast-1`).
- **Reduced DB Round-Trips (`dashboard.getSummary`)**:
  - Collapses `jobs` + `companies` + `job_skills` + `skills` into a single parameterized SQL `LEFT JOIN` query (benchmarked **1.9× faster**: `800 ms → 424 ms` vs Prisma's 4 sequential queries).
  - Drops nested `job`/`company` joins on `applicationStatusHistory` (resolved from `rawJobs` in memory).
  - Bundles page 1 of `topMatches` in `getSummary` (`getTopMatches` only runs for `page > 1`).
- **Atomic CRM Status Writes & Optimistic UI**:
  - `jobs.updateStatus` wraps `job.update` + `applicationStatusHistory.create` in a single `$transaction`.
  - `JobDetailPanel` applies optimistic React Query updates with automatic rollback on error.
- **Edge Middleware Exclusion**:
  - `apps/web/middleware.ts` excludes `_next`, **`_vercel`** (Vercel Analytics & Speed Insights beacons), `api/inngest`, `api/health-db`, `api/webhooks`, and static assets from Clerk Edge middleware.
- **Observability**:
  - `@vercel/analytics` and `@vercel/speed-insights` are mounted in `apps/web/app/layout.tsx` (using `/next` entrypoints).
- **Nav-Hover Prefetching**:
  - `HomeHeader` prefetches Dashboard/CRM/Profile tRPC queries on link hover/focus (deduped by `TRPCProvider`'s `staleTime: 60s`).

---

## 5. Built-in Guards

1. **Unchanged-Job Skip**: `searchAndSyncJobs` preloads `(companyId, externalId)` snapshots in one query and skips `prisma.job.update` when posting fields are unchanged.
2. **Unscored-Only Scoring**: `scoreJobsForUser` only loads `matchScore: null` jobs by default (`maxJobs: 20` per cron run) unless explicit `jobIds` or `force: true` are passed.
3. **Hard Outbound Timeouts**: All ATS connectors (`10s`, fast-fail on `4xx`), Remotive/Arbeitnow (`8s`), Firecrawl (`6s`), Scrape.do (`8s`), Direct Fetch (`4s`), Gemini (`12s`), Embeddings (`8s`), Groq/OpenAI/Anthropic/OpenRouter (`10s–12s`, `25s` for resume parsing).
4. **In-Process Caching**: `userCache` (60s), `userFitCache` (60s), embedding cache (250 entries), explanation cache, and `TRPCProvider` (`staleTime: 60s`, `gcTime: 10m`, `refetchOnWindowFocus: false`).

---

## 6. How to Monitor Usage

### Vercel Dashboard
1. **Project → Observability → Functions → `/api/inngest`**:
   - **Timeout Rate**: target `0%` (was `76.9%`).
   - **Active CPU P75**: target `< 2–4s` per step invocation (was `15s`).
   - **Invocations**: target `~4–6/day` across all crons (was `~26/day` with retry storms).
2. **Project → Speed Insights & Web Analytics**:
   - Monitor real page load Web Vitals and traffic (enabled via `<Analytics />` and `<SpeedInsights />`).
3. **Account → Usage → Fluid Active CPU & Edge**:
   - Confirm `job-intel` daily Active CPU stays well under `1 min/day` (`< 20–30 min/month`).

### Inngest Dashboard (`ai-job-intelligence`)
1. **Runs**: confirm `periodic-job-sync` runs **once daily at 17:00 UTC** and shows separate completed steps (`load-sync-plan`, `discover-ats-*`, `score-jobs-*`).
2. **SDK Request Throughput**: no longer spikes to `5` requests per run (no 4× retry storms).

> **Note on Neon cold starts**: On Neon Free, compute suspends after ~5 minutes of inactivity. Warm queries execute in ~`3 ms` from `sin1`, while the first request after idle pays a ~`1.5–2.7s` wakeup latency.
