"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import "./home.css";
import { CustomCursor } from "@/components/home/CustomCursor";
import { HomeHeader } from "@/components/home/HomeHeader";
import { HeroSection } from "@/components/home/HeroSection";
import { BentoFeatureGrid } from "@/components/home/BentoFeatureGrid";
import { NewDropsSection } from "@/components/home/NewDropsSection";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import { AcidFooter } from "@/components/home/AcidFooter";

const MARQUEE_ITEMS = [
  "100% PERSONALIZED MATCHING",
  "DIRECT COMPANY ATS FEEDS",
  "SKILL GAP ROADMAPS",
  "ZERO AUTO-APPLY SPAM",
  "BUILT-IN APPLICATION CRM",
  "INSTANT RESUME SCORING",
];

export default function HomePage() {
  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        className="acid-page relative min-h-screen w-full overflow-x-clip selection:bg-[#D2E823] selection:text-[#09090B]"
      >
        {/* Global SVG Noise Overlay at 3% opacity */}
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 h-full w-full opacity-[0.03]"
        >
          <filter id="acid-noise-filter">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="4"
              stitchTiles="stitch"
            />
          </filter>
          <rect width="100%" height="100%" filter="url(#acid-noise-filter)" />
        </svg>

        {/* Interactive Custom Cursor (32x32, mix-blend-difference, 0.2 lerp) */}
        <CustomCursor />

        <HomeHeader />

        <main>
          <HeroSection />

          {/* Continuous 20s Linear Marquee */}
          <div className="w-full bg-[#09090B] text-[#D2E823] border-y-2 border-[#09090B] py-3.5 overflow-hidden select-none">
            <div className="animate-acid-marquee">
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex items-center gap-6 px-6 font-dela text-[15px] md:text-[18px] tracking-tight whitespace-nowrap"
                >
                  <span>{item}</span>
                  <span className="text-[#F8F4E8]">✦</span>
                </div>
              ))}
            </div>
          </div>

          <BentoFeatureGrid />
          <NewDropsSection />
          <HowItWorksSection />
        </main>

        <AcidFooter />
      </div>
    </MotionConfig>
  );
}
