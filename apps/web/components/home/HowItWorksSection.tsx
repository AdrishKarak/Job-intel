"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { UploadCloud, Send, ArrowUpRight } from "lucide-react";
import { CustomGaugeIcon } from "@/components/icons/CustomIcons";

const STEPS = [
  {
    num: "01",
    title: "UPLOAD YOUR RESUME",
    desc: "Drop in your PDF or DOCX once. We automatically extract your core skills, experience level, and preferred roles.",
    icon: UploadCloud,
    accent: "bg-[#F8F4E8]",
  },
  {
    num: "02",
    title: "AI SCORES EVERY OPENING",
    desc: "We poll real company ATS boards daily and rank each job by how well it matches your exact background and salary goals.",
    icon: CustomGaugeIcon,
    accent: "bg-[#D2E823]",
  },
  {
    num: "03",
    title: "APPLY & TRACK IN ONE PLACE",
    desc: "Apply directly to verified company links with zero middlemen, and track interviews and offers in your personal CRM.",
    icon: Send,
    accent: "bg-[#F8F4E8]",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-16 md:py-24 space-y-12"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4"
      >
        <div className="space-y-3">
          <span className="inline-block px-3 py-1 rounded-full bg-[#09090B] text-[#D2E823] font-space-mono text-[12px] font-bold uppercase">
            3 SIMPLE STEPS
          </span>
          <h2 className="font-dela text-[1.75rem] sm:text-[2.2rem] md:text-[3.4rem] leading-[0.95] text-[#09090B] glitch-hover">
            HOW JOBINTEL WORKS
          </h2>
        </div>

        <Link href="/profile" className="btn-acid text-[14px] px-6 py-3 w-full sm:w-auto self-start md:self-auto">
          <span>Set Up Your Profile</span>
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          return (
            <motion.div
              key={step.num}
              initial={{ opacity: 0, y: 36, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.5,
                delay: idx * 0.12,
                ease: [0.23, 1, 0.32, 1],
              }}
              className={`rounded-[24px] p-7 bento-acid-card flex flex-col justify-between gap-8 ${step.accent}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-dela text-[2.2rem] leading-none text-[#09090B]">
                  {step.num}
                </span>
                <span className="p-3 rounded-[12px] bg-[#09090B] text-[#D2E823] border-2 border-[#09090B]">
                  <Icon className="w-5 h-5" />
                </span>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-dela text-[1.35rem] leading-tight text-[#09090B]">
                  {step.title}
                </h3>
                <p className="font-space text-[15px] text-[#09090B]/85 leading-relaxed font-medium">
                  {step.desc}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
