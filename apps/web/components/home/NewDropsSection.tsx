"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAuth } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Sparkles,
  Loader2,
  Radar,
} from "lucide-react";
import { trpc } from "@/lib/trpc/client";

function formatSalary(min?: number | null, max?: number | null): string {
  if (min && max) {
    return `${min.toLocaleString()} – ${max.toLocaleString()}`;
  }
  if (min) return `${min.toLocaleString()}+`;
  if (max) return `Up to ${max.toLocaleString()}`;
  return "Not listed";
}

function formatRelativeTime(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return "JUST NOW";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return mins <= 1 ? "JUST NOW" : `${mins}M AGO`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}H AGO`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1D AGO" : `${days}D AGO`;
}

function formatSourceTag(source: string): string {
  switch (source) {
    case "GREENHOUSE":
      return "GREENHOUSE";
    case "LEVER":
      return "LEVER";
    case "ASHBY":
      return "ASHBY";
    case "WORKDAY":
      return "WORKDAY";
    case "SMARTRECRUITERS":
      return "SMARTRECRUITERS";
    case "WORKABLE":
      return "WORKABLE";
    case "FIRECRAWL":
      return "CAREER PAGE";
    default:
      return "DIRECT ATS";
  }
}

export function NewDropsSection() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { isLoaded, isSignedIn } = useAuth();

  const { data, isLoading } = trpc.jobs.list.useQuery(
    {
      filters: { onlyMatching: false },
      page: 1,
      limit: 8,
      sort: "newest",
    },
    {
      enabled: Boolean(isLoaded && isSignedIn),
      staleTime: 2 * 60 * 1000,
    }
  );

  const jobs = data?.jobs ?? [];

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
          <span className="inline-flex items-center gap-1.5 font-space-mono text-[12px] font-bold uppercase tracking-wider text-[#09090B]/70">
            <span className="w-2 h-2 rounded-full bg-[#09090B]" />
            LIVE FROM YOUR DATABASE
          </span>
          <h2 className="font-dela text-[2rem] sm:text-[2.4rem] md:text-[3.6rem] leading-[0.9] text-[#09090B] glitch-hover">
            NEW DROPS
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/jobs"
            className="btn-nav-sm px-3.5 py-2.5 text-[12px] bg-[#D2E823] whitespace-nowrap"
          >
            <span>All Jobs{data?.total ? ` (${data.total})` : ""}</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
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

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center gap-3 py-16 px-6 rounded-[20px] bg-[#F8F4E8] border-2 border-[#09090B] shadow-[8px_8px_0px_0px_#09090B] font-space-mono text-xs font-bold uppercase text-[#09090B]">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading your latest discovered jobs...</span>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && jobs.length === 0 && (
        <div className="p-8 sm:p-10 rounded-[20px] bg-[#F8F4E8] border-2 border-[#09090B] shadow-[8px_8px_0px_0px_#09090B] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D2E823] border-2 border-[#09090B] font-space-mono text-[11px] font-bold uppercase">
              <Radar className="w-3.5 h-3.5" />
              Ready To Hunt
            </span>
            <h3 className="font-dela text-[1.4rem] sm:text-[1.7rem] text-[#09090B]">
              NO JOBS DISCOVERED YET
            </h3>
            <p className="font-space text-[15px] text-[#09090B]/75">
              Set your target roles and skills in your Profile, then run your first job sync to fill this feed with real openings.
            </p>
          </div>
          <Link
            href="/profile"
            className="btn-acid px-6 py-3.5 text-[14px] whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <span>Open Profile</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* Real Jobs Horizontal Scrolling Container */}
      {!isLoading && jobs.length > 0 && (
        <div
          ref={scrollRef}
          className="flex gap-6 overflow-x-auto no-scrollbar pb-4 pt-2"
        >
          {jobs.map((job, idx) => {
            const accentBg = idx % 2 === 0 ? "bg-[#D2E823]" : "bg-[#F8F4E8]";
            const hasScore =
              job.matchScore !== null && job.matchScore !== undefined;
            const matchBadge = hasScore
              ? `${Math.round(job.matchScore as number)}% MATCH`
              : "NEW";
            const salaryLabel = formatSalary(job.salaryMin, job.salaryMax);
            const discoveredAgo = formatRelativeTime(job.discoveredAt);
            const locationLabel =
              job.location || (job.remote ? "Remote" : "Location unlisted");

            return (
              <motion.article
                key={job.id}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.45,
                  delay: Math.min(idx, 5) * 0.05,
                  ease: [0.23, 1, 0.32, 1],
                }}
                whileHover={{ y: -4 }}
                className="shrink-0 w-[280px] sm:w-[320px] rounded-[20px] bg-[#F8F4E8] border-2 border-[#09090B] shadow-[8px_8px_0px_0px_#09090B] p-4 flex flex-col justify-between gap-4"
              >
                {/* Square Visual Card */}
                <div
                  className={`relative w-full aspect-square rounded-[14px] border-2 border-[#09090B] overflow-hidden p-5 flex flex-col justify-between ${accentBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#09090B] text-[#D2E823] font-space-mono text-[10px] font-bold whitespace-nowrap">
                      {hasScore && <Sparkles className="w-3 h-3" />}
                      {matchBadge}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#F8F4E8] border-2 border-[#09090B] font-space-mono text-[10px] font-bold text-[#09090B] truncate">
                      {formatSourceTag(job.source)}
                    </span>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <span className="block font-space-mono text-[12px] font-bold uppercase text-[#09090B]/70 truncate">
                      {job.company.name}
                    </span>
                    <h3 className="font-dela text-[1.2rem] leading-[1.08] text-[#09090B] line-clamp-3">
                      {job.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t-2 border-[#09090B]/20 font-space-mono text-[11px] font-bold text-[#09090B]">
                    <span className="flex items-center gap-1 min-w-0 truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{locationLabel}</span>
                    </span>
                    <span className="shrink-0 text-[10px] text-[#09090B]/70">
                      {discoveredAgo}
                    </span>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="min-w-0">
                    <div className="font-space-mono text-[10px] uppercase text-[#09090B]/65 font-bold">
                      {salaryLabel === "Not listed" ? "STATUS" : "COMPENSATION"}
                    </div>
                    <div className="font-space font-bold text-[14px] text-[#09090B] truncate">
                      {salaryLabel === "Not listed"
                        ? job.status.replace(/_/g, " ")
                        : salaryLabel}
                    </div>
                  </div>

                  <a
                    href={job.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-nav-sm px-3.5 py-2 text-[13px] bg-[#D2E823] shrink-0"
                  >
                    <span>Apply</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
