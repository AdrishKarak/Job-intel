import { GoogleGenerativeAI } from "@google/generative-ai";
import { geminiKeyPool } from "./keyPool";

const genAIClientCache = new Map<string, GoogleGenerativeAI>();

function getGeminiClient(apiKey: string): GoogleGenerativeAI {
  let client = genAIClientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenerativeAI(apiKey);
    genAIClientCache.set(apiKey, client);
  }
  return client;
}

export async function generateTextWithGemini(
  prompt: string,
  options?: {
    model?: string;
    temperature?: number;
    jsonMode?: boolean;
    maxOutputTokens?: number;
    timeoutMs?: number;
    overrideKeys?: string[];
  }
): Promise<string> {
  const usingOverride = options?.overrideKeys !== undefined;
  const allKeys = usingOverride
    ? options.overrideKeys!.map((k) => k.trim()).filter(Boolean)
    : geminiKeyPool.getAllKeys();
  if (allKeys.length === 0) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const modelCandidates = options?.model
    ? [options.model]
    : ["gemini-2.0-flash-lite", "gemini-1.5-flash"];
  const timeoutMs = options?.timeoutMs ?? 12_000;

  let lastError: any = null;

  // Try each healthy key in the pool (bounded to at most 2 keys per call to avoid timeout cascades)
  const maxAttempts = Math.min(allKeys.length, 2);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const apiKey = usingOverride ? allKeys[attempt] : geminiKeyPool.getNextKey();
    if (!apiKey) break;

    const genAI = getGeminiClient(apiKey);

    for (const modelName of modelCandidates) {
      try {
        const model = genAI.getGenerativeModel(
          {
            model: modelName,
            generationConfig: {
              temperature: options?.temperature ?? 0.2,
              maxOutputTokens: options?.maxOutputTokens,
              responseMimeType: options?.jsonMode ? "application/json" : undefined,
            },
          },
          { timeout: timeoutMs }
        );

        const response = await model.generateContent(prompt, { timeout: timeoutMs });
        return response.response.text();
      } catch (err: any) {
        lastError = err;
        const msg = err.message || "";

        // Check if quota/rate limit exhausted
        const isQuotaExhausted =
          msg.includes("429") ||
          msg.includes("RESOURCE_EXHAUSTED") ||
          msg.includes("Quota exceeded") ||
          err.status === 429;

        if (isQuotaExhausted) {
          console.warn(`Gemini API key exhausted, rotating to backup key...`);
          if (!usingOverride) geminiKeyPool.markExhausted(apiKey);
          break; // Break inner model loop, try next key in pool
        }

        // If model not found or deprecated, try next model candidate
        if (msg.includes("404") || msg.includes("not found") || msg.includes("no longer available")) {
          continue;
        }

        // For timeouts or other fatal errors, abort quickly instead of hanging
        break;
      }
    }
  }

  throw lastError || new Error("All configured Gemini API keys failed or were exhausted.");
}
