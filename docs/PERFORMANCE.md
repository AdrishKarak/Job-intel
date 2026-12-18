# Performance & Quota Guide (`ai-job-intelligence`)

This document describes the scheduling, resource budgets, safety controls, and monitoring checks that keep `job-intel` well within **Vercel Hobby Fluid Compute** limits (**4 CPU-hours/month Active CPU**, **max 300s duration**).

---

## 1. Cron Schedule & Inngest Functions

All functions are served from [`apps/web/app/api/inngest/route.ts`](../apps/web/app/api/inngest/route.ts) (`runtime = "nodejs"`, `maxDuration = 60`).

| Function ID | Trigger | Retries | Concurrency | Purpose |
|---|---|---|---|---|
| `periodic-job-sync` | `JOB_SYNC_CRON` (default `0 17 * * *`, 1×/day at 17:00 UTC) + `job-intel/sync.requested` | `0` | `1` | Orchestrator: selects active users & a rotating batch of 15 companies ordered by `updatedAt asc`, fans out `job-intel/sync.user`. |
| `sync-user-jobs-worker` | `job-intel/sync.user` | `1` | `1` (throttled `2/1m`) | Worker: bounded discovery → unscored-only scoring → optional `step.ai.infer` explanations. |
| `daily-job-report-trigger` | `0 19 * * *` (1×/day at 19:00 UTC / 12:30 AM IST) | `1` | `1` | Per-user daily intelligence summary email + Excel attachment. |
| `daily-health-summary` | `0 8 * * *` (1×/day at 08:00 UTC) | `1` | `1` | 6 lightweight DB count queries + operator health email. |

---

## 2. Environment Variables & Safety Controls

| Env Var | Default | Purpose |
|---|---|---|
| `JOB_SYNC_ENABLED` | `true` | **Kill switch.** Set to `false` in Vercel to immediately skip `periodic-job-sync` and `sync-user-jobs-worker` with zero DB queries. |
| `JOB_SYNC_CRON` | `0 17 * * *` | Override cron expression for `periodic-job-sync` (requires Inngest Sync after changing). |
| `SYNC_MAX_EXTERNAL_CALLS` | `25` | Max outbound ATS/scraper requests per sync run. |
| `SYNC_MAX_LLM_CALLS` | `8` | Max LLM explanation calls per sync run (jobs scoring `< 55%` always use deterministic templates). |
| `SYNC_MAX_RUNTIME_MS` | `42000` | Soft run-level deadline (leaves ~18s buffer inside `maxDuration = 60`). |
| `SYNC_CIRCUIT_BREAKER_THRESHOLD` | `3` | Consecutive failures before auto-pausing sync for 24h (`SYNC_CIRCUIT_BREAKER_COOLDOWN_MS`). |
| `ALERT_EMAIL` | `SMTP_FROM` | Recipient for circuit-breaker failure alerts. |
| `DRY_RUN` | `false` | Set `true` to validate sync/cron planning without external HTTP calls, LLM calls, or DB writes. |
| `INNGEST_AI_GATEWAY_ENABLED` | `false` | Set `true` to offload batched Gemini explanations to `step.ai.infer` (0ms Vercel wait time). |
| `ALLOW_PREVIEW_INNGEST` | `false` | Blocks Vercel `preview` deployments (`VERCEL_ENV=preview`) from executing cron functions. |
| `LOG_LEVEL` | `info` | Set `warn` or `error` in production to trim JSON logging CPU. |

---

## 3. Built-in Guards

1. **Unchanged-Job Skip**: `searchAndSyncJobs` preloads `(companyId, externalId)` snapshots in one query and skips `prisma.job.update` when title, location, remote flag, salary, and URL have not changed.
2. **Unscored-Only Scoring**: `scoreJobsForUser` only loads `matchScore: null` jobs by default (`take: 25`) unless explicit `jobIds` or `force: true` are passed.
3. **Hard Outbound Timeouts**: All ATS connectors (`10s`, fast-fail on `4xx`), Remotive/Arbeitnow (`8s`), Firecrawl (`6s`), Scrape.do (`8s`), Direct Fetch (`4s`), Gemini (`12s`), Embeddings (`8s`), and Groq (`10s`) have hard timeouts.
4. **Edge Middleware Exclusion**: `apps/web/middleware.ts` excludes `/api/inngest`, `/api/health-db`, `/api/webhooks`, and static assets so Clerk Edge middleware never runs on background callbacks.

---

## 4. How to Monitor Usage

### Vercel Dashboard
1. **Project → Observability → Functions → `/api/inngest`**:
   - **Timeout Rate**: target `0%` (was `76.9%`).
   - **Active CPU P75**: target `< 2–4s` per step invocation (was `15s`).
   - **Invocations**: target `~4–6/day` across all crons (was `~26/day` with retry storms).
2. **Account → Usage → Fluid Active CPU & Edge**:
   - Confirm `job-intel` daily Active CPU drops from `5–9 min/day` to `< 1 min/day` (`< 20–30 min/month`).
   - Confirm Edge CPU drops sharply after excluding `/api/inngest`.

### Inngest Dashboard (`ai-job-intelligence`)
1. **Runs**: confirm `periodic-job-sync` and `sync-user-jobs-worker` show **Completed** (`0%` failure rate).
2. **Steps per Run**: `sync-user-jobs-worker` shows separate steps (`discover-ats-batch`, `score-new-jobs`, plus optional AI gateway steps) rather than a single failing step.
3. **SDK Request Throughput**: no longer spikes to `5` requests per run (no 4× retry storms).
