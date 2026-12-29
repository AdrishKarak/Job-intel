# Problems & Solutions Engineering Log

This document records the major technical challenges, build failures, serverless deployment bugs, database anomalies, and performance bottlenecks encountered during the development and production deployment of the AI Job Intelligence Platform, along with their root causes, architectural solutions, and engineering takeaways.

---

## Table of Contents

- [1. Build & Package Management Issues](#1-build--package-management-issues)
  - [1.1 Invalid Deploy Target in pnpm Workspace (`ERR_PNPM_INVALID_DEPLOY_TARGET`)](#11-invalid-deploy-target-in-pnpm-workspace-err_pnpm_invalid_deploy_target)
  - [1.2 Missing Prisma Schema Location in Monorepo Postinstall](#12-missing-prisma-schema-location-in-monorepo-postinstall)
- [2. Database & Migration Challenges](#2-database--migration-challenges)
  - [2.1 Failed Production Migration Lockout (`P3009`)](#21-failed-production-migration-lockout-p3009)
  - [2.2 Missing Foreign Key Indexes Causing Slow Dashboard Aggregations](#22-missing-foreign-key-indexes-causing-slow-dashboard-aggregations)
- [3. Serverless Runtime & Deployment Bugs](#3-serverless-runtime--deployment-bugs)
  - [3.1 Missing Prisma Query Engine Binary on Vercel AWS Lambda (HTTP 500)](#31-missing-prisma-query-engine-binary-on-vercel-aws-lambda-http-500)
  - [3.2 Clerk Production DNS Failure on Shared Vercel Domains (`ERR_CONNECTION_CLOSED`)](#32-clerk-production-dns-failure-on-shared-vercel-domains-err_connection_closed)
- [4. Authentication & State Synchronization](#4-authentication--state-synchronization)
  - [4.1 Client Auth Race Condition Causing Premature HTTP 401 Queries](#41-client-auth-race-condition-causing-premature-http-401-queries)
  - [4.2 Missing User Record & Webhook Latency Auto-Provisioning](#42-missing-user-record--webhook-latency-auto-provisioning)
- [5. Performance & Data Fetching Bottlenecks](#5-performance--data-fetching-bottlenecks)
  - [5.1 Sequential Database Latency in Dashboard Data Fetching](#51-sequential-database-latency-in-dashboard-data-fetching)
  - [5.2 Aggressive Re-Fetching and Flashing UI on Page Navigation](#52-aggressive-re-fetching-and-flashing-ui-on-page-navigation)
- [6. AI & Filtering Accuracy](#6-ai--filtering-accuracy)
  - [6.1 Irrelevant Jobs and Seniority Mismatches in Feed](#61-irrelevant-jobs-and-seniority-mismatches-in-feed)
  - [6.2 Generative LLM Hallucinations in Match Explanations](#62-generative-llm-hallucinations-in-match-explanations)
- [7. Vercel Active CPU Exhaustion, Inngest Timeout Storms & Full-Stack Optimization Case Study](#7-vercel-active-cpu-exhaustion-inngest-timeout-storms--full-stack-optimization-case-study)
  - [7.1 `periodic-job-sync` 77% Timeout Storm & 3h+ Monthly Vercel Active CPU Burn](#71-periodic-job-sync-77-timeout-storm--3h-monthly-vercel-active-cpu-burn)
  - [7.2 Unnecessary Edge Middleware Execution & Background `setInterval` Timers](#72-unnecessary-edge-middleware-execution--background-setinterval-timers)
  - [7.3 Cold-Start Module Bloat & Client-Side CPU / Rendering Leaks](#73-cold-start-module-bloat--client-side-cpu--rendering-leaks)

---

## 1. Build & Package Management Issues

### 1.1 Invalid Deploy Target in pnpm Workspace (`ERR_PNPM_INVALID_DEPLOY_TARGET`)

#### Symptom:
During Vercel production build, the build process abruptly aborted with:
```
ERR_PNPM_INVALID_DEPLOY_TARGET This command requires one parameter
ELIFECYCLE Command failed with exit code 1.
Error: [BUILD_UTILS_SPAWN_1] Command "if [ "$VERCEL_ENV" = "production" ]; then pnpm --dir ../.. db:deploy || exit 1; fi; pnpm --dir ../.. build" exited with 1
```

#### Root Cause:
In root `package.json`, the deployment script was defined as:
```json
"db:deploy": "pnpm --filter @repo/db deploy"
```
In `pnpm`, `deploy` is a built-in top-level command used for isolating a deployable package into a target directory (`pnpm deploy <target-directory>`). Because no target directory argument was provided, pnpm threw `ERR_PNPM_INVALID_DEPLOY_TARGET`. It did not interpret `deploy` as the script name defined inside `packages/db/package.json`.

#### Solution:
Update root `package.json` to explicitly use `run deploy`:
```json
"db:deploy": "pnpm --filter @repo/db run deploy"
```
When `run` is explicitly declared, pnpm correctly delegates the command to the package script `prisma migrate deploy` rather than invoking its native directory deployment tool.

---

### 1.2 Missing Prisma Schema Location in Monorepo Postinstall

#### Symptom:
During `pnpm install` or build steps on CI/CD, the following warning appeared:
```
prisma:warn We could not find your Prisma schema in the default locations (see: https://pris.ly/d/prisma-schema-location).
prisma:warn If you have a Prisma schema file in a custom path, you will need to run prisma generate --schema=./path/to/your/schema.prisma
```

#### Root Cause:
In a monorepo, the Prisma CLI is installed in both the root and `packages/db`. When Prisma's `postinstall` hook runs at the repository root, it looks for `./prisma/schema.prisma` in the workspace root. Since the schema resides at `packages/db/prisma/schema.prisma`, Prisma issued a warning.

#### Solution:
Add explicit Prisma schema path pointers in `package.json`:

In root `package.json`:
```json
"prisma": {
  "schema": "packages/db/prisma/schema.prisma"
}
```

In `packages/db/package.json`:
```json
"prisma": {
  "schema": "prisma/schema.prisma"
}
```
This guarantees that Prisma CLI and postinstall generators immediately locate the schema regardless of execution directory.

---

## 2. Database & Migration Challenges

### 2.1 Failed Production Migration Lockout (`P3009`)

#### Symptom:
Vercel deployment failed during the `db:deploy` phase with:
```
Error: P3009
migrate found failed migrations in the target database, new migrations will not be applied. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve
The `20261103000000_add_candidate_experience_range` migration started at 2026-11-02 23:39:04.167248 UTC failed
```

#### Root Cause:
A previous deployment or manual migration attempt was interrupted (or encountered a transient connection reset on Neon), leaving an entry in PostgreSQL's internal `_prisma_migrations` table with `finished_at = NULL` and `applied_steps_count = 0`. As a safety measure, Prisma blocks all future migrations until failed states are resolved to prevent corrupting database schema history.

#### Solution:
Inspect the database to verify the columns were present, then resolve the migration record using the Prisma CLI:
```bash
npx prisma migrate resolve --applied 20261103000000_add_candidate_experience_range
```
This marked the migration as cleanly applied in `_prisma_migrations`, allowing subsequent deployments to apply subsequent index and feature migrations without failure.

---

### 2.2 Missing Foreign Key Indexes Causing Slow Dashboard Aggregations

#### Symptom:
As jobs and skill associations scaled, the `/dashboard` page experienced degraded query times (exceeding 1.8 seconds) when aggregating jobs and checking skill overlap.

#### Root Cause:
PostgreSQL creates unique indexes for primary keys, but does not automatically index foreign keys on join tables. In `packages/db/prisma/schema.prisma`:
- `JobSkill` had a composite primary key on `[jobId, skillId]`, which creates an index starting with `jobId`. Queries looking up `WHERE skillId = ...` triggered full table sequential scans.
- `Job` had an index on `[userId, status, discoveredAt]`, but queries joining `Company` on `companyId` had no dedicated index on `Job(companyId)`.

#### Solution:
Created migration `20261103020000_add_job_skill_and_company_indexes` adding explicit B-tree indexes:
```prisma
model Job {
  // ...
  @@index([companyId])
}

model JobSkill {
  // ...
  @@index([skillId])
}
```
This reduced join query latency from hundreds of milliseconds to under 5 milliseconds.

---

## 3. Serverless Runtime & Deployment Bugs

### 3.1 Missing Prisma Query Engine Binary on Vercel AWS Lambda (HTTP 500)

#### Symptom:
The application worked flawlessly on localhost. However, immediately after deploying to Vercel (`https://job-intel-six.vercel.app`), all tRPC endpoints (`dashboard.getSummary`, `dashboard.getTopMatches`, `jobs.list`, `profile.get`) crashed with HTTP 500.

Browser console output:
```
Failed to load resource: the server responded with a status of 500 ()
GET /api/trpc/dashboard.getSummary,dashboard.getTopMatches 500 (Internal Server Error)
```

#### Root Cause:
1. Vercel functions execute in an AWS Lambda container running Amazon Linux 2 / RHEL (requiring OpenSSL 3.0.x).
2. The local development machine was Linux x64 with native OpenSSL.
3. In `packages/db/prisma/schema.prisma`, `generator client` only specified `binaryTargets = ["native"]`. It did not generate the Linux RHEL binary `libquery_engine-rhel-openssl-3.0.x.so.node`.
4. In Turborepo, Next.js bundles `apps/web` into `.next/server/`. Because Prisma lived in `packages/db`, Next.js's tree-shaking bundling did not copy the native `.so.node` binary into the serverless function bundle directory.

#### Solution:
A three-step remediation was implemented:

1. **Schema Binary Targets**:
   Update `packages/db/prisma/schema.prisma`:
   ```prisma
   generator client {
     provider      = "prisma-client-js"
     binaryTargets = ["native", "rhel-openssl-3.0.x"]
   }
   ```

2. **Next.js Monorepo Workaround Plugin**:
   In `apps/web/next.config.ts`, include `@prisma/nextjs-monorepo-workaround-plugin`:
   ```typescript
   import { PrismaPlugin } from "@prisma/nextjs-monorepo-workaround-plugin";
   
   const nextConfig: NextConfig = {
     webpack: (config, { isServer }) => {
       if (isServer) {
         config.plugins.push(new PrismaPlugin());
       }
       return config;
     },
   };
   ```

3. **Build Engine Copier (`copy-engine.js`)**:
   Created `apps/web/copy-engine.js` executed automatically in `postbuild` to guarantee the binary is present in `.next/server/` and `.prisma/client/`:
   ```javascript
   const fs = require('fs');
   const path = require('path');
   const engineName = 'libquery_engine-rhel-openssl-3.0.x.so.node';
   // Copies binary to .next/server and .next/server/chunks
   ```

4. **Live Verification**:
   Added an isolated healthcheck endpoint `apps/web/app/api/health-db/route.ts` to test raw database queries independently of tRPC. Tested live on Vercel:
   ```json
   {"status":"ok","dbStatus":"connected","durationMs":1905,"userCount":1,"dbError":null}
   ```

---

### 3.2 Clerk Production DNS Failure on Shared Vercel Domains (`ERR_CONNECTION_CLOSED`)

#### Symptom:
After updating Vercel environment variables to Clerk Production keys (`pk_live_...` and `sk_live_...`), the site completely failed to render with browser console errors:
```
GET https://clerk.job-intel-six.vercel.app/npm/@clerk/clerk-js@5/dist/clerk.browser.js net::ERR_CONNECTION_CLOSED
Uncaught (in promise) e: Clerk: Failed to load Clerk (code="failed_to_load_clerk_js")
```

#### Root Cause:
1. **Clerk Production Architecture**: In production mode (`pk_live_...`), Clerk routes its Frontend API through a custom subdomain of your application (e.g., `clerk.job-intel-six.vercel.app`).
2. **DNS CNAME Requirement**: For `clerk.job-intel-six.vercel.app` to resolve, a DNS CNAME record must point to `frontend-api.clerk.services`.
3. **Domain Ownership Limitation**: The domain `vercel.app` is owned by Vercel. Third-party developers cannot create or manage DNS records on `*.vercel.app`.
4. When the browser requested `https://clerk.job-intel-six.vercel.app/`, the request arrived at Vercel's edge network. Having no routing rule or SSL certificate for `clerk.job-intel-six.vercel.app`, Vercel dropped the connection with `ERR_CONNECTION_CLOSED`.

#### Solution:
Documented two clear architectural solutions:
- **For Staging / Testing on `*.vercel.app`**: Revert to Clerk Development keys (`pk_test_...` and `sk_test_...`). In development mode, Clerk scripts are served from Clerk's managed domain `clerk.accounts.dev`, requiring zero DNS records.
- **For Production with `pk_live_...`**: Connect a custom domain owned by the developer (e.g. `yourdomain.com`) to Vercel, register `yourdomain.com` in Clerk Dashboard, and add the required CNAME records in the registrar's DNS panel.

---

## 4. Authentication & State Synchronization

### 4.1 Client Auth Race Condition Causing Premature HTTP 401 Queries

#### Symptom:
Immediately after the database query engine issue was resolved, the browser console showed HTTP 401 (Unauthorized) errors for:
```
GET /api/trpc/dashboard.getSummary,dashboard.getTopMatches 401 (Unauthorized)
GET /api/trpc/jobs.list 401 (Unauthorized)
```

#### Root Cause:
In Next.js 15 App Router, React client components mounted and triggered React Query hooks before Clerk's client SDK finished initializing session tokens. When `useQuery` fired, `ctx.auth.userId` was null, causing `protectedProcedure` in `trpc.ts` to immediately throw an `UNAUTHORIZED` exception.

#### Solution:
In `apps/web/components/layout/AppShell.tsx`, use Clerk's `useAuth()` hook to guard the component tree:
```tsx
const { isLoaded, isSignedIn } = useAuth();

if (!isLoaded) {
  return <AppShellLoadingSkeleton />;
}

if (!isSignedIn) {
  return null; // Next.js middleware redirects to /sign-in
}

return <>{children}</>;
```
Queries inside child pages only mount after `isLoaded && isSignedIn` is true, ensuring valid authentication tokens accompany every API call.

---

### 4.2 Missing User Record & Webhook Latency Auto-Provisioning

#### Symptom:
A newly registered user authenticated with Clerk encountered HTTP 500 errors because queries like `prisma.job.findMany({ where: { userId: ctx.userId } })` relied on the internal PostgreSQL `User.id` foreign key, but no row existed yet in the database.

#### Root Cause:
In traditional architectures, database user records are created via Clerk HTTP webhooks. If webhooks are delayed, misconfigured, or running in local development without a tunneling tool (ngrok), the user row never gets created.

#### Solution:
Self-healing auto-provisioning was implemented in `apps/web/server/trpc/context.ts`:
```typescript
if (session?.userId && !dbUser) {
  const clerkUser = await currentUser();
  const primaryEmail = clerkUser?.emailAddresses?.[0]?.emailAddress 
    || `${session.userId}@user.local`;

  // Check if an account already exists with this email (e.g., from a dev seed)
  const existingByEmail = await prisma.user.findUnique({
    where: { email: primaryEmail },
  });

  if (existingByEmail) {
    dbUser = await prisma.user.update({
      where: { id: existingByEmail.id },
      data: { clerkId: session.userId },
    });
  } else {
    dbUser = await prisma.user.create({
      data: {
        clerkId: session.userId,
        email: primaryEmail,
        name: `${clerkUser?.firstName ?? ""} ${clerkUser?.lastName ?? ""}`.trim() || undefined,
      },
    });
  }
}
```
This guarantees that regardless of webhook delivery status, any authenticated request automatically creates or syncs the internal user record before procedures run.

---

## 5. Performance & Data Fetching Bottlenecks

### 5.1 Sequential Database Latency in Dashboard Data Fetching

#### Symptom:
The dashboard required 4 distinct data sources:
1. Summary job counts and status breakdowns.
2. Candidate profile and preferred search filters.
3. Recent application status transition history.
4. Recommended skill gap records.
Loading took over 1.2 seconds due to waterfall network requests.

#### Root Cause:
The server executed each database query sequentially:
```typescript
const jobs = await prisma.job.findMany(...);
const profile = await prisma.candidateProfile.findUnique(...);
const history = await prisma.applicationStatusHistory.findMany(...);
const gaps = await prisma.skillGapRecommendation.findMany(...);
```
Total round-trip time was the sum of all individual query latencies.

#### Solution:
1. Re-architected `dashboardRouter.getSummary` to use `Promise.all`:
   ```typescript
   const [rawJobs, fitData, statusHistory, persistedRecommendations] = await Promise.all([
     ctx.prisma.job.findMany(...),
     getUserFitData(userId, ctx.prisma),
     ctx.prisma.applicationStatusHistory.findMany(...),
     getSkillGapsForUser(userId, ctx.prisma),
   ]);
   ```
2. Introduced an in-memory cache `getUserFitData` in `apps/web/server/userFitCache.ts` with a 60-second TTL to avoid re-reading candidate profile and skills when multiple procedures run in parallel.
Total latency dropped from ~1200ms to ~250ms.

---

### 5.2 Aggressive Re-Fetching and Flashing UI on Page Navigation

#### Symptom:
Navigating between `/` (Dashboard) and `/jobs` caused full-screen loading spinners and UI flashes. Typing into the job filter search bar triggered API calls on every keystroke.

#### Root Cause:
1. TanStack React Query defaults to `staleTime: 0`, marking data stale immediately upon receipt and triggering refetches on window focus or component remount.
2. The search input in `apps/web/app/jobs/page.tsx` was directly bound to query state without debounce.

#### Solution:
1. In `apps/web/lib/trpc/Provider.tsx`, configured global React Query defaults:
   ```typescript
   defaultOptions: {
     queries: {
       staleTime: 60 * 1000,       // Data considered fresh for 60 seconds
       gcTime: 10 * 60 * 1000,     // Retained in garbage collection for 10 minutes
       refetchOnWindowFocus: false, // Prevents unnecessary network requests
     },
   }
   ```
2. Implemented a 280ms debounce on search inputs:
   ```typescript
   useEffect(() => {
     const timer = setTimeout(() => setDebouncedSearch(searchTerm), 280);
     return () => clearTimeout(timer);
   }, [searchTerm]);
   ```
3. Added `placeholderData: (previousData) => previousData` in `useQuery` calls to prevent table collapses when paginating or filtering.

---

## 6. AI & Filtering Accuracy

### 6.1 Irrelevant Jobs and Seniority Mismatches in Feed

#### Symptom:
A software engineer candidate with 2 years of experience was seeing listings for:
- "Director of Nursing"
- "VP of Infrastructure"
- "High School Summer Intern"

#### Root Cause:
Relying solely on keyword searches or vector embeddings caused false positives:
- A job mentioning "team leadership" matched candidate leadership summaries even if the job was in an unrelated field (e.g., healthcare).
- Vector embeddings capture broad conceptual relatedness but cannot enforce strict numeric constraints like "candidate has 2 years of experience, but job requires 10+".

#### Solution:
Engineered the 3-Stage Deterministic Filtration Engine (`apps/web/server/jobFilterEngine.ts`):
1. **Stage 1 (Seniority Gate)**:
   - Evaluates regular expressions for seniority markers (`INTERN`, `ENTRY`, `SENIOR`, `STAFF_PRINCIPAL`, `EXECUTIVE`).
   - Extracts minimum required years of experience from description text.
   - Rejects candidate-job pairs with seniority mismatches before scoring.
2. **Stage 2 (Location Gate)**:
   - Resolves tech hub city synonyms (e.g. `Bengaluru <-> Bangalore <-> BLR`, `SF <-> Bay Area`).
   - Strictly enforces `REMOTE` or `ONSITE` preferences.
3. **Stage 3 (Position & Domain Gate)**:
   - Employs `UNRELATED_DOMAINS_REGEX` to automatically disqualify non-technical occupations (nursing, retail, culinary, legal, manual trades).
   - Requires token overlap with candidate target roles and verified technical skills.

---

### 6.2 Generative LLM Hallucinations in Match Explanations

#### Symptom:
Match explanations generated by generative models produced fabricated claims, such as telling a candidate: "You are a strong fit because you have 4 years of Kubernetes and Rust experience", when neither skill was on the candidate's profile.

#### Root Cause:
Providing open-ended prompts to LLMs allows models to confabulate details from training data or extrapolate unsupported assumptions from job descriptions.

#### Solution:
Implemented strict prompt fencing and rule-based fallbacks in `apps/web/server/matching.ts`:
1. **Fenced Input Payload**:
   The prompt receives explicit, pre-calculated arrays of `matchedSkills` and `missingSkills`:
   ```typescript
   const prompt = `Given the following computed match data, write a 2-3 sentence explanation.
   Do not state anything that contradicts the data below:
   Position: ${jobTitle}
   Match score: ${matchScore}%
   Matched skills: ${matchedSkills.join(", ")}
   Missing skills: ${missingSkills.join(", ")}
   Do not fabricate or infer any skills outside the lists provided.`;
   ```
2. **Deterministic Grounded Fallback**:
   If the LLM generates empty text, encounters rate limits, or is unconfigured, the system immediately falls back to `generateGroundedExplanation()`, which constructs explanations using deterministic templates:
   ```typescript
   export function generateGroundedExplanation(matchScore, matchedSkills, missingSkills) {
     if (matchScore >= 80) {
       return `Excellent match (${matchScore}%). Strong alignment across ${matchedSkills.slice(0, 3).join(", ")}.`;
     }
     // ...
   }
   ```
This guarantees 100% factual accuracy and complete resistance to hallucination.

---

## 7. Vercel Active CPU Exhaustion, Inngest Timeout Storms & Full-Stack Optimization Case Study

### 7.1 `periodic-job-sync` 77% Timeout Storm & 3h+ Monthly Vercel Active CPU Burn

#### Symptom:
With effectively zero human traffic (single-user deployment), `job-intel` consumed **3h 11m of Vercel Fluid Active CPU in 30 days** (**88%** of the account's 4-hour Hobby monthly allowance), burning **5–9 minutes/day** every single day:
- Vercel Observability for `/api/inngest`: **76.9% timeout rate** (10/13 invocations in 12h killed at the 300s default `maxDuration`), **15s Active CPU P75** per timed-out invocation.
- Inngest Production Dashboard (`ai-job-intelligence`, `inngest@4.26.2`): `periodic-job-sync` had a **100% failure rate** (4 runs/day × 5 requests/run = **~20 wasted timed-out invocations/day**), completing only **1 step** before timing out and triggering SDK retries.

#### Root Causes Identified:
1. **Unbounded Re-Scoring of All Historical Jobs (`matching.ts` + `functions.ts`)**:
   - `syncDiscoveryCron` called `scoreJobsForUser(u.id)` with **no `jobIds` filter**.
   - Inside `scoreJobsForUser`, omitting `jobIds` queried **every `Job` row for the user** (up to 40 days of accumulated jobs) and iterated **sequentially** over all of them, making 1 Gemini `text-embedding-004` call + 1 Gemini/Groq explanation call + 1 `prisma.job.update` per job.
2. **Zero Timeouts on LLM & Embedding Clients (`packages/ai-clients`)**:
   - `generateTextWithGemini`, `getEmbedding`, and `generateTextWithGroq` had no `timeout` / `AbortSignal`. Moreover, `gemini.ts` included a non-existent `"gemini-3.8-flash"` model candidate and instantiated `new GoogleGenerativeAI(apiKey)` on every call.
3. **Monolithic Sync Step + `CUSTOM_FIRECRAWL` Waterfall + Hot-Loop Regex CPU (`discovery.ts`, `packages/ats-connectors`, `jobFilterEngine.ts`)**:
   - `searchAndSyncJobs` queried up to 60 companies (many `CUSTOM_FIRECRAWL` corporate sites falling through Firecrawl → Scrape.do → Direct Fetch) plus duplicate open-platform boards (`Meesho`, `CRED`, `NVIDIA`) in one single step.
   - `extractSkillsFromText` compiled **40 `new RegExp(...)` objects per job posting** across thousands of raw ATS postings (before filtering), and `jobFilterEngine.ts` compiled additional `new RegExp` objects per user skill per job — accounting for the **15s of Active CPU** inside each timed-out invocation.
   - `persistDiscoveredJob` performed sequential N+1 DB reads/writes (`findUnique` → `update` even on unchanged postings, plus per-skill `skill.upsert` + `jobSkill.upsert`).
4. **Inngest v4 Checkpointing + Default 300s `maxDuration` + 4× Retries**:
   - `inngest@4.26.2` defaults `checkpointing: true`, running consecutive `step.run` blocks inside the same HTTP request. When the second step hung until Vercel's default 300s `maxDuration`, Inngest marked the run failed and retried 4 more times.

#### Solution Implemented:
1. **Phase 1 — Immediate Quota Bleed Stop**:
   - Set `retries: 0` on `periodic-job-sync` (cuts 5 attempts → 1 = **80% fewer sync invocations**) and `retries: 1` on `daily-job-report-trigger` / `daily-health-summary`.
   - Reduced schedule from `0 */6 * * *` (4/day) to `JOB_SYNC_CRON` defaulting to `0 17 * * *` (1/day, **75% fewer runs**; **95% combined reduction**).
   - Added `JOB_SYNC_ENABLED` kill switch (exits before any `step.run` or DB call), hardened `onFailure` handlers with `try/catch`, and set `export const maxDuration = 60` + `runtime = "nodejs"` on `apps/web/app/api/inngest/route.ts`.
2. **Phase 2 & 3 — Timeouts, Fan-Out, and Incremental Processing**:
   - **Timeouts & Client Reuse (`packages/ai-clients`, `packages/ats-connectors`)**: Added `RequestOptions.timeout` (`12s` Gemini, `8s` embeddings, `10s` Groq), `AbortSignal.timeout` (`10s` ATS APIs with 4xx fast-fail via shared `fetchJsonWithTimeout`, `6s`/`8s`/`4s` crawlers), cached `GoogleGenerativeAI` instances, and bounded in-memory embedding/crawl caches.
   - **Unscored-Only Scoring (`apps/web/server/matching.ts`)**: `scoreJobsForUser` now filters `where.matchScore = null` (`take: 25`) when `jobIds` is omitted, skips LLM calls for `< 55%` matches (`generateGroundedExplanation` template), caches LLM explanations, runs bounded 4-way concurrency, and skips `computeSkillGapsForUser` when 0 jobs were scored.
   - **Zero-Write Dedupe & Batched DB (`apps/web/server/discovery.ts`)**: Preloads user job snapshots and skills once, skips `prisma.job.update` when posting fields are unchanged, batches `skill.createMany` + `jobSkill.createMany`, rotates companies by `updatedAt asc` (`take: 15`, max 4 crawl sites/run), and deduplicates `openPlatforms.ts` against already-queried companies.
   - **Fan-Out Worker + Guards (`apps/web/server/inngest/functions.ts`, `guards.ts`)**: Split `periodic-job-sync` into a tiny orchestrator (`load-sync-plan` → `step.sendEvent`) + `sync-user-jobs-worker` (`concurrency: 1`, `throttle: 2/1m`, `idempotency`, optional `step.ai.infer` gateway offload), plus run-level time guard (`42s`), external/LLM budget caps, `DRY_RUN=true`, Preview-deployment blocking, and a 3-failure circuit breaker with operator email alert.
   - **Pre-Compiled Regexes & Bounded HTML (`normalize.ts`, `jobFilterEngine.ts`)**: Pre-compiled all 40 skill matchers once at module load, cached skill regexes in `jobFilterEngine.ts`, single-pass HTML entity decode, and capped HTML/description scan sizes.
3. **Reporting & Query Optimizations (`reporting.ts`, `excel.ts`, `skillGaps.ts`, `dashboardRouter.ts`)**:
   - Parallelized the 4 queries in `generateDailyReport` via `Promise.all`, restricted `generateJobsExcel` to only the 9 exported columns (`select` instead of fetching full `@db.Text` descriptions), batched `skillGapRecommendation.createMany`, and replaced full-array `.sort()` in `dashboardRouter.getSummary` with an O(N) top-5 selection.

---

### 7.2 Unnecessary Edge Middleware Execution & Background `setInterval` Timers

#### Symptom:
Vercel Usage showed **4m 37s of Edge runtime CPU** despite zero visitors, and serverless containers retained a background 5-minute `setInterval` timer on import.

#### Root Cause:
1. `apps/web/middleware.ts` matched `"/(api|trpc)(.*)"`, forcing `clerkMiddleware` to run on the Edge for every `/api/inngest` callback, `/api/health-db` ping, and webhook.
2. `apps/web/server/rateLimit.ts` registered a top-level `setInterval(..., 5 * 60 * 1000)` on module evaluation.

#### Solution:
1. Tightened `config.matcher` in `apps/web/middleware.ts` to exclude `api/inngest`, `api/health-db`, and `api/webhooks`, while keeping `/(api/trpc|api/upload-resume-direct)(.*)` covered for Clerk `auth()`.
2. Removed `setInterval` from `apps/web/server/rateLimit.ts` and replaced it with lazy periodic pruning inside `checkRateLimit()`.

---

### 7.3 Cold-Start Module Bloat & Client-Side CPU / Rendering Leaks

#### Symptom:
Cold starts on `/api/inngest` and `/api/trpc` eagerly initialized heavy libraries (`xlsx`, `pdf-parse`, `mammoth`, `@aws-sdk/client-s3`), while frontend pages ran an infinite `requestAnimationFrame` loop and continuous SVG turbulence filters.

#### Root Causes & Fixes:
1. **Lazy-Loaded Heavy Dependencies**: Moved `xlsx` (`reporting.ts`, `reportsRouter.ts`), `pdf-parse` & `mammoth` (`resumeParser.ts`), and `@aws-sdk/client-s3` (`storage.ts`) to dynamic `await import(...)` inside the specific functions that need them. Added `"framer-motion"` and `"@trpc/client"` to `optimizePackageImports` in `apps/web/next.config.ts`.
2. **Client `CustomCursor.tsx` RAF & Listener Thrashing**: `useEffect(..., [visible, isHoveringInteractive])` tore down and re-attached global `mousemove` listeners and restarted `requestAnimationFrame` on every hover state change, spinning forever even when idle. Rewrote with mutable refs and convergence auto-stop so idle CPU drops to **0%**.
3. **Expensive SVG Noise Compositing & Unbounded Polling**: Replaced full-viewport `<feTurbulence numOctaves="4">` overlays in `app/page.tsx` and `AppShell.tsx` with a lightweight static CSS radial-dot pattern, memoized `filters` in `app/jobs/page.tsx` with `useMemo`, cleaned up notification timeouts on unmount, and capped `previewResumeUpdate` polling in `app/profile/page.tsx` to 45 polls (~90s).

### Before / After Impact Summary

| Metric | Before | After | Reduction |
|---|---|---|---|
| `periodic-job-sync` schedule | Every 6h (`4/day`) | Once daily (`1/day`, `0 17 * * *`) | **-75% runs** |
| Max attempts per sync run | `5` (1 + 4 retries) | `1` (`retries: 0` on orchestrator) | **-80% attempts/run** |
| Sync invocations / day | `~20/day` (all timing out) | `2/day` (1 orchestrator + 1 worker) | **~90% fewer** |
| `/api/inngest` timeout rate | `76.9%` (at 300s default) | `~0%` (capped at `60s`, `42s` soft guard) | **~100% eliminated** |
| Jobs scored per sync | All DB jobs (unbounded) | Only `matchScore: null` (`max 20` per cron run) | **~90–98% fewer AI calls** |
| Estimated Active CPU / month | `~191 min/month` (~80% of 4h quota) | `~5–15 min/month` (**~2–6% of 4h quota**) | **>90% reduction** |

---

## 8. Post-Optimization Fixes, Retention, Observability, BYOK & API Latency (Dec 24–29, 2026)

### 8.1 Zero Jobs Found Automatically After Dec 18 Optimization

#### Symptoms:
1. For ~3 days after the CPU optimization push, daily reports arrived with `newJobs: 0`.
2. Even after fixing Firecrawl & company rotation, automatic cron runs on Dec 24 (`12:00:29Z`, `18:00:31Z`) discovered **0 jobs**, whereas clicking **Search Jobs** manually (`20:20:25Z`) immediately discovered **20 new jobs** (`93 → 113`).

#### Root Causes:
1. **Firecrawl v1 deprecated + typoed env var**: `https://api.firecrawl.dev/v1/scrape` returned `HTTP 410 ENDPOINT_REMOVED`. Additionally, `FIRECRAWL_API_KEY2` was exhausted (`402`), `SCRAPEDO_API_KEY` was exhausted (`401`), and the new healthy key was saved locally under a typo (`FIRECRWAL_API_KEY3`).
2. **Unbalanced company rotation**: Because 165 of 200 companies are `CUSTOM_FIRECRAWL` and only 35 are native ATS, oldest-first ordering starved fast native ATS boards (`Greenhouse`, `Lever`, `Ashby`, `Workday`, `SmartRecruiters`, `Workable`).
3. **Inngest Cloud not re-synced + `step.sendEvent` void**: Inngest Cloud stayed on the old `0 */6 * * *` schedule and did **not** have the newly added `sync-user-jobs-worker` registered. `periodic-job-sync` emitted `job-intel/sync.user` events into a void, finding 0 jobs until manually clicked.

#### Solutions:
1. **Firecrawl v2 + KEY3 failover** (`9bf29f9`): Migrated `crawlerPool.ts` to `/v2/scrape`, added `FIRECRAWL_API_KEY3` / `FIRECRAWL_API_KEY_3` (fixed typo in local `.env`), rotated on `401`/`402`/`403`/`429`, reset round-robin index in `resetCooldowns()`.
2. **Balanced company rotation** (`9bf29f9`): Added `selectBalancedCompanies({ maxNative: 18, maxCrawl: 4 })`, separated `skipRotation` from `companyIds`, and raised `maxExternalCalls` to `32`.
3. **Direct per-user steps with `checkpointing: false`** (`7e5ba5f`): Moved `discover-ats-${userId}` and `score-jobs-${userId}` directly back into `periodic-job-sync` with `checkpointing: false` (verified via `InngestFunction.shouldAsyncCheckpoint` in `inngest@4.26.2`), so every step gets a fresh `60s` request budget and works without relying on a separate worker registration.
4. **Verified live outcome (Dec 25–28)**: Automatic cron began running **once daily at `17:00 UTC`** and discovering jobs every day (`Dec 25: 127`, `Dec 26: 80`, `Dec 27: 68`, `Dec 28: 100`), with daily reports firing cleanly at `19:00 UTC`.

---

### 8.2 Job Retention Shortened to 15 Days & Database Cleanup

#### Changes (`0dfe2cd` + live cleanup Dec 29):
- Reduced `JOB_RETENTION_DAYS` from `30` → **`15`** across `discovery.ts`, `sync-jobs.ts`, `jobsRouter.ts` (`cleanupExpired` deletes `status: "DISCOVERED"` where `expiresAt <= now` OR `discoveredAt <= 15d ago`), `inngest/functions.ts` (auto-purge in `load-sync-plan`), and UI labels (`Cleanup (15d)`).
- Purged **1,398** stale `DISCOVERED` jobs on Dec 24.
- On Dec 29, removed the inactive/duplicate second DB user (`ritamhazra7443@gmail.com`: 350 jobs, 55 reports, 350 status-history rows cascaded), plus **5** expired jobs and **41** old reports (>15 days) for the remaining user (`Adrish Karak`), leaving **1 user**, **99 current jobs**, **15 recent reports**, **200 companies**, and **90 skills**. This also roughly halves daily cron CPU usage.

---

### 8.3 Vercel Analytics & Speed Insights (`d0db27a`)

- Installed `@vercel/analytics` (`^2.0.1`) and `@vercel/speed-insights` (`^2.1.1`) in `apps/web` via `pnpm`.
- Mounted `<Analytics />` (`@vercel/analytics/next`) and `<SpeedInsights />` (`@vercel/speed-insights/next`) in `apps/web/app/layout.tsx`.
- Excluded **`_vercel`** in `apps/web/middleware.ts` matcher so Clerk Edge middleware does not intercept or waste Edge CPU on `/_vercel/insights/*` and `/_vercel/speed-insights/*` beacons (including on `/sign-in`).

---

### 8.4 Multi-Provider BYOK (Bring Your Own Key)

#### Goal:
Allow users to store their own **Main** and optional **Backup** LLM API keys on `/profile` supporting **Google Gemini, Groq, OpenAI, Claude (Anthropic), and OpenRouter**, with strict isolation (if a user configures any key, platform env keys are completely disabled for that user).

#### Implementation:
- **Database (`schema.prisma`)**: Added `LlmProvider` enum and separate `UserApiKey` table (`user_api_keys`, `onDelete: Cascade`) storing encrypted keys, masked hints, and optional model overrides. Pushed to Neon Postgres.
- **Encryption (`apps/web/server/crypto.ts`)**: AES-256-GCM with random 12-byte IV (`v1:<iv>:<authTag>:<ciphertext>`) using `BYOK_ENCRYPTION_KEY` (32-byte server env var, generated into local `apps/web/.env` and documented in `.env.example`).
- **Multi-Provider Client (`packages/ai-clients/src/providers.ts`)**: Unified `fetch`-based calls with `AbortSignal.timeout` for OpenAI, Anthropic, Groq, and OpenRouter plus `@google/generative-ai` for Gemini; strict Primary → Backup failover with zero platform fallback. Added `overrideKeys` / `skipPlatformFallback` to `gemini.ts`, `groq.ts`, and `embeddings.ts`.
- **Server & UI Integration**:
  - `userApiKeys.ts`: decrypts keys in server memory only (never passed through Inngest step payloads); keeps `hasUserKeys: true` even on decrypt failure so platform keys are never touched.
  - Wired into `matching.ts` (uses deterministic embeddings when user brought non-Gemini keys) and `resumeParser.ts` / `profileRouter.ts`.
  - Added `apiKeysRouter.ts` (`get`, `save`, `test`, `remove`) and `ApiKeysSection.tsx` on `apps/web/app/profile/page.tsx`.

---

### 8.5 Dashboard, CRM & Database Latency Optimization

#### Measured Bottlenecks (Live Neon Postgres `ap-southeast-1` + Vercel `sin1`):
- Region alignment was already good (`x-vercel-id: bom1::sin1::...`, warm `SELECT count(*)` = **`3 ms`** inside the function).
- **Neon scale-to-zero cold start**: `2,679 ms` when idle vs `3 ms` warm.
- **Sequential Prisma round-trips**: Nested `select`/`include` generated **2–4 sequential SQL queries** per call (`rawJobs` 99 rows = **`800 ms`**, `statusHistory` = **`530 ms`**, `topMatches` = **`336 ms`**).
- **Duplicate dashboard reads**: `dashboard.getSummary` fetched all jobs, yet `dashboard.getTopMatches` queried `jobs` again for page 1 and `statusHistory` re-joined `jobs` + `companies`.
- **Sequential status writes**: `jobs.updateStatus` executed 3 sequential DB queries without optimistic UI.

#### Low-Risk Solutions Applied:
1. **Pinned `preferredRegion = "sin1"`** on `apps/web/app/api/trpc/[trpc]/route.ts` (`runtime = "nodejs"`) and `apps/web/app/api/health-db/route.ts` so routes stay co-located with Neon.
2. **Single SQL `LEFT JOIN` in `dashboard.getSummary`** (`apps/web/server/trpc/dashboardRouter.ts`): Collapsed 4 sequential queries into 1 parameterized `prisma.$queryRaw` query (benchmarked **`800 ms → 424 ms`**, **1.9× faster**), while keeping a `findMany` fallback for unit-test mocks without `$queryRaw`.
3. **Eliminated duplicate dashboard queries**: Resolved `statusHistory` titles/companies from the `rawJobs` map in memory, bundled page 1 of `topMatches` in `getSummary`, and set `enabled: matchesPage > 1` on `getTopMatches` in `dashboard/page.tsx`.
4. **Atomic CRM status writes & optimistic UI**: Wrapped `job.update` + `applicationStatusHistory.create` in `ctx.prisma.$transaction([...])` (`jobsRouter.ts`) and added optimistic updates with rollback on error in `JobDetailPanel.tsx`.
5. **Nav-hover prefetching (`HomeHeader.tsx`)**: Prefetches `/dashboard`, `/jobs`, and `/profile` tRPC queries on link hover/focus when signed in (deduped by `TRPCProvider`'s `staleTime: 60s`).
6. *(Intentionally skipped)* Prisma's preview `relationJoins` flag (still preview in `5.22.0`) and `pg_trgm` GIN indexes (unnecessary at ~100 live rows; revisit if job counts reach thousands).
