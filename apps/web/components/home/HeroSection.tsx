"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, CheckCircle2, MapPin } from "lucide-react";
import { CustomTargetIcon } from "@/components/icons/CustomIcons";

const HERO_LINES = ["LAND ROLES", "THAT ACTUALLY", "FIT YOU."];

export function HeroSection() {
  const { isSignedIn } = useAuth();
  const sectionRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });

  const imageY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const floatingCardY = useTransform(scrollYProgress, [0, 1], [0, -32]);

  return (
    <section
      ref={sectionRef}
      className="relative w-full max-w-[1400px] mx-auto px-4 md:px-8 pt-10 pb-16 md:pt-14 md:pb-24 overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
        {/* Left Side: 7 Columns */}
        <div className="lg:col-span-7 space-y-7">
          {/* Pill-shaped Sticker Badge (rotated -2deg, #D2E823 bg) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: -2 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D2E823] border-2 border-[#09090B] shadow-[4px_4px_0px_0px_#09090B]"
          >
            <CustomTargetIcon size={16} className="text-[#09090B]" />
            <span className="font-space-mono text-[12px] font-bold uppercase tracking-wider text-[#09090B]">
              AI Job Search Without the Guesswork
            </span>
          </motion.div>

          {/* Massive Display Headline (up to 7.6rem, line-height 0.85, glitch-on-hover) */}
          <h1 className="font-dela text-[clamp(2.1rem,9.2vw,7.6rem)] leading-[0.88] sm:leading-[0.85] text-[#09090B] select-none">
            {HERO_LINES.map((line, idx) => (
              <span key={line} className="block overflow-hidden pb-1">
                <motion.span
                  initial={{ y: "105%" }}
                  animate={{ y: "0%" }}
                  transition={{
                    duration: 0.55,
                    delay: 0.08 * idx,
                    ease: [0.23, 1, 0.32, 1],
                  }}
                  className="block glitch-hover"
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>

          {/* Customer-Friendly Subtext */}
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.28, ease: [0.23, 1, 0.32, 1] }}
            className="font-space text-[17px] md:text-[19px] leading-[1.55] text-[#09090B]/85 max-w-[560px] font-medium"
          >
            Upload your resume once. Our AI scans top tech company job boards
            every day, scores every opening against your real skills, and helps
            you apply with total confidence.
          </motion.p>

          {/* Primary + Secondary CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.38, ease: [0.23, 1, 0.32, 1] }}
            className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5 sm:gap-4 pt-2"
          >
            <Link
              href={isSignedIn ? "/dashboard" : "/sign-up"}
              className="btn-acid text-[15px] sm:text-[16px] md:text-[18px] w-full sm:w-auto"
            >
              <span>{isSignedIn ? "Go to Dashboard" : "Start Free Search"}</span>
              <ArrowUpRight className="w-5 h-5" />
            </Link>

            <a
              href="#new-drops"
              className="btn-acid-secondary text-[15px] md:text-[16px] w-full sm:w-auto"
            >
              <span>Explore Live Drops</span>
            </a>
          </motion.div>

          {/* Trust Micro-Stats */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.48 }}
            className="flex flex-wrap items-center gap-5 pt-2 font-space-mono text-[12px] font-bold text-[#09090B]/75"
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#09090B]" />
              No spam or auto-apply bots
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#09090B]" />
              Transparent match breakdown
            </span>
          </motion.div>
        </div>

        {/* Right Side: 5 Columns — 32px radius image card + overlapping floating card */}
        <div className="lg:col-span-5 relative pt-4 pb-16 sm:pb-12 lg:pb-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.18, ease: [0.23, 1, 0.32, 1] }}
            style={{ y: imageY }}
            className="relative rounded-[32px] border-2 border-[#09090B] shadow-[8px_8px_0px_0px_#09090B] overflow-hidden bg-[#09090B] aspect-[4/4.6]"
          >
            <img
              src="/hero-acid.jpg"
              alt="Neo-brutalist 3D career intelligence illustration"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-[#F8F4E8] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B] font-space-mono text-[11px] font-bold uppercase text-[#09090B]">
              LIVE MATCH ENGINE
            </div>
          </motion.div>

          {/* Floating Overlapping Asset Card (8px hard shadow + ±10px float) */}
          <motion.div
            initial={{ opacity: 0, x: -24, y: 20 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.6, delay: 0.42, ease: [0.23, 1, 0.32, 1] }}
            style={{ y: floatingCardY }}
            className="absolute -bottom-2 left-2 right-4 sm:left-4 lg:-left-6 sm:right-auto sm:w-[310px] z-10"
          >
            <div className="animate-acid-float bg-[#F8F4E8] border-2 border-[#09090B] rounded-[16px] p-4 shadow-[8px_8px_0px_0px_#09090B] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#D2E823] border-2 border-[#09090B] font-space-mono text-[11px] font-bold text-[#09090B]">
                  94% GREAT FIT
                </span>
                <span className="font-space-mono text-[11px] text-[#09090B]/70">
                  2m ago
                </span>
              </div>
              <div>
                <h3 className="font-dela text-[15px] leading-tight text-[#09090B]">
                  STAFF FRONTEND ENGINEER
                </h3>
                <p className="font-space text-[13px] font-bold text-[#09090B]/75 flex items-center gap-1 mt-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Linear · Remote / Hybrid</span>
                </p>
              </div>
              <div className="pt-1 flex items-center justify-between border-t-2 border-[#09090B]/15 font-space-mono text-[11px] font-bold">
                <span>Skills: React, TS, GraphQL</span>
                <span className="text-[#09090B]">₹48L–65L</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
