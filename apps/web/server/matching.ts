import { prisma } from "@repo/db";
import {
  getEmbedding,
  cosineSimilarity,
  generateTextWithGemini,
  generateTextWithGroq,
  generateTextWithUserKeys,
  geminiKeyPool,
  groqKeyPool,
} from "@repo/ai-clients";
import type { ScoredJobOutput } from "@repo/shared-types";
import { computeSkillGapsForUser } from "./skillGaps";
import { getUserLlmKeys, type UserLlmKeyContext } from "./userApiKeys";

export interface JobMatchingProfileInput {
  skills: string[];
  preferredRoles: string[];
  preferredLocations: string[];
  minSalary?: number | null;
  remotePreference: string;
  professionalSummary?: string | null;
}

export interface RawJobForScoring {
  id: string;
  title: string;
  description: string;
  location?: string | null;
  remote: boolean;
  salaryMin?: number | null;
  salaryMax?: number | null;
  skills: string[];
}

/**
 * Calculates skill overlap, matched skills and missing skills
 */
export function calculateSkillFit(
  candidateSkills: string[],
  jobSkills: string[]
): {
  matchedSkills: string[];
  missingSkills: string[];
  score: number;
} {
  const candidateLower = new Set(candidateSkills.map((s) => s.toLowerCase().trim()));

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of jobSkills) {
    const sLower = skill.toLowerCase().trim();
    if (candidateLower.has(sLower)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  // If job has no tagged skills, give a neutral 70% score
  if (jobSkills.length === 0) {
    return {
      matchedSkills: [],
      missingSkills: [],
      score: 70,
    };
  }

  const score = Math.round((matchedSkills.length / jobSkills.length) * 100);
  return {
    matchedSkills,
    missingSkills,
    score: Math.max(0, Math.min(100, score)),
  };
}

const GENERIC_TITLE_WORDS = new Set([
  "engineer",
  "developer",
  "architect",
  "specialist",
  "lead",
  "senior",
  "junior",
  "staff",
  "principal",
  "manager",
  "intern",
]);

/**
 * Calculates role / title fit based on preferredRoles
 */
export function calculateRoleFit(
  preferredRoles: string[],
  jobTitle: string
): number {
  if (!preferredRoles || preferredRoles.length === 0) {
    return 75; // Neutral if user specified no preference
  }

  const titleLower = jobTitle.toLowerCase();
  for (const role of preferredRoles) {
    const roleLower = role.toLowerCase().trim();
    if (!roleLower) continue;

    if (titleLower.includes(roleLower) || roleLower.includes(titleLower)) {
      return 100;
    }

    // Significant token overlap check
    const roleTokens = roleLower.split(/\s+/).filter(Boolean);
    const significantTokens = roleTokens.filter((t) => !GENERIC_TITLE_WORDS.has(t));

    if (significantTokens.length > 0) {
      const matchedSignificant = significantTokens.filter((t) => titleLower.includes(t));
      if (matchedSignificant.length / significantTokens.length >= 0.5) {
        return 65;
      }
    } else {
      const matchedTokens = roleTokens.filter((t) => titleLower.includes(t));
      if (matchedTokens.length / roleTokens.length >= 0.5) {
        return 65;
      }
    }
  }

  return 35;
}

/**
 * Calculates location and remote compatibility
 */
export function calculateLocationFit(
  remotePreference: string,
  preferredLocations: string[],
  jobLocation?: string | null,
  isRemote = false
): number {
  const locLower = (jobLocation || "").toLowerCase();

  switch (remotePreference) {
    case "REMOTE":
      if (isRemote || locLower.includes("remote")) return 100;
      if (preferredLocations.some((pl) => locLower.includes(pl.toLowerCase()))) return 75;
      return 30;

    case "HYBRID":
      if (isRemote || locLower.includes("remote")) return 90;
      if (preferredLocations.some((pl) => locLower.includes(pl.toLowerCase()))) return 100;
      return 50;

    case "ONSITE":
      if (preferredLocations.some((pl) => locLower.includes(pl.toLowerCase()))) return 100;
      if (isRemote) return 80;
      return 40;

    case "NO_PREFERENCE":
    default:
      return 100;
  }
}

/**
 * Calculates salary fit against candidate minSalary
 */
export function calculateSalaryFit(
  candidateMinSalary?: number | null,
  jobSalaryMin?: number | null,
  jobSalaryMax?: number | null
): number {
  if (!candidateMinSalary) {
    return 100; // No minimum requirement
  }

  // If job has unlisted compensation (common in tech), don't penalize harshly
  if (!jobSalaryMin && !jobSalaryMax) {
    return 80;
  }

  const effectiveMax = jobSalaryMax || jobSalaryMin || 0;
  if (effectiveMax >= candidateMinSalary) {
    return 100;
  }

  // Below expectations, scale proportionally
  const ratio = (effectiveMax / candidateMinSalary) * 100;
  return Math.max(20, Math.min(100, Math.round(ratio)));
}

/**
 * Generates faithful, grounded AI explanation (AC 12.1, Guardrails §2)
 */
export function generateGroundedExplanation(
  matchScore: number,
  matchedSkills: string[],
  missingSkills: string[]
): string {
  if (matchScore >= 80) {
    const matchedText =
      matchedSkills.length > 0
        ? `Strong alignment across ${matchedSkills.slice(0, 3).join(", ")}.`
        : "Strong overall profile alignment.";
    const missingText =
      missingSkills.length > 0
        ? ` Recommended focus on ${missingSkills[0]} to maximize fit.`
        : "";
    return `Excellent match (${matchScore}%). ${matchedText}${missingText}`;
  }

  if (matchScore >= 70) {
    const matchedText =
      matchedSkills.length > 0
        ? `Matches key capabilities in ${matchedSkills.slice(0, 3).join(", ")}.`
        : "Good foundation of matching skills.";
    const missingText =
      missingSkills.length > 0
        ? ` Consider adding ${missingSkills.slice(0, 2).join(" and ")} to your profile.`
        : "";
    return `Solid match (${matchScore}%). ${matchedText}${missingText}`;
  }

  const missingText =
    missingSkills.length > 0
      ? `Gap identified in ${missingSkills.slice(0, 2).join(" and ")}.`
      : "Low alignment with stated preferences.";
  return `Moderate fit (${matchScore}%). ${missingText}`;
}

const explanationCache = new Map<string, string>();
const MAX_EXPLANATION_CACHE = 300;

function getExplanationCacheKey(
  matchScore: number,
  matchedSkills: string[],
  missingSkills: string[],
  jobTitle?: string
): string {
  return `${matchScore}|${jobTitle || ""}|${matchedSkills.slice(0, 6).join(",")}|${missingSkills.slice(0, 4).join(",")}`;
}

/**
 * Generates an LLM-powered match explanation with strict guardrails (AGENT_PROMPTS.md §2, GUARDRAILS.md §1 & §2)
 */
export async function generateAIExplanation(
  matchScore: number,
  matchedSkills: string[],
  missingSkills: string[],
  jobTitle?: string,
  companyName?: string,
  userKeyContext?: UserLlmKeyContext
): Promise<string> {
  // Cost/CPU guard: low-scoring matches use instant grounded template without LLM roundtrip
  if (matchScore < 55) {
    return generateGroundedExplanation(matchScore, matchedSkills, missingSkills);
  }

  const cacheKey = getExplanationCacheKey(matchScore, matchedSkills, missingSkills, jobTitle);
  const cached = explanationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const hasUserKeys = userKeyContext?.hasUserKeys === true;

  // Guardrail §1: injection defense with explicit fencing and instruction reinforcement
  const prompt = `Given the computed match data, write 2 concise sentences for the candidate using ONLY the facts below.

Position: ${jobTitle || "Job opening"} at ${companyName || "Company"}
Score: ${matchScore}%
Matched: ${matchedSkills.length > 0 ? matchedSkills.slice(0, 6).join(", ") : "None tagged"}
Missing: ${missingSkills.length > 0 ? missingSkills.slice(0, 4).join(", ") : "None"}

Mention the single most impactful missing skill if any. Do not invent skills.`;

  try {
    let result = "";

    if (hasUserKeys) {
      // STRICT BYOK ISOLATION: if the user configured their own keys, NEVER fall back to platform keys
      if (!userKeyContext || userKeyContext.keys.length === 0) {
        return generateGroundedExplanation(matchScore, matchedSkills, missingSkills);
      }
      const userRes = await generateTextWithUserKeys(userKeyContext.keys, prompt, {
        temperature: 0.2,
        maxOutputTokens: 160,
        timeoutMs: 10_000,
      });
      result = userRes.text;
    } else {
      const hasGemini = geminiKeyPool.size > 0;
      const hasGroq = groqKeyPool.size > 0;

      if (!hasGemini && !hasGroq) {
        return generateGroundedExplanation(matchScore, matchedSkills, missingSkills);
      }

      if (hasGemini) {
        result = await generateTextWithGemini(prompt, {
          temperature: 0.2,
          maxOutputTokens: 160,
          timeoutMs: 10_000,
        });
      } else if (hasGroq) {
        result = await generateTextWithGroq(prompt, {
          temperature: 0.2,
          maxTokens: 160,
          timeoutMs: 10_000,
        });
      }
    }

    const trimmed = result.trim();
    if (!trimmed) {
      return generateGroundedExplanation(matchScore, matchedSkills, missingSkills);
    }

    if (explanationCache.size >= MAX_EXPLANATION_CACHE) {
      const oldest = explanationCache.keys().next().value;
      if (oldest !== undefined) explanationCache.delete(oldest);
    }
    explanationCache.set(cacheKey, trimmed);
    return trimmed;
  } catch {
    // Graceful fallback to rule-based grounded explanation (Guardrails §2)
    return generateGroundedExplanation(matchScore, matchedSkills, missingSkills);
  }
}

export interface ScoreJobsOptions {
  force?: boolean;
  maxJobs?: number;
  maxLlmCalls?: number;
  maxEmbeddingCalls?: number;
  deadlineMs?: number;
  skipAiExplanation?: boolean;
  dryRun?: boolean;
}

/**
 * Scores a batch of jobs for a user using rule-based fit + pgvector embeddings (ADR-003, ADR-010).
 * Only processes unscored jobs by default when jobIds is omitted, with budget & time guards.
 */
export async function scoreJobsForUser(
  userId: string,
  jobIds?: string[],
  options?: ScoreJobsOptions
): Promise<{
  scored: ScoredJobOutput[];
  failed: { jobId: string; reason: string }[];
  stoppedEarly?: boolean;
}> {
  const dryRun = options?.dryRun ?? process.env.DRY_RUN === "true";
  if (dryRun) {
    return { scored: [], failed: [], stoppedEarly: false };
  }

  const maxJobs = options?.maxJobs ?? (jobIds && jobIds.length > 0 ? jobIds.length : 25);
  const maxLlmCalls = options?.maxLlmCalls ?? 8;
  const maxEmbeddingCalls = options?.maxEmbeddingCalls ?? 20;
  const deadlineMs = options?.deadlineMs ?? Date.now() + 35_000;

  const where: any = { userId };
  if (jobIds && jobIds.length > 0) {
    where.id = { in: jobIds };
  } else if (!options?.force) {
    // Critical fix: never re-score already scored jobs on scheduled sync runs
    where.matchScore = null;
  }

  // 1. Load candidate profile, skills, target jobs, and user BYOK keys in parallel
  const [profile, userSkills, jobs, userKeyContext] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: {
        preferredRoles: true,
        preferredLocations: true,
        minSalary: true,
        remotePreference: true,
        professionalSummary: true,
      },
    }),
    prisma.userSkill.findMany({
      where: { userId },
      select: { skill: { select: { name: true } } },
    }),
    prisma.job.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        location: true,
        remote: true,
        salaryMin: true,
        salaryMax: true,
        jobSkills: {
          select: { skill: { select: { name: true } } },
        },
      },
      orderBy: { discoveredAt: "desc" },
      take: maxJobs,
    }),
    getUserLlmKeys(userId),
  ]);

  if (jobs.length === 0) {
    return { scored: [], failed: [], stoppedEarly: false };
  }

  // If the user configured BYOK keys, never touch platform Gemini embedding keys
  const embeddingOptions = userKeyContext.hasUserKeys
    ? { overrideKeys: userKeyContext.geminiKeys, skipPlatformFallback: true }
    : undefined;

  const candidateSkills = userSkills.map((us) => us.skill.name);
  const candidateProfileInput: JobMatchingProfileInput = {
    skills: candidateSkills,
    preferredRoles: profile?.preferredRoles ?? [],
    preferredLocations: profile?.preferredLocations ?? [],
    minSalary: profile?.minSalary,
    remotePreference: profile?.remotePreference ?? "NO_PREFERENCE",
    professionalSummary: profile?.professionalSummary,
  };

  // Generate candidate profile embedding once (cached by text in @repo/ai-clients)
  const profileText = [
    candidateProfileInput.preferredRoles.join(" "),
    candidateSkills.join(" "),
    candidateProfileInput.professionalSummary || "",
  ]
    .filter(Boolean)
    .join(" ");

  const candidateEmbedding = await getEmbedding(
    profileText || "Software Engineer",
    embeddingOptions
  );

  const scored: ScoredJobOutput[] = [];
  const failed: { jobId: string; reason: string }[] = [];
  let llmCallsUsed = 0;
  let embeddingCallsUsed = 0;
  let stoppedEarly = false;

  // Bounded concurrency of 4 jobs at a time
  const BATCH_SIZE = 4;
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
    if (Date.now() >= deadlineMs) {
      stoppedEarly = true;
      break;
    }

    const batch = jobs.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (job) => {
        try {
          const jobSkillsList = job.jobSkills.map((js) => js.skill.name);

          // A. Rule-based scoring signals
          const { matchedSkills, missingSkills, score: skillFitScore } = calculateSkillFit(
            candidateSkills,
            jobSkillsList
          );
          const roleFitScore = calculateRoleFit(
            candidateProfileInput.preferredRoles,
            job.title
          );
          const locationFitScore = calculateLocationFit(
            candidateProfileInput.remotePreference,
            candidateProfileInput.preferredLocations,
            job.location,
            job.remote
          );
          const salaryFitScore = calculateSalaryFit(
            candidateProfileInput.minSalary,
            job.salaryMin,
            job.salaryMax
          );

          const ruleScore =
            skillFitScore * 0.5 +
            roleFitScore * 0.2 +
            locationFitScore * 0.15 +
            salaryFitScore * 0.15;

          // B. Semantic similarity refining signal (budget-guarded)
          let semanticScore = ruleScore;
          if (embeddingCallsUsed < maxEmbeddingCalls && Date.now() < deadlineMs) {
            embeddingCallsUsed++;
            try {
              const jobText = `${job.title} ${job.description.slice(0, 1500)}`;
              const jobEmbedding = await getEmbedding(jobText, embeddingOptions);
              const sim = cosineSimilarity(candidateEmbedding, jobEmbedding);
              semanticScore = Math.round(sim * 100);
            } catch (embErr) {
              console.warn(`Semantic similarity calculation failed for job ${job.id}:`, embErr);
            }
          }

          // C. Composite final score (0–100)
          const finalScore = Math.max(
            0,
            Math.min(100, Math.round(ruleScore * 0.7 + semanticScore * 0.3))
          );

          let aiExplanation: string;
          if (
            options?.skipAiExplanation ||
            finalScore < 55 ||
            llmCallsUsed >= maxLlmCalls ||
            Date.now() >= deadlineMs
          ) {
            aiExplanation = generateGroundedExplanation(finalScore, matchedSkills, missingSkills);
          } else {
            llmCallsUsed++;
            aiExplanation = await generateAIExplanation(
              finalScore,
              matchedSkills,
              missingSkills,
              job.title,
              undefined,
              userKeyContext
            );
          }

          // D. Persist to DB
          await prisma.job.update({
            where: { id: job.id },
            data: {
              matchScore: finalScore,
              matchedSkills,
              missingSkills,
              aiExplanation,
            },
          });

          scored.push({
            jobId: job.id,
            matchScore: finalScore,
            matchedSkills,
            missingSkills,
            aiExplanation,
          });
        } catch (err: any) {
          console.error(`Failed to score job ${job.id}:`, err);
          failed.push({
            jobId: job.id,
            reason: err.message || "Scoring calculation failed",
          });
        }
      })
    );
  }

  // E. Only re-compute SkillGapRecommendation records if jobs were actually scored
  if (scored.length > 0) {
    try {
      await computeSkillGapsForUser(userId);
    } catch (gapErr) {
      console.warn(`Failed to update skill gap recommendations for user ${userId}:`, gapErr);
    }
  }

  return { scored, failed, stoppedEarly };
}
