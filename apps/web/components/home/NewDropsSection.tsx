"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin } from "lucide-react";

interface JobDrop {
  id: string;
  role: string;
  company: string;
  location: string;
  salary: string;
  match: string;
  tag: string;
  accentBg: string;
  soldOut?: boolean;
}

const JOB_DROPS: JobDrop[] = [
  {
    id: "drop-1",
    role: "Senior Product Engineer",
    company: "Vercel",
    location: "Remote · Global",
    salary: "$185k – $220k",
    match: "96% MATCH",
    tag: "HOT DROP",
    accentBg: "bg-[#D2E823]",
  },
  {
    id: "drop-2",
    role: "AI Systems Engineer",
    company: "Anthropic",
    location: "San Francisco / Hybrid",
    salary: "$210k – $275k",
    match: "92% MATCH",
    tag: "NEW TODAY",
    accentBg: "bg-[#F8F4E8]",
  },
  {
    id: "drop-3",
    role: "Staff Full-Stack Engineer",
    company: "Razorpay",
    location: "Bengaluru · Hybrid",
    salary: "₹52L – ₹70L",
    match: "91% MATCH",
    tag: "VERIFIED",
    accentBg: "bg-[#D2E823]",
  },
  {
    id: "drop-4",
    role: "Design Systems Lead",
    company: "Figma",
    location: "Remote · US/EU",
    salary: "$190k – $235k",
    match: "84% MATCH",
    tag: "CLOSED",
    accentBg: "bg-[#F8F4E8]",
    soldOut: true,
  },
  {
    id: "drop-5",
    role: "Founding Backend Engineer",
    company: "Linear",
    location: "Remote · Worldwide",
    salary: "$175k – $215k",
    match: "89% MATCH",
    tag: "DIRECT ATS",
    accentBg: "bg-[#D2E823]",
  },
];

export function NewDropsSection() {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const offset = direction === "left" ? -344 : 344;
    scrollRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  return (
    <section
      id="new-drops"
      className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-16 md:py-24 space-y-8"
    >
      {/* Arrow-Navigation Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
      >
        <div className="space-y-2">
          <span className="font-space-mono text-[12px] font-bold uppercase tracking-wider text-[#09090B]/70">
            CURATED DAILY OPPORTUNITIES
          </span>
          <h2 className="font-dela text-[2rem] sm:text-[2.4rem] md:text-[3.6rem] leading-[0.9] text-[#09090B] glitch-hover">
            NEW DROPS
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => scrollByAmount("left")}
            aria-label="Scroll drops left"
            className="btn-nav-sm p-3"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount("right")}
            aria-label="Scroll drops right"
            className="btn-nav-sm p-3"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </motion.div>

      {/* Horizontal Scrolling Container (320px cards, 2px borders, 8px hard shadows) */}
      <div
        ref={scrollRef}
        className="flex gap-6 overflow-x-auto no-scrollbar pb-4 pt-2"
      >
        {JOB_DROPS.map((drop, idx) => (
          <motion.article
            key={drop.id}
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{
              duration: 0.45,
              delay: idx * 0.06,
              ease: [0.23, 1, 0.32, 1],
            }}
            whileHover={drop.soldOut ? undefined : { y: -4 }}
            className="shrink-0 w-[280px] sm:w-[320px] rounded-[20px] bg-[#F8F4E8] border-2 border-[#09090B] shadow-[8px_8px_0px_0px_#09090B] p-4 flex flex-col justify-between gap-4"
          >
            {/* Square Image / Visual Container */}
            <div
              className={`relative w-full aspect-square rounded-[14px] border-2 border-[#09090B] overflow-hidden p-5 flex flex-col justify-between ${
                drop.accentBg
              } ${drop.soldOut ? "grayscale opacity-60" : ""}`}
            >
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-[#09090B] text-[#D2E823] font-space-mono text-[11px] font-bold">
                  {drop.soldOut ? "SOLD OUT" : drop.match}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#F8F4E8] border-2 border-[#09090B] font-space-mono text-[10px] font-bold text-[#09090B]">
                  {drop.tag}
                </span>
              </div>

              <div className="space-y-1.5">
                <span className="font-space-mono text-[12px] font-bold uppercase text-[#09090B]/70">
                  {drop.company}
                </span>
                <h3 className="font-dela text-[1.35rem] leading-[1.05] text-[#09090B]">
                  {drop.role}
                </h3>
              </div>

              <div className="flex items-center justify-between pt-3 border-t-2 border-[#09090B]/20 font-space-mono text-[11px] font-bold text-[#09090B]">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {drop.location}
                </span>
              </div>
            </div>

            {/* Card Footer */}
            <div className="flex items-center justify-between px-1">
              <div>
                <div className="font-space-mono text-[10px] uppercase text-[#09090B]/65 font-bold">
                  COMPENSATION
                </div>
                <div className="font-space font-bold text-[15px] text-[#09090B]">
                  {drop.salary}
                </div>
              </div>

              {drop.soldOut ? (
                <span className="px-3.5 py-2 rounded-[10px] border-2 border-[#09090B]/40 font-space-mono text-[12px] font-bold text-[#09090B]/50 cursor-not-allowed">
                  FILLED
                </span>
              ) : (
                <Link
                  href="/jobs"
                  className="btn-nav-sm px-3.5 py-2 text-[13px] bg-[#D2E823]"
                >
                  <span>View Role</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
