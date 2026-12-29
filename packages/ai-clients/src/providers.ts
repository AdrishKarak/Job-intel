import { generateTextWithGemini } from "./gemini";
import { generateTextWithGroq } from "./groq";

export type LlmProviderId =
  | "GEMINI"
  | "GROQ"
  | "OPENAI"
  | "ANTHROPIC"
  | "OPENROUTER";

export interface UserLlmKeyEntry {
  provider: LlmProviderId;
  apiKey: string;
  model?: string | null;
}

export interface ProviderGenerateOptions {
  model?: string | null;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export const DEFAULT_PROVIDER_MODELS: Record<LlmProviderId, string> = {
  GEMINI: "gemini-2.0-flash-lite",
  GROQ: "llama-3.1-8b-instant",
  OPENAI: "gpt-4o-mini",
  ANTHROPIC: "claude-3-5-haiku-latest",
  OPENROUTER: "openai/gpt-4o-mini",
};

export const PROVIDER_LABELS: Record<LlmProviderId, string> = {
  GEMINI: "Google Gemini",
  GROQ: "Groq",
  OPENAI: "OpenAI",
  ANTHROPIC: "Claude (Anthropic)",
  OPENROUTER: "OpenRouter",
};

/**
 * Extracts a JSON object/array string if a model wraps JSON in markdown code fences.
 */
export function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function callOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  options: ProviderGenerateOptions,
  extraHeaders?: Record<string, string>,
  providerLabel = "OpenAI-compatible"
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "user", content: prompt }],
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxOutputTokens ?? 250,
  };
  if (options.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const snippet = errText.slice(0, 180).replace(/\s+/g, " ").trim();
    throw new Error(
      `${providerLabel} API error (${response.status})${snippet ? `: ${snippet}` : ""}`
    );
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callAnthropic(
  apiKey: string,
  model: string,
  prompt: string,
  options: ProviderGenerateOptions
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const finalPrompt = options.jsonMode
    ? `${prompt}\n\nIMPORTANT: Respond with valid JSON only, no markdown fences or extra text.`
    : prompt;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: options.maxOutputTokens ?? 250,
      temperature: options.temperature ?? 0.2,
      messages: [{ role: "user", content: finalPrompt }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const snippet = errText.slice(0, 180).replace(/\s+/g, " ").trim();
    throw new Error(
      `Anthropic API error (${response.status})${snippet ? `: ${snippet}` : ""}`
    );
  }

  const data = (await response.json()) as {
    content?: { type?: string; text?: string }[];
  };
  const textBlock = data.content?.find((c) => c.type === "text");
  return textBlock?.text ?? "";
}

/**
 * Generates text using an explicit single provider + API key.
 * Never reads or falls back to server environment keys.
 */
export async function generateTextWithProvider(
  provider: LlmProviderId,
  apiKey: string,
  prompt: string,
  options?: ProviderGenerateOptions
): Promise<string> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(`${PROVIDER_LABELS[provider]} API key is empty`);
  }

  const model = options?.model?.trim() || DEFAULT_PROVIDER_MODELS[provider];

  switch (provider) {
    case "GEMINI":
      return generateTextWithGemini(prompt, {
        model: options?.model?.trim() || undefined,
        temperature: options?.temperature,
        jsonMode: options?.jsonMode,
        maxOutputTokens: options?.maxOutputTokens,
        timeoutMs: options?.timeoutMs,
        overrideKeys: [trimmedKey],
      });

    case "GROQ":
      return generateTextWithGroq(prompt, {
        model,
        temperature: options?.temperature,
        maxTokens: options?.maxOutputTokens,
        jsonMode: options?.jsonMode,
        timeoutMs: options?.timeoutMs,
        overrideKeys: [trimmedKey],
      });

    case "OPENAI":
      return callOpenAICompatible(
        "https://api.openai.com/v1/chat/completions",
        trimmedKey,
        model,
        prompt,
        options ?? {},
        undefined,
        "OpenAI"
      );

    case "ANTHROPIC":
      return callAnthropic(trimmedKey, model, prompt, options ?? {});

    case "OPENROUTER":
      return callOpenAICompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        trimmedKey,
        model,
        prompt,
        options ?? {},
        {
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://job-intel-six.vercel.app",
          "X-Title": "JobIntel",
        },
        "OpenRouter"
      );

    default:
      throw new Error(`Unsupported LLM provider: ${String(provider)}`);
  }
}

/**
 * Tries the user's keys in strict order (Primary -> Backup).
 * NEVER falls back to server environment keys.
 */
export async function generateTextWithUserKeys(
  keys: UserLlmKeyEntry[],
  prompt: string,
  options?: ProviderGenerateOptions
): Promise<{ text: string; provider: LlmProviderId; model: string }> {
  const usable = keys.filter((k) => k.apiKey && k.apiKey.trim().length > 0);
  if (usable.length === 0) {
    throw new Error("No usable user API keys available");
  }

  const errors: string[] = [];
  for (const entry of usable) {
    const model = entry.model?.trim() || DEFAULT_PROVIDER_MODELS[entry.provider];
    try {
      const text = await generateTextWithProvider(entry.provider, entry.apiKey, prompt, {
        ...options,
        model: entry.model,
      });
      return { text, provider: entry.provider, model };
    } catch (err: any) {
      const msg = err?.message || String(err);
      errors.push(`${entry.provider}: ${msg}`);
    }
  }

  throw new Error(`All user API keys failed (${errors.join(" | ")})`);
}
