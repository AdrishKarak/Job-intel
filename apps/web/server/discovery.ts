import { prisma } from "@repo/db";
import {
  fetchGreenhouseJobs,
  fetchLeverJobs,
  fetchAshbyJobs,
  fetchSmartRecruitersJobs,
  fetchWorkableJobs,
  fetchWorkdayJobs,
  scrapeJobsWithFirecrawl,
  fetchOpenPlatformJobs,
} from "@repo/ats-connectors";
import type { NormalizedJob } from "@repo/shared-types";
import { evaluateJobMatch, type CandidateFitCriteria } from "./jobFilterEngine";

export interface DiscoverySyncResult {
  newJobsCount: number;
  updatedJobsCount: number;
  skippedUnchangedCount: number;
  createdJobIds: string[];
  companiesQueried: number;
  companiesFailed: { companyId: string; companyName: string; reason: string }[];
  totalMatchingInDb: number;
  stoppedEarly: boolean;
  budgetExhausted: boolean;
  durationMs: number;
  dryRun?: boolean;
}

export interface DiscoverySyncOptions {
  companyIds?: string[];
  limitPerCompany?: number;
  maxCompanies?: number;
  maxCrawlCompanies?: number;
  maxExternalCalls?: number;
  deadlineMs?: number;
  includeOpenPlatforms?: boolean;
  skipRotation?: boolean;
  dryRun?: boolean;
}

interface ExistingJobSnapshot {
  id: string;
  title: string;
  location: string | null;
  remote: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  applicationUrl: string;
}

const skillCache = new Map<string, string>();
let skillCacheHydrated = false;

async function hydrateSkillCache(): Promise<void> {
  if (skillCacheHydrated && skillCache.size > 0) return;
  const allSkills = await prisma.skill.findMany({
    select: { id: true, name: true },
  });
  for (const s of allSkills) {
    skillCache.set(s.name, s.id);
  }
  skillCacheHydrated = true;
}

async function resolveSkillIds(skillNames: string[]): Promise<string[]> {
  if (skillNames.length === 0) return [];
  const missing: string[] = [];
  const resolved: string[] = [];

  for (const rawName of skillNames) {
    const name = rawName.trim();
    if (!name) continue;
    const cached = skillCache.get(name);
    if (cached) {
      resolved.push(cached);
    } else {
      missing.push(name);
    }
  }

  if (missing.length > 0) {
    await prisma.skill.createMany({
      data: missing.map((name) => ({ name })),
      skipDuplicates: true,
    });
    const fetched = await prisma.skill.findMany({
      where: { name: { in: missing } },
      select: { id: true, name: true },
    });
    for (const s of fetched) {
      skillCache.set(s.name, s.id);
      resolved.push(s.id);
    }
  }

  return Array.from(new Set(resolved));
}

/**
 * Persists a normalized job into PostgreSQL, skipping unchanged postings with zero writes
 * and batching JobSkill inserts.
 */
async function persistDiscoveredJob(
  userId: string,
  companyId: string,
  companyName: string,
  rawJob: NormalizedJob,
  expiresAt: Date,
  now: Date,
  existingJobMap: Map<string, ExistingJobSnapshot>
): Promise<{ status: "created" | "updated" | "skipped"; jobId?: string }> {
  try {
    const key = `${companyId}:${rawJob.externalId}`;
    const existing = existingJobMap.get(key);

    if (existing) {
      const normalizedLoc = rawJob.location ?? null;
      const hasChanged =
        existing.title !== rawJob.title ||
        existing.location !== normalizedLoc ||
        existing.remote !== rawJob.remote ||
        existing.salaryMin !== (rawJob.salaryMin ?? null) ||
        existing.salaryMax !== (rawJob.salaryMax ?? null) ||
        existing.applicationUrl !== rawJob.applicationUrl;

      if (!hasChanged) {
        return { status: "skipped" };
      }

      await prisma.job.update({
        where: { id: existing.id },
        data: {
          title: rawJob.title,
          description: rawJob.description,
          location: normalizedLoc,
          remote: rawJob.remote,
          salaryMin: rawJob.salaryMin,
          salaryMax: rawJob.salaryMax,
          applicationUrl: rawJob.applicationUrl,
          updatedAt: now,
        },
      });
      existingJobMap.set(key, {
        id: existing.id,
        title: rawJob.title,
        location: normalizedLoc,
        remote: rawJob.remote,
        salaryMin: rawJob.salaryMin ?? null,
        salaryMax: rawJob.salaryMax ?? null,
        applicationUrl: rawJob.applicationUrl,
      });
      return { status: "updated", jobId: existing.id };
    }

    const job = await prisma.job.create({
      data: {
        userId,
        companyId,
        externalId: rawJob.externalId,
        title: rawJob.title,
        description: rawJob.description,
        location: rawJob.location,
        remote: rawJob.remote,
        salaryMin: rawJob.salaryMin,
        salaryMax: rawJob.salaryMax,
        applicationUrl: rawJob.applicationUrl,
        source: rawJob.source as any,
        status: "DISCOVERED",
        discoveredAt: now,
        expiresAt,
      },
      select: { id: true },
    });

    existingJobMap.set(key, {
      id: job.id,
      title: rawJob.title,
      location: rawJob.location ?? null,
      remote: rawJob.remote,
      salaryMin: rawJob.salaryMin ?? null,
      salaryMax: rawJob.salaryMax ?? null,
      applicationUrl: rawJob.applicationUrl,
    });

    // Record initial status + bulk link skills in parallel
    const skillIds = await resolveSkillIds(rawJob.skills);
    await Promise.all([
      prisma.applicationStatusHistory.create({
        data: {
          userId,
          jobId: job.id,
          status: "DISCOVERED",
          note: `Discovered from ${companyName} (${rawJob.source})`,
        },
      }),
      skillIds.length > 0
        ? prisma.jobSkill.createMany({
            data: skillIds.map((skillId) => ({
              jobId: job.id,
              skillId,
              required: true,
            })),
            skipDuplicates: true,
          })
        : Promise.resolve(),
    ]);

    return { status: "created", jobId: job.id };
  } catch (err: any) {
    console.warn(`Failed to persist job ${rawJob.externalId}:`, err.message);
    return { status: "skipped" };
  }
}

export const JOB_RETENTION_DAYS = 15;
const CRAWL_ATS_TYPES_LIST = ["WELLFOUND", "CUSTOM_FIRECRAWL", "CUSTOM_PUPPETEER"] as const;
const CRAWL_ATS_TYPES = new Set<string>(CRAWL_ATS_TYPES_LIST);

/**
 * Selects a balanced round-robin batch of active companies ordered by least-recently-synced (updatedAt ASC).
 * Splits native ATS boards from crawled sites so alphabetical enum ordering never starves
 * SmartRecruiters (Bosch), Lever (Palantir, Meesho), Ashby (Notion, Ramp), Workday, or Firecrawl sites.
 */
export async function selectBalancedCompanies(options?: {
  maxNative?: number;
  maxCrawl?: number;
}) {
  const maxNative = options?.maxNative ?? 18;
  const maxCrawl = options?.maxCrawl ?? 4;

  const [nativeCompanies, crawlCompanies] = await Promise.all([
    maxNative > 0
      ? prisma.company.findMany({
          where: {
            active: true,
            atsType: { notIn: [...CRAWL_ATS_TYPES_LIST] },
          },
          orderBy: { updatedAt: "asc" },
          take: maxNative,
        })
      : Promise.resolve([]),
    maxCrawl > 0
      ? prisma.company.findMany({
          where: {
            active: true,
            atsType: { in: [...CRAWL_ATS_TYPES_LIST] },
          },
          orderBy: { updatedAt: "asc" },
          take: maxCrawl,
        })
      : Promise.resolve([]),
  ]);

  return [...nativeCompanies, ...crawlCompanies];
}

export async function searchAndSyncJobs(
  userId: string,
  options?: DiscoverySyncOptions
): Promise<DiscoverySyncResult> {
  const startedAt = Date.now();
  const dryRun = options?.dryRun ?? process.env.DRY_RUN === "true";
  const maxCompanies = options?.maxCompanies ?? 18;
  const maxCrawlCompanies = options?.maxCrawlCompanies ?? 4;
  const maxExternalCalls = options?.maxExternalCalls ?? 32;
  const deadlineMs = options?.deadlineMs ?? startedAt + 35_000;
  const includeOpenPlatforms = options?.includeOpenPlatforms ?? !options?.companyIds;

  const [companies, profile, userSkills, existingJobs] = await Promise.all([
    options?.companyIds
      ? prisma.company.findMany({
          where: {
            active: true,
            id: { in: options.companyIds },
          },
          orderBy: { updatedAt: "asc" },
        })
      : selectBalancedCompanies({ maxNative: maxCompanies, maxCrawl: maxCrawlCompanies }),
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: {
        experienceYears: true,
        minExperienceYears: true,
        maxExperienceYears: true,
        experienceSummary: true,
        preferredLocations: true,
        preferredRoles: true,
        remotePreference: true,
      },
    }),
    prisma.userSkill.findMany({
      where: { userId },
      select: { skill: { select: { name: true } } },
    }),
    dryRun
      ? Promise.resolve([])
      : prisma.job.findMany({
          where: { userId },
          select: {
            id: true,
            companyId: true,
            externalId: true,
            title: true,
            location: true,
            remote: true,
            salaryMin: true,
            salaryMax: true,
            applicationUrl: true,
          },
        }),
  ]);

  if (dryRun) {
    return {
      newJobsCount: 0,
      updatedJobsCount: 0,
      skippedUnchangedCount: 0,
      createdJobIds: [],
      companiesQueried: companies.length,
      companiesFailed: [],
      totalMatchingInDb: 0,
      stoppedEarly: false,
      budgetExhausted: false,
      durationMs: Date.now() - startedAt,
      dryRun: true,
    };
  }

  await hydrateSkillCache();

  const existingJobMap = new Map<string, ExistingJobSnapshot>();
  for (const j of existingJobs) {
    if (j.externalId) {
      existingJobMap.set(`${j.companyId}:${j.externalId}`, {
        id: j.id,
        title: j.title,
        location: j.location,
        remote: j.remote,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        applicationUrl: j.applicationUrl,
      });
    }
  }

  const fitCriteria: CandidateFitCriteria = {
    experienceYears: profile?.experienceYears,
    minExperienceYears: profile?.minExperienceYears,
    maxExperienceYears: profile?.maxExperienceYears,
    experienceSummary: profile?.experienceSummary as any,
    preferredLocations: profile?.preferredLocations || [],
    preferredRoles: profile?.preferredRoles || [],
    remotePreference: profile?.remotePreference || "NO_PREFERENCE",
    userSkills: userSkills.map((us) => us.skill.name),
  };

  let newJobsCount = 0;
  let updatedJobsCount = 0;
  let skippedUnchangedCount = 0;
  const createdJobIds: string[] = [];
  const companiesFailed: { companyId: string; companyName: string; reason: string }[] = [];
  const queriedCompanyIds: string[] = [];
  const queriedCompanyNames = new Set<string>();

  let externalCallsUsed = 0;
  let crawlCompaniesUsed = 0;
  let stoppedEarly = false;
  let budgetExhausted = false;

  // Bounded batch concurrency of 5 to keep CPU and Neon connections predictable
  const BATCH_SIZE = 5;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + JOB_RETENTION_DAYS * 24 * 60 * 60 * 1000);

  for (let i = 0; i < companies.length; i += BATCH_SIZE) {
    if (Date.now() >= deadlineMs) {
      stoppedEarly = true;
      break;
    }
    if (externalCallsUsed >= maxExternalCalls) {
      budgetExhausted = true;
      break;
    }

    const batch = companies.slice(i, i + BATCH_SIZE);
    const batchPromises = batch.map(async (company) => {
      if (!company.atsIdentifier) {
        return;
      }

      if (CRAWL_ATS_TYPES.has(company.atsType)) {
        if (!options?.companyIds && crawlCompaniesUsed >= maxCrawlCompanies) {
          return;
        }
        crawlCompaniesUsed++;
      }

      if (externalCallsUsed >= maxExternalCalls) {
        budgetExhausted = true;
        return;
      }
      externalCallsUsed++;
      queriedCompanyIds.push(company.id);
      queriedCompanyNames.add(company.name);

      let normalizedJobs: NormalizedJob[] = [];

      try {
        switch (company.atsType) {
          case "GREENHOUSE":
            normalizedJobs = await fetchGreenhouseJobs(company.atsIdentifier, company.name);
            break;
          case "LEVER":
            normalizedJobs = await fetchLeverJobs(company.atsIdentifier, company.name);
            break;
          case "ASHBY":
            normalizedJobs = await fetchAshbyJobs(company.atsIdentifier, company.name);
            break;
          case "SMARTRECRUITERS":
            normalizedJobs = await fetchSmartRecruitersJobs(company.atsIdentifier, company.name);
            break;
          case "WORKABLE":
            normalizedJobs = await fetchWorkableJobs(company.atsIdentifier, company.name);
            break;
          case "WORKDAY": {
            const roleKeyword =
              (fitCriteria.preferredRoles || []).find((r) => /software|engineer|developer/i.test(r)) ||
              "Software Engineer";
            const candidateWantsIndia = (fitCriteria.preferredLocations || []).some((l) =>
              /india|bengaluru|bangalore|hyderabad|pune|chennai|gurugram|delhi|mumbai/i.test(l)
            );
            const searchKeyword = candidateWantsIndia ? `${roleKeyword} India` : roleKeyword;
            normalizedJobs = await fetchWorkdayJobs(company.atsIdentifier, company.name, searchKeyword);
            break;
          }
          case "WELLFOUND":
          case "CUSTOM_FIRECRAWL":
          case "CUSTOM_PUPPETEER":
            normalizedJobs = await scrapeJobsWithFirecrawl(
              company.careerPageUrl || `https://${company.atsIdentifier}`,
              company.name
            );
            break;
          default:
            console.warn(`Unsupported ATS type ${company.atsType} for company ${company.name}`);
            break;
        }
      } catch (err: any) {
        console.warn(`Discovery failed for ${company.name}:`, err.message);
        companiesFailed.push({
          companyId: company.id,
          companyName: company.name,
          reason: err.message || "Failed to fetch from ATS API",
        });
        return;
      }

      if (options?.limitPerCompany && options.limitPerCompany > 0) {
        normalizedJobs = normalizedJobs.slice(0, options.limitPerCompany);
      }

      for (const rawJob of normalizedJobs) {
        if (Date.now() >= deadlineMs) {
          stoppedEarly = true;
          break;
        }
        // 3-Stage Deterministic Fit: Experience -> Location -> Position & Skills
        const fitEvaluation = evaluateJobMatch(rawJob, fitCriteria);
        if (!fitEvaluation.passed) {
          continue;
        }

        const res = await persistDiscoveredJob(
          userId,
          company.id,
          company.name,
          rawJob,
          expiresAt,
          now,
          existingJobMap
        );
        if (res.status === "created") {
          newJobsCount++;
          if (res.jobId) createdJobIds.push(res.jobId);
        } else if (res.status === "updated") {
          updatedJobsCount++;
        } else {
          skippedUnchangedCount++;
        }
      }
    });

    await Promise.allSettled(batchPromises);
  }

  // Rotate queried companies by bumping updatedAt in one batch query
  if (queriedCompanyIds.length > 0 && !options?.skipRotation) {
    await prisma.company
      .updateMany({
        where: { id: { in: queriedCompanyIds } },
        data: { updatedAt: now },
      })
      .catch(() => {});
  }

  // ── Open Platforms Discovery (guarded by time & budget) ──
  if (includeOpenPlatforms && Date.now() < deadlineMs && externalCallsUsed < maxExternalCalls) {
    try {
      externalCallsUsed += 2;
      const openJobs = await fetchOpenPlatformJobs({
        roles: fitCriteria.preferredRoles,
        locations: fitCriteria.preferredLocations,
        limitPerSource: 20,
        skipCompanies: queriedCompanyNames,
      });

      const companyIdByName = new Map<string, string>();
      for (const c of companies) {
        companyIdByName.set(c.name, c.id);
      }

      for (const rawJob of openJobs) {
        if (Date.now() >= deadlineMs) {
          stoppedEarly = true;
          break;
        }
        const fitEvaluation = evaluateJobMatch(rawJob, fitCriteria);
        if (!fitEvaluation.passed) {
          continue;
        }

        let companyId = companyIdByName.get(rawJob.companyName);
        if (!companyId) {
          let atsType: "GREENHOUSE" | "LEVER" | "ASHBY" | "WORKDAY" | "SMARTRECRUITERS" | "WORKABLE" | "CUSTOM_FIRECRAWL" = "CUSTOM_FIRECRAWL";
          if (rawJob.source === "WORKDAY") atsType = "WORKDAY";
          else if (rawJob.source === "GREENHOUSE") atsType = "GREENHOUSE";
          else if (rawJob.source === "LEVER") atsType = "LEVER";
          else if (rawJob.source === "ASHBY") atsType = "ASHBY";
          else if (rawJob.source === "SMARTRECRUITERS") atsType = "SMARTRECRUITERS";
          else if (rawJob.source === "WORKABLE") atsType = "WORKABLE";

          const company = await prisma.company.upsert({
            where: { name: rawJob.companyName },
            update: {},
            create: {
              name: rawJob.companyName,
              atsType,
              careerPageUrl: rawJob.applicationUrl,
              active: true,
            },
            select: { id: true },
          });
          companyId = company.id;
          companyIdByName.set(rawJob.companyName, companyId);
        }

        const res = await persistDiscoveredJob(
          userId,
          companyId,
          rawJob.companyName,
          rawJob,
          expiresAt,
          now,
          existingJobMap
        );
        if (res.status === "created") {
          newJobsCount++;
          if (res.jobId) createdJobIds.push(res.jobId);
        } else if (res.status === "updated") {
          updatedJobsCount++;
        } else {
          skippedUnchangedCount++;
        }
      }
    } catch (err: any) {
      console.warn("Open platform discovery error:", err.message);
    }
  }

  const totalMatchingInDb = await prisma.job.count({
    where: { userId },
  });

  return {
    newJobsCount,
    updatedJobsCount,
    skippedUnchangedCount,
    createdJobIds,
    companiesQueried: queriedCompanyIds.length,
    companiesFailed,
    totalMatchingInDb,
    stoppedEarly,
    budgetExhausted,
    durationMs: Date.now() - startedAt,
  };
}
