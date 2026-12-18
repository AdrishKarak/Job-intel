import type { NormalizedJob } from "@repo/shared-types";
import {
  stripHtml,
  isRemotePosition,
  extractSalaryRange,
  extractSkillsFromText,
} from "./normalize";
import { fetchJsonWithTimeout } from "./fetchWithTimeout";

export interface GreenhouseJobRaw {
  id: number | string;
  title: string;
  location?: { name: string };
  absolute_url: string;
  content?: string;
  updated_at?: string;
}

export interface GreenhouseResponse {
  jobs: GreenhouseJobRaw[];
}

const MAX_BOARD_JOBS = 250;
const MAX_DESC_CHARS = 4000;

export async function fetchGreenhouseJobs(
  boardToken: string,
  companyName: string
): Promise<NormalizedJob[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`;

  const data = await fetchJsonWithTimeout<GreenhouseResponse>(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "JobIntelBot/1.0",
    },
    timeoutMs: 10_000,
    maxAttempts: 2,
    label: `Greenhouse(${boardToken})`,
  });

  if (!Array.isArray(data.jobs)) {
    return [];
  }

  return data.jobs.slice(0, MAX_BOARD_JOBS).map((raw) => {
    const rawDescription = raw.content || "";
    const cleanDescription = stripHtml(rawDescription).slice(0, MAX_DESC_CHARS);
    const locationName = raw.location?.name ?? null;
    const remote = isRemotePosition(locationName, raw.title);
    const { salaryMin, salaryMax } = extractSalaryRange(cleanDescription);
    const skills = extractSkillsFromText(`${raw.title}\n${cleanDescription}`);

    return {
      externalId: String(raw.id),
      title: raw.title.trim(),
      companyName,
      location: locationName,
      remote,
      salaryMin,
      salaryMax,
      description: cleanDescription || raw.title,
      applicationUrl: raw.absolute_url,
      source: "GREENHOUSE" as const,
      skills,
    };
  });
}
