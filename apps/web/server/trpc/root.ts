import { router, publicProcedure } from "./trpc";
import { profileRouter } from "./profileRouter";
import { jobsRouter } from "./jobsRouter";
import { dashboardRouter } from "./dashboardRouter";
import { reportsRouter } from "./reportsRouter";
import { apiKeysRouter } from "./apiKeysRouter";

export const appRouter = router({
  ping: publicProcedure.query(() => {
    return {
      message: "pong",
      timestamp: new Date().toISOString(),
    };
  }),
  profile: profileRouter,
  jobs: jobsRouter,
  dashboard: dashboardRouter,
  reports: reportsRouter,
  apiKeys: apiKeysRouter,
});

export type AppRouter = typeof appRouter;
