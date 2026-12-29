import { GoogleGenerativeAI } from "@google/generative-ai";
import { geminiKeyPool } from "./keyPool";

export const EMBEDDING_DIMENSION = 1536;
const EMBEDDING_TIMEOUT_MS = 8_000;
const MAX_EMBEDDING_CACHE_SIZE = 250;

const genAIClientCache = new Map<string, GoogleGenerativeAI>();
const embeddingCache = new Map<string, number[]>();

function getGeminiClient(apiKey: string): GoogleGenerativeAI {
  let client = genAIClientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenerativeAI(apiKey);
    genAIClientCache.set(apiKey, client);
  }
  return client;
}

function setCachedEmbedding(key: string, vec: number[]) {
  if (embeddingCache.size >= MAX_EMBEDDING_CACHE_SIZE) {
    const oldest = embeddingCache.keys().next().value;
    if (oldest !== undefined) embeddingCache.delete(oldest);
  }
  embeddingCache.set(key, vec);
}

/**
 * Calculates cosine similarity between two vector arrays
 * Returns a normalized value between 0 (no similarity) and 1 (identical)
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0.5; // fallback neutral
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0.5;

  const similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  // Map from [-1, 1] to [0, 1]
  return Math.max(0, Math.min(1, (similarity + 1) / 2));
}

/**
 * Deterministic fallback embedding generator for offline testing
 */
export function generateDeterministicEmbedding(text: string): number[] {
  const embedding = new Array<number>(EMBEDDING_DIMENSION).fill(0);
  const normalized = text.toLowerCase().trim();

  for (let i = 0; i < normalized.length; i++) {
    const charCode = normalized.charCodeAt(i);
    const idx = (charCode * 31 + i * 17) % EMBEDDING_DIMENSION;
    embedding[idx] += 1;
  }

  // Normalize to unit vector
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
    norm += embedding[i] * embedding[i];
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
      embedding[i] = embedding[i] / norm;
    }
  }

  return embedding;
}

let hasWarnedEmbeddingFallback = false;

export interface GetEmbeddingOptions {
  overrideKeys?: string[];
  skipPlatformFallback?: boolean;
}

/**
 * Generates an embedding vector of length 1536 for semantic matching
 */
export async function getEmbedding(
  text: string,
  options?: GetEmbeddingOptions
): Promise<number[]> {
  const input = text.slice(0, 4000);
  const usingOverride = options?.overrideKeys !== undefined || options?.skipPlatformFallback === true;
  const cacheKey = usingOverride ? `byok:${input}` : input;

  // Never share platform embedding cache with BYOK skip/override callers unexpectedly
  if (!usingOverride) {
    const cached = embeddingCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const allKeys = usingOverride
    ? (options?.overrideKeys ?? []).map((k) => k.trim()).filter(Boolean)
    : geminiKeyPool.getAllKeys();

  if (allKeys.length === 0) {
    const vec = generateDeterministicEmbedding(input);
    if (!usingOverride) setCachedEmbedding(cacheKey, vec);
    return vec;
  }

  const maxAttempts = Math.min(allKeys.length, 2);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const apiKey = usingOverride ? allKeys[attempt] : geminiKeyPool.getNextKey();
    if (!apiKey) break;

    try {
      const genAI = getGeminiClient(apiKey);
      const model = genAI.getGenerativeModel(
        { model: "text-embedding-004" },
        { timeout: EMBEDDING_TIMEOUT_MS }
      );
      const result = await model.embedContent(input, { timeout: EMBEDDING_TIMEOUT_MS });
      const rawValues = result.embedding.values;

      if (!rawValues || rawValues.length === 0) {
        return generateDeterministicEmbedding(input);
      }

      // Ensure dimension equals 1536 (pad or truncate to match vector(1536) in schema.prisma)
      if (rawValues.length === EMBEDDING_DIMENSION) {
        setCachedEmbedding(cacheKey, rawValues);
        return rawValues;
      }

      const adjusted = new Array<number>(EMBEDDING_DIMENSION).fill(0);
      for (let i = 0; i < EMBEDDING_DIMENSION; i++) {
        adjusted[i] = rawValues[i % rawValues.length];
      }
      setCachedEmbedding(cacheKey, adjusted);
      return adjusted;
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded")) {
        if (!usingOverride) geminiKeyPool.markExhausted(apiKey);
        continue; // Failover to backup key
      }
      break;
    }
  }

  if (!hasWarnedEmbeddingFallback) {
    hasWarnedEmbeddingFallback = true;
    console.warn("Gemini embedding endpoint unavailable; using deterministic unit-vector fallback.");
  }
  const fallback = generateDeterministicEmbedding(input);
  if (!usingOverride) setCachedEmbedding(cacheKey, fallback);
  return fallback;
}
