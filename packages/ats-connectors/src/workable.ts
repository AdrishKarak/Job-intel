import type { NormalizedJob } from "@repo/shared-types";
import {
  stripHtml,
  isRemotePosition,
  extractSalaryRange,
  extractSkillsFromText,
} from "./normalize";
import { fetchJsonWithTimeout } from "./fetchWithTimeout";

export interface WorkableJobRaw {
  id?: number | string;
  shortcode: string;
  title: string;
  location?: {
    city?: string;
    region?: string;
    country?: string;
  };
  remote?: boolean;
  telecommuting?: boolean;
  url?: string;
  shortlink?: string;
  description?: string;
}

export interface WorkableResponse {
  results?: WorkableJobRaw[];
  jobs?: WorkableJobRaw[];
}

const MAX_BOARD_JOBS = 250;
const MAX_DESC_CHARS = 4000;

export async function fetchWorkableJobs(
  subdomain: string,
  companyName: string
): Promise<NormalizedJob[]> {
  const url = `https://apply.workable.com/api/v3/accounts/${subdomain}/jobs`;

  const data = await fetchJsonWithTimeout<WorkableResponse>(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "JobIntelBot/1.0",
    },
    body: JSON.stringify({}),
    timeoutMs: 10_000,
    maxAttempts: 2,
    label: `Workable(${subdomain})`,
  });

  const rawJobs = data.results || data.jobs || [];

  return rawJobs.slice(0, MAX_BOARD_JOBS).map((raw) => {
    const locParts = [raw.location?.city, raw.location?.region, raw.location?.country].filter(Boolean);
    const locationStr = locParts.length > 0 ? locParts.join(", ") : null;
    const remote = Boolean(raw.remote || raw.telecommuting) || isRemotePosition(locationStr, raw.title);
    const cleanDesc = stripHtml(raw.description || "").slice(0, MAX_DESC_CHARS);
    const { salaryMin, salaryMax } = extractSalaryRange(cleanDesc);
    const skills = extractSkillsFromText(`${raw.title}\n${cleanDesc}`);

    return {
      externalId: raw.shortcode || String(raw.id),
      title: raw.title.trim(),
      companyName,
      location: locationStr,
      remote,
      salaryMin,
      salaryMax,
      description: cleanDesc || raw.title,
      applicationUrl: raw.url || raw.shortlink || `https://apply.workable.com/${subdomain}/j/${raw.shortcode}/`,
      source: "WORKABLE" as const,
      skills,
    };
  });
}
