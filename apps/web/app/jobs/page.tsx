
"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { trpc } from "@/lib/trpc/client";
import { statusColorMap, formatSalaryRangeInr } from "@/lib/utils";
import { JobDetailPanel } from "./components/JobDetailPanel";
import type { ApplicationStatus } from "@repo/shared-types";
import {
  Briefcase,
  Search,
  Filter,
  RefreshCw,
  Info,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  MapPin,
  Building,
  Download,
  ExternalLink,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  CustomRadarIcon,
  CustomSparkleIcon,
  CustomIndiaIcon,
  CustomGlobeIcon,
  CustomExcelIcon,
  CustomJobsIcon,
} from "@/components/icons/CustomIcons";

export default function JobsPage() {
  const utils = trpc.useUtils();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedRole, setDebouncedRole] = useState<string | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [locationFilter, setLocationFilter] = useState<"ALL" | "INDIA" | "REMOTE">("ALL");
  const [onlyMatching, setOnlyMatching] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: "success" | "info" | "warning";
    message: string;
  } | null>(null);

  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search keystrokes to eliminate redundant network queries and DB scans
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRole(searchInput.trim() || undefined);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
    };
  }, []);

  const showNotification = (type: "success" | "info" | "warning", message: string) => {
    setNotification({ type, message });
    if (notificationTimerRef.current) {
      clearTimeout(notificationTimerRef.current);
    }
    notificationTimerRef.current = setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 7000);
  };

  const filters = useMemo(
    () => ({
      role: debouncedRole,
      status: selectedStatus === "ALL" ? undefined : (selectedStatus as ApplicationStatus),
      remote: locationFilter === "REMOTE" ? true : undefined,
      location: locationFilter === "INDIA" ? "India" : undefined,
      onlyMatching,
    }),
    [debouncedRole, selectedStatus, locationFilter, onlyMatching]
  );

  const { data, isLoading, isFetching, refetch } = trpc.jobs.list.useQuery(
    {
      filters,
      page,
      limit: pageSize,
      sort: "newest",
    },
    {
      placeholderData: (previousData) => previousData,
    }
  );

  const syncMutation = trpc.jobs.syncDiscovery.useMutation({
    onSuccess: (res) => {
      utils.jobs.list.invalidate();
      utils.dashboard.getSummary.invalidate();
      if (res.newJobsCount > 0) {
        showNotification(
          "success",
          `Polled ATS boards: Discovered ${res.newJobsCount} new matching jobs (${res.updatedJobsCount} existing updated) across ${res.companiesQueried} employers.`
        );
      } else if (res.updatedJobsCount > 0) {
        showNotification(
          "info",
          `Polled ATS boards: All matching jobs are currently up to date (${res.updatedJobsCount} postings refreshed across ${res.companiesQueried} employers).`
        );
      } else {
        const total = res.totalMatchingInDb ?? "your";
        showNotification(
          "info",
          `Polled ${res.companiesQueried} employer ATS boards: Postings are up to date (${total} matching positions active in your CRM).`
        );
      }
    },
    onError: (err) => {
      showNotification("warning", `ATS Polling error: ${err.message}`);
    },
  });

  const pruneMutation = trpc.jobs.pruneIrrelevant.useMutation({
    onSuccess: (res) => {
      utils.jobs.list.invalidate();
      utils.dashboard.getSummary.invalidate();
      showNotification(
        "info",
        `Pruned ${res.deletedCount} irrelevant / non-matching jobs from your database.`
      );
    },
    onError: (err) => {
      showNotification("warning", `Prune error: ${err.message}`);
    },
  });

  const scoreAllMutation = trpc.jobs.scoreAll.useMutation({
    onSuccess: (res) => {
      utils.jobs.list.invalidate();
      utils.dashboard.getSummary.invalidate();
      showNotification(
        "success",
        `Scored ${res.scoredCount} jobs against your profile.`
      );
    },
    onError: (err) => {
      showNotification("warning", `Scoring error: ${err.message}`);
    },
  });

  const cleanupMutation = trpc.jobs.cleanupExpired.useMutation({
    onSuccess: (res) => {
      utils.jobs.list.invalidate();
      showNotification(
        "info",
        `Cleaned up ${res.deletedCount} expired jobs (>15 days).`
      );
    },
    onError: (err) => {
      showNotification("warning", `Cleanup error: ${err.message}`);
    },
  });

  const exportExcelMutation = trpc.reports.exportExcel.useMutation({
    onSuccess: (res) => {
      const byteCharacters = atob(res.data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: res.mimeType });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    },
  });

  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    setPage(1);
  };

  const handleStatusChange = (val: string) => {
    setSelectedStatus(val);
    setPage(1);
  };

  const handleLocationFilterChange = (val: "ALL" | "INDIA" | "REMOTE") => {
    setLocationFilter(val);
    setPage(1);
  };

  const handleMatchingChange = (val: boolean) => {
    setOnlyMatching(val);
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="border-b-2 border-[#09090B] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D2E823] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B] font-mono text-[11px] font-bold uppercase mb-3">
              <Briefcase className="w-3.5 h-3.5 text-[#09090B]" />
              <span>Live Pipeline</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl tracking-tight text-[#09090B] uppercase leading-[0.95]">
              Jobs CRM
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#09090B]/75 font-medium max-w-2xl">
              Real-time pipeline tracking, deterministic candidate matching, and application milestones across India tech hubs &amp; global employers.
            </p>
          </div>

          {/* Action Buttons Toolbar */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button
              onClick={() => exportExcelMutation.mutate()}
              disabled={exportExcelMutation.isPending}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#F8F4E8] hover:bg-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B] font-bold text-xs neo-shadow-press"
              title="Download verified job postings as Excel spreadsheet"
            >
              <CustomExcelIcon size={15} />
              <span>{exportExcelMutation.isPending ? "Exporting..." : "Export Excel"}</span>
            </button>

            <button
              onClick={() => pruneMutation.mutate()}
              disabled={pruneMutation.isPending}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#FFA8A0]/40 hover:bg-[#FFA8A0] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B] font-bold text-xs neo-shadow-press text-[#09090B]"
              title="Remove non-matching / irrelevant discovered jobs from database"
            >
              <Trash2 className={`w-3.5 h-3.5 ${pruneMutation.isPending ? "animate-spin" : ""}`} />
              <span>{pruneMutation.isPending ? "Pruning..." : "Prune Unmatched"}</span>
            </button>

            <button
              onClick={() => scoreAllMutation.mutate({})}
              disabled={scoreAllMutation.isPending}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B] font-bold text-xs neo-shadow-press"
              title="Calculate deterministic candidate match scores for all discovered positions"
            >
              <CustomSparkleIcon size={15} animated={scoreAllMutation.isPending} />
              <span>{scoreAllMutation.isPending ? "Scoring..." : "Score All"}</span>
            </button>

            <button
              onClick={() => cleanupMutation.mutate()}
              disabled={cleanupMutation.isPending}
              className="inline-flex px-3.5 py-2.5 bg-[#F8F4E8] hover:bg-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B] font-bold text-xs neo-shadow-press"
              title="Clean up postings expired beyond 15 days retention"
            >
              <span>Cleanup (15d)</span>
            </button>

            <button
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#09090B] text-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[4px_4px_0px_0px_#09090B] font-display text-xs uppercase neo-shadow-press"
              title="Poll Greenhouse, Lever, Ashby, Workday, and Indian tech career portals"
            >
              <CustomRadarIcon
                size={16}
                animated={syncMutation.isPending}
                className="text-[#D2E823]"
              />
              <span>{syncMutation.isPending ? "Polling ATS..." : "Sync Discovery"}</span>
            </button>
          </div>
        </div>

        {/* Notification Banner */}
        {notification && (
          <div
            className={`p-3.5 sm:p-4 border-2 border-ink rounded-[12px] shadow-neo flex items-start sm:items-center justify-between gap-3 transition-all ${notification.type === "success"
                ? "bg-mint text-ink"
                : notification.type === "warning"
                  ? "bg-amber-100 text-ink"
                  : "bg-paper text-ink"
              }`}
          >
            <div className="flex items-center gap-2.5 font-bold text-xs font-mono">
              {notification.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-ink" />
              ) : notification.type === "warning" ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-ink" />
              ) : (
                <Info className="w-4 h-4 shrink-0 text-ink" />
              )}
              <span>{notification.message}</span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="p-1 hover:bg-neutral-200 border border-ink text-xs font-bold"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="neo-card p-3.5 sm:p-4 bg-paper flex flex-wrap items-center gap-3">
          <div className="w-full md:flex-1 md:min-w-[240px] relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-ink/60" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search by role, company, or city (e.g. Stripe, Bengaluru, Software)..."
              className="w-full pl-9 pr-8 py-2.5 border-2 border-[#09090B] rounded-[12px] bg-[#F8F4E8] text-xs font-mono focus:outline-none focus:shadow-[2px_2px_0px_0px_#09090B]"
            />
            {searchInput && (
              <button
                onClick={() => handleSearchChange("")}
                className="absolute right-2.5 top-2.5 text-ink/50 hover:text-ink text-xs font-bold"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-2 border-[#09090B] rounded-[12px] p-1 bg-[#EFEAD8]">
            <button
              onClick={() => handleLocationFilterChange("ALL")}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-bold uppercase transition-colors ${locationFilter === "ALL"
                  ? "bg-[#09090B] text-[#D2E823] shadow-[2px_2px_0px_0px_#09090B]"
                  : "bg-transparent text-[#09090B] hover:bg-[#D2E823]/50"
                }`}
            >
              All Regions
            </button>
            <button
              onClick={() => handleLocationFilterChange("INDIA")}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-bold uppercase transition-colors flex items-center gap-1.5 ${locationFilter === "INDIA"
                  ? "bg-[#09090B] text-[#D2E823] shadow-[2px_2px_0px_0px_#09090B]"
                  : "bg-transparent text-[#09090B] hover:bg-[#D2E823]/50"
                }`}
            >
              <CustomIndiaIcon size={15} />
              <span>India Hubs</span>
            </button>
            <button
              onClick={() => handleLocationFilterChange("REMOTE")}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-bold uppercase transition-colors flex items-center gap-1.5 ${locationFilter === "REMOTE"
                  ? "bg-[#09090B] text-[#D2E823] shadow-[2px_2px_0px_0px_#09090B]"
                  : "bg-transparent text-[#09090B] hover:bg-[#D2E823]/50"
                }`}
            >
              <CustomGlobeIcon size={15} />
              <span>Remote Only</span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-[#09090B]/70 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 border-2 border-[#09090B] rounded-[12px] bg-[#F8F4E8] text-xs font-bold uppercase focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="DISCOVERED">Discovered</option>
              <option value="SAVED">Saved</option>
              <option value="APPLIED">Applied</option>
              <option value="OA_RECEIVED">OA Received</option>
              <option value="OA_CLEARED">OA Cleared</option>
              <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
              <option value="INTERVIEW_CLEARED">Interview Cleared</option>
              <option value="OFFER">Offer</option>
              <option value="REJECTED">Rejected</option>
              <option value="GHOSTED">Ghosted</option>
            </select>
          </div>

          <label className="w-full sm:w-auto flex items-center gap-2 cursor-pointer select-none text-xs font-bold uppercase text-[#09090B] px-3 py-2 bg-[#D2E823] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B]">
            <input
              type="checkbox"
              checked={onlyMatching}
              onChange={(e) => handleMatchingChange(e.target.checked)}
              className="w-4 h-4 accent-ink border-2 border-ink"
            />
            <span className="flex items-center gap-1.5">
              <CustomSparkleIcon size={14} className="text-ink" />
              <span>Match Profile Filter</span>
            </span>
          </label>
        </div>

        {/* Mobile Jobs Card View (< 768px) */}
        <div className={`md:hidden space-y-3 transition-opacity duration-150 ${isFetching && data ? "opacity-60" : "opacity-100"}`}>
          {isLoading && !data ? (
            <div className="neo-card p-8 text-center text-xs font-mono text-ink/70">
              Loading discovered jobs...
            </div>
          ) : data?.jobs && data.jobs.length > 0 ? (
            data.jobs.map((job) => {
              const statusMeta = statusColorMap[job.status as ApplicationStatus];
              const score = job.matchScore ? Math.round(job.matchScore) : null;

              return (
                <div
                  key={job.id}
                  onClick={() => setSelectedJobId(job.id)}
                  className="neo-card p-4 bg-paper space-y-3 cursor-pointer active:translate-y-0.5 transition-transform"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-ink leading-snug">{job.title}</h3>
                      <div className="text-[11px] font-mono text-ink/70 flex flex-wrap items-center gap-1.5 mt-1">
                        <Building className="w-3 h-3 shrink-0" />
                        <span>{job.company.name}</span>
                        <span className="text-[9px] px-1.5 py-0.2 bg-neutral-200 border border-ink/40 rounded">
                          {job.source}
                        </span>
                      </div>
                    </div>
                    {score !== null && (
                      <span
                        className={`shrink-0 px-2.5 py-0.5 border border-[#09090B] rounded-full text-xs font-mono font-bold ${
                          score >= 80
                            ? "bg-[#D2E823]"
                            : score >= 70
                              ? "bg-[#9ED8FF]"
                              : "bg-[#F8F4E8]"
                        }`}
                      >
                        {score}%
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-ink/80">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0 text-ink/50" />
                      <span>{job.location || (job.remote ? "Remote" : "N/A")}</span>
                    </span>
                    <span className="font-bold text-ink">
                      {formatSalaryRangeInr(job.salaryMin, job.salaryMax)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-ink/15">
                    <span
                      className={`inline-block px-2.5 py-0.5 border border-[#09090B] rounded-full text-[10px] font-mono font-bold uppercase shadow-[2px_2px_0px_0px_#09090B] ${statusMeta.bg}`}
                    >
                      {statusMeta.label}
                    </span>

                    <div className="flex items-center gap-2">
                      {job.applicationUrl && (
                        <a
                          href={job.applicationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] rounded-[10px] text-xs font-bold shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press"
                        >
                          <span>Apply</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedJobId(job.id);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#F8F4E8] hover:bg-[#D2E823] border-2 border-[#09090B] rounded-[10px] text-xs font-bold shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press"
                      >
                        <span>Inspect</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="neo-card p-8 text-center space-y-3">
              <div className="inline-block p-4 bg-paper border-2 border-ink shadow-neo">
                <CustomJobsIcon size={28} className="text-ink" />
              </div>
              <p className="font-display text-sm uppercase text-ink">
                No Jobs Matching Your Criteria
              </p>
              <p className="text-xs font-mono text-ink/60">
                Click &quot;Sync Discovery&quot; to poll Greenhouse, Lever, Ashby, Workday, and Indian Tech career platforms.
              </p>
            </div>
          )}
        </div>

        {/* Desktop Jobs Table (>= 768px) */}
        <div className="hidden md:block neo-card bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#09090B] bg-[#09090B] text-[11px] font-mono uppercase text-[#D2E823] tracking-wider">
                  <th className="py-3.5 px-4">Role &amp; Company</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Compensation</th>
                  <th className="py-3.5 px-4">Match Score</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y-2 divide-ink/10 text-xs font-sans transition-opacity duration-150 ${isFetching && data ? "opacity-60" : "opacity-100"}`}>
                {isLoading && !data ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs font-mono text-ink/70">
                      Loading discovered jobs...
                    </td>
                  </tr>
                ) : data?.jobs && data.jobs.length > 0 ? (
                  data.jobs.map((job) => {
                    const statusMeta = statusColorMap[job.status as ApplicationStatus];
                    const score = job.matchScore ? Math.round(job.matchScore) : null;

                    return (
                      <tr
                        key={job.id}
                        onClick={() => setSelectedJobId(job.id)}
                        className="hover:bg-neutral-50 transition-none cursor-pointer border-b border-ink/20"
                      >
                        <td className="py-3.5 px-4 font-bold text-ink">
                          <div className="flex items-center gap-2">
                            <span>{job.title}</span>
                          </div>
                          <div className="text-[11px] font-mono text-ink/70 font-normal flex items-center gap-1.5 mt-0.5">
                            <Building className="w-3 h-3" />
                            <span>{job.company.name}</span>
                            <span className="text-[9px] px-1 bg-neutral-200 border border-ink/40">
                              {job.source}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-ink/80 font-mono text-xs">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-ink/50" />
                            <span>{job.location || (job.remote ? "Remote" : "N/A")}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs text-ink">
                          {formatSalaryRangeInr(job.salaryMin, job.salaryMax)}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs">
                          {score !== null ? (
                            <span
                              className={`px-2.5 py-0.5 border border-[#09090B] rounded-full font-bold ${score >= 80
                                  ? "bg-[#D2E823]"
                                  : score >= 70
                                    ? "bg-[#9ED8FF]"
                                    : "bg-[#F8F4E8]"
                                }`}
                            >
                              {score}%
                            </span>
                          ) : (
                            <span className="text-ink/40 font-mono">--</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 border border-[#09090B] rounded-full text-[10px] font-mono font-bold uppercase shadow-[2px_2px_0px_0px_#09090B] ${statusMeta.bg}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {job.applicationUrl && (
                              <a
                                href={job.applicationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 px-3 py-1 bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] rounded-[10px] text-xs font-bold shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press"
                                title="Open official job application page"
                              >
                                <span>Apply</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedJobId(job.id);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1 bg-[#F8F4E8] hover:bg-[#D2E823] border-2 border-[#09090B] rounded-[10px] text-xs font-bold shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press"
                            >
                              <span>Inspect</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-16 text-center space-y-3">
                      <div className="inline-block p-4 bg-paper border-2 border-ink shadow-neo">
                        <CustomJobsIcon size={28} className="text-ink" />
                      </div>
                      <p className="font-display text-sm uppercase text-ink">
                        No Jobs Matching Your Criteria
                      </p>
                      <p className="text-xs font-mono text-ink/60">
                        Click "Sync Discovery" to poll Greenhouse, Lever, Ashby, Workday, and Indian Tech career platforms.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination Bar */}
        {data && data.total > 0 && (
          <div className="neo-card p-3.5 sm:p-4 bg-paper flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 border-2 border-ink">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 sm:gap-4 text-xs font-mono text-ink">
              <span>
                Showing <strong className="font-bold">{(page - 1) * pageSize + 1}</strong> to{" "}
                <strong className="font-bold">{Math.min(page * pageSize, data.total)}</strong> of{" "}
                <strong className="font-bold">{data.total}</strong> jobs
              </span>
              <div className="flex items-center gap-1.5 pl-3 border-l-2 border-ink/30">
                <span className="text-[11px] font-bold uppercase text-ink/70">Per Page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1 bg-paper border border-ink text-xs font-mono font-bold focus:outline-none"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            {/* Pagination Controls */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setPage(1)}
                disabled={page <= 1}
                className="p-1.5 bg-paper border border-ink shadow-neo-sm font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed neo-shadow-press"
                title="First Page"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 px-3 py-1.5 bg-paper border border-ink shadow-neo-sm font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed neo-shadow-press"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <span className="px-3 py-1 bg-neutral-100 border border-ink text-xs font-mono font-bold">
                Page {page} of {data.totalPages || 1}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(data.totalPages || 1, p + 1))}
                disabled={page >= (data.totalPages || 1)}
                className="flex items-center gap-1 px-3 py-1.5 bg-paper border border-ink shadow-neo-sm font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed neo-shadow-press"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPage(data.totalPages || 1)}
                disabled={page >= (data.totalPages || 1)}
                className="p-1.5 bg-paper border border-ink shadow-neo-sm font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed neo-shadow-press"
                title="Last Page"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Detail Panel */}
      {selectedJobId && (
        <JobDetailPanel
          jobId={selectedJobId}
          onClose={() => setSelectedJobId(null)}
          onStatusUpdated={() => utils.jobs.list.invalidate()}
        />
      )}
    </AppShell>
  );
}
