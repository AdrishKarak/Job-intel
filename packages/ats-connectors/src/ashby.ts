import type { NormalizedJob } from "@repo/shared-types";
import {
  stripHtml,
  isRemotePosition,
  extractSalaryRange,
  extractSkillsFromText,
} from "./normalize";
import { fetchJsonWithTimeout } from "./fetchWithTimeout";

export interface AshbyJobRaw {
  id: string;
  title: string;
  location?: string;
  department?: string;
  isRemote?: boolean;
  jobUrl?: string;
  applyUrl?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
}

export interface AshbyResponse {
  jobs?: AshbyJobRaw[];
  jobPostings?: AshbyJobRaw[];
}

const MAX_BOARD_JOBS = 250;
const MAX_DESC_CHARS = 4000;

export async function fetchAshbyJobs(
  boardName: string,
  companyName: string
): Promise<NormalizedJob[]> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${boardName}`;

  const data = await fetchJsonWithTimeout<AshbyResponse>(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "JobIntelBot/1.0",
    },
    timeoutMs: 10_000,
    maxAttempts: 2,
    label: `Ashby(${boardName})`,
  });

  const rawJobs = data.jobs || data.jobPostings || [];

  return rawJobs.slice(0, MAX_BOARD_JOBS).map((raw) => {
    const rawDesc = raw.descriptionPlain || raw.descriptionHtml || "";
    const cleanDesc = stripHtml(rawDesc).slice(0, MAX_DESC_CHARS);
    const locationStr = raw.location || null;
    const remote = raw.isRemote || isRemotePosition(locationStr, raw.title);
    const { salaryMin, salaryMax } = extractSalaryRange(cleanDesc);
    const skills = extractSkillsFromText(`${raw.title}\n${cleanDesc}`);

    return {
      externalId: String(raw.id),
      title: raw.title.trim(),
      companyName,
      location: locationStr,
      remote,
      salaryMin,
      salaryMax,
      description: cleanDesc || raw.title,
      applicationUrl: raw.jobUrl || raw.applyUrl || `https://jobs.ashbyhq.com/${boardName}/${raw.id}`,
      source: "ASHBY" as const,
      skills,
    };
  });
}
