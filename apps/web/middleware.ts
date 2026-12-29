import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isAuthRoute = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)"]);

const isPublicApiRoute = createRouteMatcher([
  "/api/webhooks(.*)",
  "/api/inngest(.*)",
  "/api/trpc(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/_next") || pathname.startsWith("/api") || isPublicApiRoute(request)) {
    return;
  }

  const { userId } = await auth();

  // Signed-in users visiting auth pages are always routed straight to Home ("/")
  if (isAuthRoute(request)) {
    if (userId) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return;
  }

  // Unauthenticated users visiting Home ("/") or any app route go to Login ("/sign-in")
  if (!userId) {
    const signInUrl = new URL("/sign-in", request.url);
    return NextResponse.redirect(signInUrl);
  }
});

export const config = {
  matcher: [
    // Exclude _next, _vercel (Analytics/Speed Insights), static assets, Inngest webhooks, DB healthcheck, and external webhooks from Edge middleware
    "/((?!_next|_vercel|api/inngest|api/health-db|api/webhooks|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api/trpc|api/upload-resume-direct)(.*)",
  ],
};
