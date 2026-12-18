import { serve } from "inngest/next";
import { inngest } from "@/server/inngest/client";
import {
  dailyReportCron,
  syncDiscoveryCron,
  syncUserJobsWorker,
  dailyHealthSummaryCron,
} from "@/server/inngest/functions";

export const runtime = "nodejs";
// Conservative cap on Hobby Fluid compute (max 300s allowed) so hung steps fail fast
export const maxDuration = 60;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    dailyReportCron,
    syncDiscoveryCron,
    syncUserJobsWorker,
    dailyHealthSummaryCron,
  ],
});
