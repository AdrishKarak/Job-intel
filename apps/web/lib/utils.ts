import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ApplicationStatus } from "@repo/shared-types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const statusColorMap: Record<
  ApplicationStatus,
  { bg: string; text: string; border: string; label: string }
> = {
  DISCOVERED: {
    bg: "bg-[#F8F4E8]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Discovered",
  },
  SAVED: {
    bg: "bg-[#EFEAD8]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Saved",
  },
  APPLIED: {
    bg: "bg-[#D2E823]/45",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Applied",
  },
  OA_RECEIVED: {
    bg: "bg-[#9ED8FF]/70",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "OA Received",
  },
  OA_CLEARED: {
    bg: "bg-[#9ED8FF]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "OA Cleared",
  },
  INTERVIEW_SCHEDULED: {
    bg: "bg-[#FFB4D8]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Interview Scheduled",
  },
  INTERVIEW_CLEARED: {
    bg: "bg-[#D2E823]/80",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Interview Cleared",
  },
  OFFER: {
    bg: "bg-[#D2E823]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Offer",
  },
  REJECTED: {
    bg: "bg-[#FFA8A0]",
    text: "text-[#09090B]",
    border: "border-[#09090B]",
    label: "Rejected",
  },
  GHOSTED: {
    bg: "bg-[#E4DFD1]",
    text: "text-[#09090B]/70",
    border: "border-[#09090B]",
    label: "Ghosted",
  },
};

/**
 * Formats a salary amount in Indian Rupees (₹ / Rs / LPA).
 * - >= 1,00,00,000 (1 Crore): e.g. "₹1.2 Cr"
 * - >= 1,00,000 (1 Lakh): e.g. "₹12 LPA" or "₹12.5 LPA"
 * - < 1,00,000: e.g. "₹85,000"
 */
export function formatSalaryInr(amount: number): string {
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000;
    return `₹${Number(cr.toFixed(2))} Cr`;
  }
  if (amount >= 100_000) {
    const lpa = amount / 100_000;
    return `₹${Number(lpa.toFixed(2))} LPA`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

/**
 * Formats a salary range in Indian Rupees (₹).
 * Examples:
 * - 1200000, 1800000 -> "₹12 - ₹18 LPA"
 * - 600000, null -> "From ₹6 LPA"
 * - null, 1500000 -> "Up to ₹15 LPA"
 * - 50000, 80000 -> "₹50,000 - ₹80,000"
 */
export function formatSalaryRangeInr(min?: number | null, max?: number | null): string {
  if (!min && !max) return "--";

  if (min && max) {
    if (min >= 10_000_000 && max >= 10_000_000) {
      return `₹${Number((min / 10_000_000).toFixed(2))} - ₹${Number((max / 10_000_000).toFixed(2))} Cr`;
    }
    if (min >= 100_000 || max >= 100_000) {
      const minStr = min ? `${Number((min / 100_000).toFixed(1))}` : "0";
      const maxStr = max ? `${Number((max / 100_000).toFixed(1))}` : "DOE";
      return `₹${minStr} - ₹${maxStr} LPA`;
    }
    return `₹${min.toLocaleString("en-IN")} - ₹${max.toLocaleString("en-IN")}`;
  }

  if (min) {
    if (min >= 10_000_000) return `From ₹${Number((min / 10_000_000).toFixed(2))} Cr`;
    if (min >= 100_000) return `From ₹${Number((min / 100_000).toFixed(1))} LPA`;
    return `From ₹${min.toLocaleString("en-IN")}`;
  }

  if (max) {
    if (max >= 10_000_000) return `Up to ₹${Number((max / 10_000_000).toFixed(2))} Cr`;
    if (max >= 100_000) return `Up to ₹${Number((max / 100_000).toFixed(1))} LPA`;
    return `Up to ₹${max.toLocaleString("en-IN")}`;
  }

  return "--";
}
