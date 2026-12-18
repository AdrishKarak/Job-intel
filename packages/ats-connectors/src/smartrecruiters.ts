import type { NormalizedJob } from "@repo/shared-types";
import {
  isRemotePosition,
  extractSalaryRange,
  extractSkillsFromText,
} from "./normalize";
import { fetchJsonWithTimeout } from "./fetchWithTimeout";

export interface SmartRecruitersJobRaw {
  id: string;
  name: string;
  refNumber?: string;
  location?: {
    city?: string;
    region?: string;
    country?: string;
    remote?: boolean;
  };
  department?: { label?: string };
  releasedDate?: string;
}

export interface SmartRecruitersResponse {
  content?: SmartRecruitersJobRaw[];
}

const MAX_BOARD_JOBS = 250;

export async function fetchSmartRecruitersJobs(
  companyIdentifier: string,
  companyName: string
): Promise<NormalizedJob[]> {
  const url = `https://api.smartrecruiters.com/v1/companies/${companyIdentifier}/postings?limit=100`;

  const data = await fetchJsonWithTimeout<SmartRecruitersResponse>(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "JobIntelBot/1.0",
    },
    timeoutMs: 10_000,
    maxAttempts: 2,
    label: `SmartRecruiters(${companyIdentifier})`,
  });

  const rawJobs = data.content || [];

  return rawJobs.slice(0, MAX_BOARD_JOBS).map((raw) => {
    const locParts = [raw.location?.city, raw.location?.region, raw.location?.country].filter(Boolean);
    const locationStr = locParts.length > 0 ? locParts.join(", ") : null;
    const remote = Boolean(raw.location?.remote) || isRemotePosition(locationStr, raw.name);
    const { salaryMin, salaryMax } = extractSalaryRange(raw.name);
    const skills = extractSkillsFromText(raw.name);

    return {
      externalId: String(raw.id),
      title: raw.name.trim(),
      companyName,
      location: locationStr,
      remote,
      salaryMin,
      salaryMax,
      description: `${raw.name} - ${companyName} (${locationStr || (remote ? "Remote" : "Not specified")})`,
      applicationUrl: `https://jobs.smartrecruiters.com/${companyIdentifier}/${raw.id}`,
      source: "SMARTRECRUITERS" as const,
      skills,
    };
  });
}
