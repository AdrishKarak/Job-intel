"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { AcidLogo } from "./AcidLogo";

export function AcidFooter() {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  return (
    <footer className="w-full bg-[#09090B] text-[#F8F4E8] border-t-2 border-[#09090B] mt-12">
      <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-16 md:py-20 space-y-14">
        {/* Top Row: Brand + Newsletter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-14 border-b-2 border-[#F8F4E8]/20">
          <div className="lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-3">
              <AcidLogo size={42} inverted />
              <span className="font-dela text-[24px] text-[#F8F4E8] glitch-hover">
                JOBINTEL
              </span>
            </Link>
            <p className="font-space text-[15px] text-[#F8F4E8]/75 max-w-[380px] leading-relaxed">
              Your personal AI career radar. Discover high-fit roles early,
              spot skill gaps, and stay organized from first click to offer.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <span className="font-space-mono text-[12px] uppercase tracking-wider text-[#D2E823] font-bold">
              WEEKLY JOB DROPS NEWSLETTER
            </span>
            <p className="font-space text-[15px] text-[#F8F4E8]/80">
              Get a hand-picked digest of high-paying remote and hybrid engineering roles every Monday.
            </p>

            {subscribed ? (
              <div className="flex items-center gap-2.5 p-4 rounded-[12px] border-2 border-[#D2E823] bg-[#D2E823]/10 font-space-mono text-[13px] text-[#D2E823]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>You&apos;re on the list! Watch your inbox on Monday.</span>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row gap-3 pt-1"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  aria-label="Email address for weekly job drops"
                  className="flex-1 px-4 py-3.5 rounded-[12px] bg-transparent border-2 border-[#F8F4E8] text-[#F8F4E8] placeholder:text-[#F8F4E8]/45 font-space-mono text-[14px] focus:outline-none focus:border-[#D2E823]"
                />
                <button
                  type="submit"
                  className="px-7 py-3.5 rounded-[12px] bg-[#D2E823] text-[#09090B] border-2 border-[#D2E823] font-dela text-[14px] uppercase tracking-tight hover:bg-[#F8F4E8] hover:border-[#F8F4E8] transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <span>Subscribe</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* 3-Column Footer Links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-10">
          <div className="space-y-4">
            <div className="font-space-mono text-[11px] uppercase tracking-widest text-[#D2E823] font-bold">
              Platform
            </div>
            <ul className="space-y-2.5 font-space font-bold uppercase tracking-wide text-[14px]">
              <li>
                <Link href="/dashboard" className="hover:text-[#D2E823] transition-colors">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/jobs" className="hover:text-[#D2E823] transition-colors">
                  Jobs CRM
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-[#D2E823] transition-colors">
                  Candidate Profile
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <div className="font-space-mono text-[11px] uppercase tracking-widest text-[#D2E823] font-bold">
              Info
            </div>
            <ul className="space-y-2.5 font-space font-bold uppercase tracking-wide text-[14px]">
              <li>
                <a href="#bento-grid" className="hover:text-[#D2E823] transition-colors">
                  AI Match Scoring
                </a>
              </li>
              <li>
                <a href="#new-drops" className="hover:text-[#D2E823] transition-colors">
                  New Role Drops
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-[#D2E823] transition-colors">
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <div className="font-space-mono text-[11px] uppercase tracking-widest text-[#D2E823] font-bold">
              Account
            </div>
            <ul className="space-y-2.5 font-space font-bold uppercase tracking-wide text-[14px]">
              <li>
                <Link href="/sign-up" className="hover:text-[#D2E823] transition-colors">
                  Create Free Account
                </Link>
              </li>
              <li>
                <Link href="/sign-in" className="hover:text-[#D2E823] transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <a href="#top" className="hover:text-[#D2E823] transition-colors">
                  Back to Top ↑
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-8 border-t border-[#F8F4E8]/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-space-mono text-[11px] text-[#F8F4E8]/60">
          <span>© {new Date().getFullYear()} JOBINTEL PLATFORM. BUILT FOR CANDIDATES.</span>
          <span>HUMAN-IN-THE-LOOP · ZERO SPAM POLICY</span>
        </div>
      </div>
    </footer>
  );
}
