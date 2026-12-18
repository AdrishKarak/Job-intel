import type { NormalizedJob } from "@repo/shared-types";
import {
  stripHtml,
  isRemotePosition,
  extractSalaryRange,
  extractSkillsFromText,
} from "./normalize";
import { fetchJsonWithTimeout } from "./fetchWithTimeout";

export interface LeverPostingRaw {
  id: string;
  text: string;
  categories?: {
    location?: string;
    team?: string;
    commitment?: string;
  };
  descriptionPlain?: string;
  description?: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number;
}

const MAX_BOARD_JOBS = 250;
const MAX_DESC_CHARS = 4000;

export async function fetchLeverJobs(
  siteSlug: string,
  companyName: string
): Promise<NormalizedJob[]> {
  const url = `https://api.lever.co/v0/postings/${siteSlug}?mode=json`;

  const postings = await fetchJsonWithTimeout<LeverPostingRaw[]>(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "JobIntelBot/1.0",
    },
    timeoutMs: 10_000,
    maxAttempts: 2,
    label: `Lever(${siteSlug})`,
  });

  if (!Array.isArray(postings)) {
    return [];
  }

  return postings.slice(0, MAX_BOARD_JOBS).map((raw) => {
    const rawDescription = (raw.descriptionPlain || stripHtml(raw.description || "")).slice(0, MAX_DESC_CHARS);
    const locationName = raw.categories?.location ?? null;
    const remote = isRemotePosition(locationName, raw.text);
    const { salaryMin, salaryMax } = extractSalaryRange(rawDescription);
    const skills = extractSkillsFromText(`${raw.text}\n${rawDescription}`);

    return {
      externalId: raw.id,
      title: raw.text.trim(),
      companyName,
      location: locationName,
      remote,
      salaryMin,
      salaryMax,
      description: rawDescription || raw.text,
      applicationUrl: raw.applyUrl || raw.hostedUrl || `https://jobs.lever.co/${siteSlug}/${raw.id}`,
      source: "LEVER" as const,
      skills,
    };
  });
}
