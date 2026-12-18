import { describe, it, expect, afterEach, vi } from "vitest";
import {
  syncDiscoveryCron,
  dailyReportCron,
  dailyHealthSummaryCron,
  isJobSyncEnabled,
  DEFAULT_JOB_SYNC_CRON,
} from "./functions";
import { maxDuration, runtime } from "@/app/api/inngest/route";

describe("Inngest Phase 1 Safeguards", () => {
  const origEnabled = process.env.JOB_SYNC_ENABLED;

  afterEach(() => {
    if (origEnabled === undefined) {
      delete process.env.JOB_SYNC_ENABLED;
    } else {
      process.env.JOB_SYNC_ENABLED = origEnabled;
    }
    vi.restoreAllMocks();
  });

  it("sets explicit runtime and conservative maxDuration on /api/inngest", () => {
    expect(runtime).toBe("nodejs");
    expect(maxDuration).toBe(60);
  });

  it("configures periodic-job-sync with retries=0 and once-daily cron", () => {
    const opts = (syncDiscoveryCron as any).opts;
    expect(opts.id).toBe("periodic-job-sync");
    expect(opts.retries).toBe(0);
    expect(JSON.stringify(opts.triggers)).toContain(DEFAULT_JOB_SYNC_CRON);
  });

  it("limits retries on daily-job-report-trigger and daily-health-summary", () => {
    expect((dailyReportCron as any).opts.retries).toBe(1);
    expect((dailyHealthSummaryCron as any).opts.retries).toBe(1);
  });

  it("respects JOB_SYNC_ENABLED kill switch", () => {
    delete process.env.JOB_SYNC_ENABLED;
    expect(isJobSyncEnabled()).toBe(true);

    process.env.JOB_SYNC_ENABLED = "true";
    expect(isJobSyncEnabled()).toBe(true);

    process.env.JOB_SYNC_ENABLED = "false";
    expect(isJobSyncEnabled()).toBe(false);
  });

  it("handles onFailure safely without throwing even on malformed error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onFailure = (syncDiscoveryCron as any).opts.onFailure;
    await expect(onFailure({ error: undefined, event: undefined })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledOnce();
  });
});
