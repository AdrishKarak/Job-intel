"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { HomeHeader } from "@/components/home/HomeHeader";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();

  // Prevent child queries from executing before Clerk has finished loading credentials
  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#F8F4E8] flex flex-col items-center justify-center p-6 select-none">
        <div className="p-8 bg-[#F8F4E8] border-2 border-[#09090B] rounded-[20px] shadow-[8px_8px_0px_0px_#09090B] flex flex-col items-center gap-4 max-w-sm text-center">
          <div className="w-10 h-10 rounded-full border-4 border-[#09090B] border-t-[#D2E823] animate-spin" />
          <h2 className="font-display text-xl uppercase tracking-tight text-[#09090B]">
            Authenticating Session
          </h2>
          <p className="font-mono text-xs text-[#09090B]/70">
            Validating secure credentials and syncing intelligence telemetry...
          </p>
        </div>
      </div>
    );
  }

  // Graceful state when user is not signed in
  if (!isSignedIn) {
    return (
      <div className="min-h-screen bg-[#F8F4E8] flex flex-col items-center justify-center p-6 select-none">
        <div className="p-8 bg-[#F8F4E8] border-2 border-[#09090B] rounded-[20px] shadow-[8px_8px_0px_0px_#09090B] flex flex-col items-center gap-4 max-w-md text-center">
          <div className="px-3.5 py-1.5 bg-[#D2E823] border-2 border-[#09090B] rounded-full shadow-[2px_2px_0px_0px_#09090B] font-mono font-bold text-xs uppercase text-[#09090B]">
            Sign In Required
          </div>
          <h2 className="font-display text-2xl uppercase tracking-tight text-[#09090B]">
            Access Restricted
          </h2>
          <p className="font-mono text-xs text-[#09090B]/70 leading-relaxed">
            Please authenticate to access your autonomous dashboard, tracked jobs CRM, and personalized candidate profile.
          </p>
          <Link
            href="/sign-in"
            className="w-full py-3.5 px-4 bg-[#09090B] text-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[4px_4px_0px_0px_#09090B] font-display text-sm neo-shadow-press uppercase tracking-tight text-center"
          >
            Sign In Now →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F4E8] text-[#09090B] flex flex-col antialiased relative">
      {/* Global SVG Noise Overlay at 3% opacity */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 h-full w-full opacity-[0.03]"
      >
        <filter id="app-noise-filter">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="4"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#app-noise-filter)" />
      </svg>

      {/* Unified Top Navigation Bar (same as Home page) */}
      <HomeHeader />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        <main className="flex-1 px-4 sm:px-6 md:px-8 py-6 sm:py-8 lg:py-10 w-full min-w-0 overflow-x-hidden">
          <div className="max-w-[1400px] mx-auto w-full min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
