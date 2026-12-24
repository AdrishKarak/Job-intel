import { describe, it, expect, afterEach, vi } from "vitest";
import {
  syncDiscoveryCron,
  syncUserJobsWorker,
  dailyReportCron,
  dailyHealthSummaryCron,
  isJobSyncEnabled,
  DEFAULT_JOB_SYNC_CRON,
} from "./functions";
import {
  createRunTimeGuard,
  isCircuitOpen,
  isDryRun,
  isPreviewDeploymentBlocked,
  recordSyncFailure,
  recordSyncSuccess,
  resetCircuitBreaker,
} from "./guards";
import { maxDuration, runtime } from "@/app/api/inngest/route";

describe("Inngest Architecture & Safety Guards", () => {
  const origEnabled = process.env.JOB_SYNC_ENABLED;
  const origVercelEnv = process.env.VERCEL_ENV;
  const origAllowPreview = process.env.ALLOW_PREVIEW_INNGEST;
  const origDryRun = process.env.DRY_RUN;

  afterEach(() => {
    if (origEnabled === undefined) delete process.env.JOB_SYNC_ENABLED;
    else process.env.JOB_SYNC_ENABLED = origEnabled;

    if (origVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = origVercelEnv;

    if (origAllowPreview === undefined) delete process.env.ALLOW_PREVIEW_INNGEST;
    else process.env.ALLOW_PREVIEW_INNGEST = origAllowPreview;

    if (origDryRun === undefined) delete process.env.DRY_RUN;
    else process.env.DRY_RUN = origDryRun;

    resetCircuitBreaker();
    vi.restoreAllMocks();
  });

  it("sets explicit runtime and conservative maxDuration on /api/inngest", () => {
    expect(runtime).toBe("nodejs");
    expect(maxDuration).toBe(60);
  });

  it("configures periodic-job-sync with retries=0, concurrency=1, checkpointing=false, and once-daily cron", () => {
    const opts = (syncDiscoveryCron as any).opts;
    expect(opts.id).toBe("periodic-job-sync");
    expect(opts.retries).toBe(0);
    expect(opts.checkpointing).toBe(false);
    expect(opts.concurrency).toEqual([{ limit: 1 }]);
    expect(JSON.stringify(opts.triggers)).toContain(DEFAULT_JOB_SYNC_CRON);
  });

  it("configures sync-user-jobs-worker with bounded concurrency, throttle, and idempotency", () => {
    const opts = (syncUserJobsWorker as any).opts;
    expect(opts.id).toBe("sync-user-jobs-worker");
    expect(opts.retries).toBe(1);
    expect(opts.concurrency).toEqual([{ limit: 1 }]);
    expect(opts.throttle).toEqual({ limit: 2, period: "1m" });
    expect(opts.idempotency).toBe("event.data.userId + '-' + event.data.batchKey");
  });

  it("limits retries and concurrency on daily-job-report-trigger and daily-health-summary", () => {
    expect((dailyReportCron as any).opts.retries).toBe(1);
    expect((dailyReportCron as any).opts.concurrency).toEqual([{ limit: 1 }]);
    expect((dailyHealthSummaryCron as any).opts.retries).toBe(1);
    expect((dailyHealthSummaryCron as any).opts.concurrency).toEqual([{ limit: 1 }]);
  });

  it("respects JOB_SYNC_ENABLED kill switch", () => {
    delete process.env.JOB_SYNC_ENABLED;
    expect(isJobSyncEnabled()).toBe(true);

    process.env.JOB_SYNC_ENABLED = "true";
    expect(isJobSyncEnabled()).toBe(true);

    process.env.JOB_SYNC_ENABLED = "false";
    expect(isJobSyncEnabled()).toBe(false);
  });

  it("blocks Preview deployments from executing Inngest cron jobs unless opted in", () => {
    process.env.VERCEL_ENV = "preview";
    delete process.env.ALLOW_PREVIEW_INNGEST;
    expect(isPreviewDeploymentBlocked()).toBe(true);

    process.env.ALLOW_PREVIEW_INNGEST = "true";
    expect(isPreviewDeploymentBlocked()).toBe(false);

    process.env.VERCEL_ENV = "production";
    delete process.env.ALLOW_PREVIEW_INNGEST;
    expect(isPreviewDeploymentBlocked()).toBe(false);
  });

  it("supports DRY_RUN=true flag", () => {
    delete process.env.DRY_RUN;
    expect(isDryRun()).toBe(false);

    process.env.DRY_RUN = "true";
    expect(isDryRun()).toBe(true);
  });

  it("enforces run-level time guard expiration", () => {
    const expired = createRunTimeGuard(-10);
    expect(expired.isExpired()).toBe(true);
    expect(expired.remainingMs()).toBe(0);

    const active = createRunTimeGuard(10_000);
    expect(active.isExpired()).toBe(false);
    expect(active.remainingMs()).toBeGreaterThan(0);
  });

  it("trips circuit breaker after consecutive failures and resets on success", async () => {
    expect(isCircuitOpen().open).toBe(false);

    const r1 = await recordSyncFailure("timeout 1", { sendAlert: false });
    expect(r1.tripped).toBe(false);
    expect(isCircuitOpen().open).toBe(false);

    const r2 = await recordSyncFailure("timeout 2", { sendAlert: false });
    expect(r2.tripped).toBe(false);
    expect(isCircuitOpen().open).toBe(false);

    const r3 = await recordSyncFailure("timeout 3", { sendAlert: false });
    expect(r3.tripped).toBe(true);
    expect(isCircuitOpen().open).toBe(true);

    recordSyncSuccess();
    expect(isCircuitOpen().open).toBe(false);
  });

  it("handles onFailure safely without throwing even on malformed error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onFailure = (syncDiscoveryCron as any).opts.onFailure;
    await expect(onFailure({ error: undefined, event: undefined })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
  });
});
