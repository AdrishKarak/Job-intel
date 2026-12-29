"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Target, Kanban, KeyRound, ShieldCheck, ArrowUpRight } from "lucide-react";
import { CustomSparkleIcon } from "@/components/icons/CustomIcons";

const BYOK_PROVIDERS = ["Gemini", "Groq", "OpenAI", "Claude", "OpenRouter"];

const MATCH_BARS = [
  { label: "Skills & Stack Overlap", pct: 94 },
  { label: "Experience & Seniority Fit", pct: 89 },
  { label: "Location & Compensation", pct: 96 },
];

export function BentoFeatureGrid() {
  return (
    <section
      id="bento-grid"
      className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-16 md:py-24 space-y-10"
    >
      {/* Section Header */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4"
      >
        <div className="space-y-3">
          <span className="inline-block px-3 py-1 rounded-full bg-[#D2E823] border-2 border-[#09090B] font-space-mono text-[12px] font-bold uppercase">
            Built For Job Seekers
          </span>
          <h2 className="font-dela text-[1.75rem] sm:text-[2.2rem] md:text-[3.4rem] leading-[0.95] text-[#09090B] glitch-hover">
            WHY CANDIDATES LOVE IT
          </h2>
        </div>
        <p className="font-space text-[16px] text-[#09090B]/80 max-w-[400px] font-medium">
          No more scrolling through 300 irrelevant listings. Get clear, honest
          match scores and stay organized from discovery to offer.
        </p>
      </motion.div>

      {/* Varied Aspect Ratio Bento Grid (One 2x2 Dark Card + Two 1x1 Dot-Pattern Cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 lg:grid-rows-2 gap-6">
        {/* Large 2x2 Dark Card */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
          className="lg:col-span-2 lg:row-span-2 relative overflow-hidden rounded-[24px] bg-[#09090B] text-[#F8F4E8] bento-acid-card p-5 sm:p-7 md:p-10 flex flex-col justify-between min-h-[380px] sm:min-h-[420px]"
        >
          {/* Subtle background image at 40% opacity with mix-blend-overlay */}
          <img
            src="/bento-dark.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover opacity-40 mix-blend-overlay pointer-events-none select-none"
          />

          <div className="relative z-10 space-y-4 max-w-[540px]">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] font-space-mono text-[11px] font-bold uppercase">
              <CustomSparkleIcon size={15} />
              <span>Smart AI Matching</span>
            </div>
            <h3 className="font-dela text-[1.5rem] sm:text-[1.9rem] md:text-[2.8rem] leading-[0.95] text-[#F8F4E8]">
              MATCHING THAT READS BETWEEN THE LINES
            </h3>
            <p className="font-space text-[16px] text-[#F8F4E8]/80 leading-relaxed">
              We combine hard filters (salary, remote preferences, years of
              experience) with deep semantic AI understanding of your resume—so
              you only spend energy on roles you can genuinely win.
            </p>
          </div>

          {/* Animated Match Breakdown Bars */}
          <div className="relative z-10 mt-8 p-5 rounded-[16px] bg-[#09090B]/85 border-2 border-[#F8F4E8]/25 space-y-4">
            {MATCH_BARS.map((bar, idx) => (
              <div key={bar.label} className="space-y-1.5">
                <div className="flex justify-between font-space-mono text-[12px] font-bold">
                  <span className="text-[#F8F4E8]">{bar.label}</span>
                  <span className="text-[#D2E823]">{bar.pct}%</span>
                </div>
                <div className="w-full h-3 bg-[#F8F4E8]/15 border border-[#F8F4E8]/30 rounded-[4px] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${bar.pct}%` }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{
                      duration: 0.85,
                      delay: 0.15 * idx,
                      ease: [0.23, 1, 0.32, 1],
                    }}
                    className="h-full bg-[#D2E823]"
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* 1x1 Card 1: Dot Pattern */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.23, 1, 0.32, 1] }}
          className="rounded-[24px] bg-[#F8F4E8] dot-pattern bento-acid-card p-7 flex flex-col justify-between min-h-[230px]"
        >
          <div className="flex items-center justify-between">
            <span className="p-3 rounded-[12px] bg-[#D2E823] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]">
              <Target className="w-6 h-6 text-[#09090B]" />
            </span>
            <span className="font-space-mono text-[12px] font-bold bg-[#F8F4E8] px-2.5 py-1 border-2 border-[#09090B] rounded-full">
              SKILL RADAR
            </span>
          </div>
          <div className="space-y-2 bg-[#F8F4E8]/90 p-3 rounded-[12px] border-2 border-[#09090B]">
            <h3 className="font-dela text-[1.25rem] leading-tight text-[#09090B]">
              SPOT MISSING SKILLS FAST
            </h3>
            <p className="font-space text-[14px] text-[#09090B]/80 font-medium">
              See which 1 or 2 skills appear most in your dream jobs so you know
              exactly what to learn next.
            </p>
          </div>
        </motion.div>

        {/* 1x1 Card 2: Dot Pattern */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, delay: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className="rounded-[24px] bg-[#D2E823] dot-pattern bento-acid-card p-7 flex flex-col justify-between min-h-[230px]"
        >
          <div className="flex items-center justify-between">
            <span className="p-3 rounded-[12px] bg-[#F8F4E8] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]">
              <Kanban className="w-6 h-6 text-[#09090B]" />
            </span>
            <span className="font-space-mono text-[12px] font-bold bg-[#F8F4E8] px-2.5 py-1 border-2 border-[#09090B] rounded-full">
              BUILT-IN CRM
            </span>
          </div>
          <div className="space-y-2 bg-[#F8F4E8] p-3 rounded-[12px] border-2 border-[#09090B]">
            <h3 className="font-dela text-[1.25rem] leading-tight text-[#09090B]">
              DITCH THE SPREADSHEETS
            </h3>
            <p className="font-space text-[14px] text-[#09090B]/80 font-medium">
              Track saved jobs, online assessments, interviews, and offers in
              one effortless pipeline.
            </p>
          </div>
        </motion.div>
      </div>

      {/* Full-Width BYOK Feature Card */}
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, delay: 0.15, ease: [0.23, 1, 0.32, 1] }}
        className="rounded-[24px] bg-[#F8F4E8] bento-acid-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="space-y-4 max-w-2xl">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2.5 rounded-[12px] bg-[#D2E823] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]">
              <KeyRound className="w-5 h-5 text-[#09090B]" />
            </span>
            <span className="font-space-mono text-[11px] font-bold uppercase bg-[#09090B] text-[#D2E823] px-2.5 py-1 rounded-full">
              NEW · BYOK
            </span>
            <span className="inline-flex items-center gap-1 font-space-mono text-[11px] font-bold uppercase bg-[#F8F4E8] text-[#09090B] px-2.5 py-1 border-2 border-[#09090B] rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              AES-256-GCM Encrypted
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="font-dela text-[1.4rem] sm:text-[1.8rem] leading-[1.02] text-[#09090B]">
              BRING YOUR OWN AI API KEYS
            </h3>
            <p className="font-space text-[15px] text-[#09090B]/80 font-medium leading-relaxed">
              Plug in a <strong>Main</strong> and optional{" "}
              <strong>Backup</strong> key for automatic failover on resume
              parsing and match explanations. When your keys are saved, platform
              keys are completely bypassed.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {BYOK_PROVIDERS.map((provider) => (
              <span
                key={provider}
                className="px-3 py-1 bg-[#09090B] text-[#F8F4E8] border-2 border-[#09090B] rounded-[8px] font-space-mono text-[11px] font-bold uppercase"
              >
                {provider}
              </span>
            ))}
          </div>
        </div>

        <Link
          href="/profile"
          className="btn-acid px-6 py-3.5 text-[14px] whitespace-nowrap shrink-0 self-start lg:self-center"
        >
          <span>Configure Keys</span>
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </motion.div>
    </section>
  );
}
