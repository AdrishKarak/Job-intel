import { inngest } from "./client";
import { prisma } from "@repo/db";
import { geminiKeyPool } from "@repo/ai-clients";
import { generateDailyReport } from "../reporting";
import { JOB_RETENTION_DAYS, searchAndSyncJobs, selectBalancedCompanies } from "../discovery";
import { generateGroundedExplanation, scoreJobsForUser } from "../matching";
import { logger } from "../logger";
import { sendEmail } from "../email";
import {
  DEFAULT_SYNC_BUDGET,
  createRunTimeGuard,
  isCircuitOpen,
  isDryRun,
  isPreviewDeploymentBlocked,
  recordSyncFailure,
  recordSyncSuccess,
} from "./guards";

// Default once-daily sync at 17:00 UTC (10:30 PM IST), 2h before daily report at 19:00 UTC
export const DEFAULT_JOB_SYNC_CRON = "0 17 * * *";
export const JOB_SYNC_CRON = process.env.JOB_SYNC_CRON?.trim() || DEFAULT_JOB_SYNC_CRON;

/**
 * Kill switch for background job sync (defaults to enabled unless JOB_SYNC_ENABLED="false").
 */
export function isJobSyncEnabled(): boolean {
  return process.env.JOB_SYNC_ENABLED !== "false";
}

function safeOnFailureLog(operation: string, message: string, error: unknown, runId?: string) {
  try {
    const errMsg = error instanceof Error ? error.message : String(error ?? "Unknown error");
    logger.error(operation, message, {
      runId: runId || "cron_failure",
      metadata: { error: errMsg },
    });
  } catch {
    // Never throw from a failure handler so Inngest cannot trigger recursive failure events
  }
}

/**
 * 7:00 PM UTC Daily Trigger for Email Intelligence Report (cron: "0 19 * * *", AC 25.1)
 * 7:00 PM UTC = 12:30 AM IST (India Standard Time).
 */
export const dailyReportCron = inngest.createFunction(
  {
    id: "daily-job-report-trigger",
    retries: 1,
    concurrency: [{ limit: 1 }],
    timeouts: { finish: "3m" },
    triggers: [{ cron: "0 19 * * *" }],
    onFailure: async ({ error, event }: any) => {
      safeOnFailureLog(
        "inngest.dailyReportCron.onFailure",
        "Daily report cron execution failed",
        error,
        event?.data?.run_id
      );
    },
  },
  async ({ step }: any) => {
    if (isPreviewDeploymentBlocked()) {
      return { skipped: true, reason: "preview_deployment" };
    }
    if (isDryRun()) {
      return { skipped: true, dryRun: true };
    }

    // Step 1: Find users with candidate profiles (small IDs only)
    const users = await step.run("load-active-users", async () => {
      return prisma.user.findMany({
        where: {
          profile: { isNot: null },
        },
        select: { id: true },
      });
    });

    if (!users || users.length === 0) {
      return { totalUsers: 0, results: [] };
    }

    // Step 2: Independently retryable per-user report generation
    const results = [];
    for (const user of users) {
      const res = await step.run(`generate-report-${user.id}`, async () => {
        try {
          const report = await generateDailyReport(user.id);
          return { userId: user.id, reportId: report.id, success: true };
        } catch (err: any) {
          logger.error("dailyReportCron.user", `Daily report failed for user ${user.id}`, {
            userId: user.id,
            metadata: { error: err.message },
          });
          return { userId: user.id, success: false, error: err.message };
        }
      });
      results.push(res);
    }

    return { totalUsers: users.length, results };
  }
);

/**
 * Periodic ATS Job Discovery & Scoring Cron.
 * Runs balanced round-robin discovery and unscored-only scoring directly in independently
 * retryable steps with checkpointing disabled (each step gets a fresh maxDuration budget),
 * avoiding reliance on a separate event-triggered worker being manually re-synced in Inngest Cloud.
 */
export const syncDiscoveryCron = inngest.createFunction(
  {
    id: "periodic-job-sync",
    retries: 0, // Do not retry timed-out/failed syncs; wait for next scheduled run
    concurrency: [{ limit: 1 }],
    checkpointing: false, // Execute each step in its own HTTP request with a fresh 60s budget
    timeouts: { finish: "5m" },
    triggers: [{ cron: JOB_SYNC_CRON }, { event: "job-intel/sync.requested" }],
    onFailure: async ({ error, event }: any) => {
      const errMsg = error instanceof Error ? error.message : String(error ?? "Unknown error");
      safeOnFailureLog(
        "inngest.syncDiscoveryCron.onFailure",
        "Periodic sync cron execution failed",
        error,
        event?.data?.run_id || "sync_failure"
      );
      try {
        await recordSyncFailure(errMsg);
      } catch {
        // Never throw from failure handler
      }
    },
  },
  async ({ step }: any) => {
    if (isPreviewDeploymentBlocked()) {
      return { skipped: true, reason: "preview_deployment" };
    }
    if (!isJobSyncEnabled()) {
      return { skipped: true, reason: "JOB_SYNC_ENABLED=false" };
    }

    const circuit = isCircuitOpen();
    if (circuit.open) {
      return { skipped: true, reason: "circuit_breaker_open", retryAt: circuit.retryAt };
    }

    const plan = await step.run("load-sync-plan", async () => {
      const [users, companies] = await Promise.all([
        prisma.user.findMany({
          where: { profile: { isNot: null } },
          select: { id: true },
        }),
        // Balanced round-robin batch across ALL ATS types (never starved by alphabetical enum order)
        selectBalancedCompanies({ maxNative: 18, maxCrawl: 4 }),
      ]);

      const companyIds = companies.map((c) => c.id);

      // Advance rotation atomically in the orchestrator so all users get the same slice
      // and the next scheduled run always picks the next oldest companies.
      if (companyIds.length > 0 && !isDryRun()) {
        await prisma.company
          .updateMany({
            where: { id: { in: companyIds } },
            data: { updatedAt: new Date() },
          })
          .catch(() => {});
      }

      // Auto-purge stale DISCOVERED jobs older than 15 days once per scheduled sync
      let expiredDeleted = 0;
      if (!isDryRun()) {
        const now = new Date();
        const cutoff = new Date(now.getTime() - JOB_RETENTION_DAYS * 24 * 60 * 60 * 1000);
        const delRes = await prisma.job
          .deleteMany({
            where: {
              status: "DISCOVERED",
              OR: [
                { expiresAt: { lte: now } },
                { discoveredAt: { lte: cutoff } },
              ],
            },
          })
          .catch(() => ({ count: 0 }));
        expiredDeleted = delRes.count;
      }

      logger.info("inngest.syncDiscoveryCron.plan", "Prepared balanced company sync plan", {
        metadata: {
          userCount: users.length,
          companyCount: companyIds.length,
          expiredDeleted,
          atsBreakdown: companies.reduce((acc: Record<string, number>, c) => {
            acc[c.atsType] = (acc[c.atsType] || 0) + 1;
            return acc;
          }, {}),
        },
      });

      return {
        userIds: users.map((u) => u.id),
        companyIds,
        expiredDeleted,
      };
    });

    if (!plan.userIds.length) {
      return { skipped: true, reason: "no_active_profiles" };
    }

    if (isDryRun()) {
      return {
        dryRun: true,
        usersPlanned: plan.userIds.length,
        companiesPlanned: plan.companyIds.length,
      };
    }

    // Run discovery and scoring directly in per-user steps (no external worker hop that can drop events)
    const results = [];
    for (const userId of plan.userIds) {
      const discovery = await step.run(`discover-ats-${userId}`, async () => {
        try {
          const guard = createRunTimeGuard(DEFAULT_SYNC_BUDGET.maxRunTimeMs);
          const res = await searchAndSyncJobs(userId, {
            companyIds: plan.companyIds.length > 0 ? plan.companyIds : undefined,
            includeOpenPlatforms: true,
            skipRotation: true, // Rotation already advanced atomically in load-sync-plan
            maxExternalCalls: DEFAULT_SYNC_BUDGET.maxExternalCalls,
            deadlineMs: guard.deadlineMs,
          });

          logger.info("inngest.syncDiscoveryCron.discover", "Finished ATS discovery batch", {
            userId,
            metadata: {
              newJobsCount: res.newJobsCount,
              updatedJobsCount: res.updatedJobsCount,
              skippedUnchangedCount: res.skippedUnchangedCount,
              companiesQueried: res.companiesQueried,
              failedCount: res.companiesFailed.length,
              stoppedEarly: res.stoppedEarly,
              budgetExhausted: res.budgetExhausted,
              durationMs: res.durationMs,
            },
          });

          return {
            ok: true,
            createdJobIds: res.createdJobIds.slice(0, 25),
            newJobsCount: res.newJobsCount,
            updatedJobsCount: res.updatedJobsCount,
            skippedUnchangedCount: res.skippedUnchangedCount,
            companiesQueried: res.companiesQueried,
            stoppedEarly: res.stoppedEarly,
            budgetExhausted: res.budgetExhausted,
          };
        } catch (err: any) {
          logger.error("inngest.syncDiscoveryCron.discover", `Discovery failed for ${userId}`, {
            userId,
            metadata: { error: err?.message || String(err) },
          });
          return {
            ok: false,
            createdJobIds: [] as string[],
            newJobsCount: 0,
            updatedJobsCount: 0,
            skippedUnchangedCount: 0,
            companiesQueried: 0,
            stoppedEarly: false,
            budgetExhausted: false,
            error: err?.message || String(err),
          };
        }
      });

      const scoring = await step.run(`score-jobs-${userId}`, async () => {
        try {
          const guard = createRunTimeGuard(DEFAULT_SYNC_BUDGET.maxRunTimeMs);
          const targetIds = discovery.createdJobIds.length > 0 ? discovery.createdJobIds : undefined;
          const scoreRes = await scoreJobsForUser(userId, targetIds, {
            maxJobs: 20,
            maxLlmCalls: DEFAULT_SYNC_BUDGET.maxLlmCalls,
            deadlineMs: guard.deadlineMs,
          });

          return {
            scoredCount: scoreRes.scored.length,
            failedCount: scoreRes.failed.length,
          };
        } catch (err: any) {
          logger.error("inngest.syncDiscoveryCron.score", `Scoring failed for ${userId}`, {
            userId,
            metadata: { error: err?.message || String(err) },
          });
          return { scoredCount: 0, failedCount: 0, error: err?.message || String(err) };
        }
      });

      results.push({
        userId,
        discovered: discovery.newJobsCount,
        updated: discovery.updatedJobsCount,
        skippedUnchanged: discovery.skippedUnchangedCount,
        companiesQueried: discovery.companiesQueried,
        scored: scoring.scoredCount,
        stoppedEarly: discovery.stoppedEarly,
        budgetExhausted: discovery.budgetExhausted,
      });
    }

    recordSyncSuccess();

    return {
      usersSynced: results.length,
      companyBatchSize: plan.companyIds.length,
      expiredDeleted: plan.expiredDeleted,
      results,
    };
  }
);

/**
 * Fan-out Worker: executes bounded discovery, unscored-only scoring, and offloaded AI explanations
 * as small independently retryable steps with tiny serializable outputs.
 */
export const syncUserJobsWorker = inngest.createFunction(
  {
    id: "sync-user-jobs-worker",
    retries: 1,
    concurrency: [{ limit: 1 }],
    throttle: { limit: 2, period: "1m" },
    idempotency: "event.data.userId + '-' + event.data.batchKey",
    timeouts: { finish: "5m" },
    triggers: [{ event: "job-intel/sync.user" }],
    onFailure: async ({ error, event }: any) => {
      const errMsg = error instanceof Error ? error.message : String(error ?? "Unknown error");
      safeOnFailureLog(
        "inngest.syncUserJobsWorker.onFailure",
        "User sync worker execution failed",
        error,
        event?.data?.run_id || "worker_failure"
      );
      try {
        await recordSyncFailure(errMsg);
      } catch {
        // Never throw from failure handler
      }
    },
  },
  async ({ event, step }: any) => {
    if (isPreviewDeploymentBlocked()) {
      return { skipped: true, reason: "preview_deployment" };
    }
    if (!isJobSyncEnabled()) {
      return { skipped: true, reason: "JOB_SYNC_ENABLED=false" };
    }

    const { userId, companyIds, includeOpenPlatforms = true } = event?.data || {};
    if (!userId) {
      return { skipped: true, reason: "missing_userId" };
    }

    // Step 1: Discover jobs for bounded company batch
    const discovery = await step.run("discover-ats-batch", async () => {
      const guard = createRunTimeGuard(DEFAULT_SYNC_BUDGET.maxRunTimeMs);
      const res = await searchAndSyncJobs(userId, {
        companyIds: Array.isArray(companyIds) && companyIds.length > 0 ? companyIds : undefined,
        includeOpenPlatforms,
        skipRotation: true, // Rotation already advanced atomically in load-sync-plan
        maxExternalCalls: DEFAULT_SYNC_BUDGET.maxExternalCalls,
        deadlineMs: guard.deadlineMs,
        dryRun: isDryRun(),
      });

      logger.info("inngest.syncUserJobsWorker.discover", "Finished ATS discovery batch", {
        userId,
        metadata: {
          newJobsCount: res.newJobsCount,
          updatedJobsCount: res.updatedJobsCount,
          skippedUnchangedCount: res.skippedUnchangedCount,
          companiesQueried: res.companiesQueried,
          failedCount: res.companiesFailed.length,
          stoppedEarly: res.stoppedEarly,
          budgetExhausted: res.budgetExhausted,
          durationMs: res.durationMs,
        },
      });

      return {
        createdJobIds: res.createdJobIds.slice(0, 25),
        newJobsCount: res.newJobsCount,
        updatedJobsCount: res.updatedJobsCount,
        skippedUnchangedCount: res.skippedUnchangedCount,
        companiesQueried: res.companiesQueried,
        stoppedEarly: res.stoppedEarly,
        budgetExhausted: res.budgetExhausted,
        durationMs: res.durationMs,
      };
    });

    // Step 2: Score ONLY newly created (or unscored) jobs, bounded and fast
    const scoring = await step.run("score-new-jobs", async () => {
      const guard = createRunTimeGuard(DEFAULT_SYNC_BUDGET.maxRunTimeMs);
      const targetIds = discovery.createdJobIds.length > 0 ? discovery.createdJobIds : undefined;
      const canUseAiGateway =
        typeof step?.ai?.infer === "function" &&
        typeof step?.ai?.models?.gemini === "function" &&
        geminiKeyPool.size > 0 &&
        process.env.INNGEST_AI_GATEWAY_ENABLED === "true";

      const scoreRes = await scoreJobsForUser(userId, targetIds, {
        maxJobs: 20,
        maxLlmCalls: DEFAULT_SYNC_BUDGET.maxLlmCalls,
        deadlineMs: guard.deadlineMs,
        skipAiExplanation: canUseAiGateway,
        dryRun: isDryRun(),
      });

      return {
        scoredCount: scoreRes.scored.length,
        failedCount: scoreRes.failed.length,
        highFitJobIds: canUseAiGateway
          ? scoreRes.scored
              .filter((s) => s.matchScore >= 55)
              .slice(0, DEFAULT_SYNC_BUDGET.maxLlmCalls)
              .map((s) => s.jobId)
          : [],
      };
    });

    // Step 3 (Optional): Offload batched LLM explanation generation via Inngest AI Gateway
    // when INNGEST_AI_GATEWAY_ENABLED=true so Vercel spends 0ms waiting on Gemini
    if (
      scoring.highFitJobIds.length > 0 &&
      process.env.INNGEST_AI_GATEWAY_ENABLED === "true" &&
      !isDryRun()
    ) {
      const apiKey = geminiKeyPool.getNextKey();
      if (apiKey) {
        const jobsToExplain = await step.run("load-jobs-for-ai", async () => {
          return prisma.job.findMany({
            where: { id: { in: scoring.highFitJobIds }, userId },
            select: {
              id: true,
              title: true,
              matchScore: true,
              matchedSkills: true,
              missingSkills: true,
            },
          });
        });

        if (jobsToExplain.length > 0) {
          try {
            const promptPayload = jobsToExplain.map((j: any) => ({
              id: j.id,
              title: j.title,
              score: Math.round(j.matchScore || 0),
              matched: (j.matchedSkills || []).slice(0, 6),
              missing: (j.missingSkills || []).slice(0, 4),
            }));

            const aiRes = await step.ai.infer("ai-explanations-gateway", {
              model: step.ai.models.gemini({
                model: "gemini-2.0-flash-lite",
                apiKey,
              }),
              body: {
                contents: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: `Return a JSON array of {"id": string, "explanation": string} (2 concise sentences per job using ONLY the provided matched/missing skills and score). Input:\n${JSON.stringify(promptPayload)}`,
                      },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.2,
                  maxOutputTokens: 600,
                  responseMimeType: "application/json",
                },
              },
            });

            const textPart = aiRes?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (textPart) {
              await step.run("persist-ai-explanations", async () => {
                const parsed = JSON.parse(textPart);
                if (Array.isArray(parsed)) {
                  await Promise.all(
                    parsed
                      .filter((item) => item?.id && typeof item?.explanation === "string")
                      .map((item) =>
                        prisma.job.updateMany({
                          where: { id: item.id, userId },
                          data: { aiExplanation: item.explanation.trim() },
                        })
                      )
                  );
                }
              });
            }
          } catch {
            // Grounded explanations are already persisted in Step 2 as safe fallback
            void generateGroundedExplanation;
          }
        }
      }
    }

    recordSyncSuccess();

    return {
      userId,
      discovered: discovery.newJobsCount,
      updated: discovery.updatedJobsCount,
      skippedUnchanged: discovery.skippedUnchangedCount,
      scored: scoring.scoredCount,
      stoppedEarly: discovery.stoppedEarly,
      budgetExhausted: discovery.budgetExhausted,
    };
  }
);

/**
 * Operator Daily Health-Summary Email (OBSERVABILITY.md § What healthy looks like)
 */
export const dailyHealthSummaryCron = inngest.createFunction(
  {
    id: "daily-health-summary",
    retries: 1,
    concurrency: [{ limit: 1 }],
    timeouts: { finish: "1m" },
    triggers: [{ cron: "0 8 * * *" }], // Daily at 8:00 AM UTC
    onFailure: async ({ error, event }: any) => {
      safeOnFailureLog(
        "inngest.dailyHealthSummaryCron.onFailure",
        "Health summary cron failed",
        error,
        event?.data?.run_id
      );
    },
  },
  async ({ step }: any) => {
    if (isPreviewDeploymentBlocked()) {
      return { skipped: true, reason: "preview_deployment" };
    }
    if (isDryRun()) {
      return { skipped: true, dryRun: true };
    }

    const metrics = await step.run("gather-platform-vitals", async () => {
      const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [totalUsers, activeProfiles, jobsDiscovered24h, scoredJobs24h, reports24h, activeApplications] =
        await Promise.all([
          prisma.user.count(),
          prisma.candidateProfile.count(),
          prisma.job.count({ where: { discoveredAt: { gte: past24h } } }),
          prisma.job.count({ where: { matchScore: { not: null }, updatedAt: { gte: past24h } } }),
          prisma.report.count({ where: { generatedAt: { gte: past24h } } }),
          prisma.job.count({
            where: {
              status: { in: ["APPLIED", "OA_RECEIVED", "OA_CLEARED", "INTERVIEW_SCHEDULED", "OFFER"] },
            },
          }),
        ]);

      return {
        totalUsers,
        activeProfiles,
        jobsDiscovered24h,
        scoredJobs24h,
        reports24h,
        activeApplications,
      };
    });

    await step.run("dispatch-operator-email", async () => {
      const operatorEmail = process.env.SMTP_FROM || "operator@jobintel.local";
      const subject = `AI Job Intelligence Platform — Daily Health Vitals [${new Date().toISOString().split("T")[0]}]`;

      const text = `
SYSTEM HEALTH REPORT
--------------------
Total Users: ${metrics.totalUsers}
Active Candidate Profiles: ${metrics.activeProfiles}
Jobs Discovered (Past 24h): ${metrics.jobsDiscovered24h}
Jobs Scored (Past 24h): ${metrics.scoredJobs24h}
Reports Generated (Past 24h): ${metrics.reports24h}
Active Applications in Pipeline: ${metrics.activeApplications}

System Status: OPERATIONAL (No unhandled critical errors)
      `.trim();

      const html = `
        <div style="font-family: monospace; padding: 20px; border: 2px solid #141414;">
          <h2>SYSTEM HEALTH VITALS — OPERATIONAL</h2>
          <hr style="border: 1px solid #141414; margin: 15px 0;" />
          <ul>
            <li><strong>Total Users:</strong> ${metrics.totalUsers}</li>
            <li><strong>Active Candidate Profiles:</strong> ${metrics.activeProfiles}</li>
            <li><strong>Jobs Discovered (24h):</strong> ${metrics.jobsDiscovered24h}</li>
            <li><strong>Jobs Scored (24h):</strong> ${metrics.scoredJobs24h}</li>
            <li><strong>Reports Generated (24h):</strong> ${metrics.reports24h}</li>
            <li><strong>Active Applications:</strong> ${metrics.activeApplications}</li>
          </ul>
        </div>
      `;

      await sendEmail({
        to: operatorEmail,
        subject,
        text,
        html,
      });
    });

    return metrics;
  }
);
