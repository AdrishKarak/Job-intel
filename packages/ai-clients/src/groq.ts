import { groqKeyPool } from "./keyPool";

export async function generateTextWithGroq(
  prompt: string,
  options?: {
    model?: string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    jsonMode?: boolean;
    overrideKeys?: string[];
  }
): Promise<string> {
  const usingOverride = options?.overrideKeys !== undefined;
  const allKeys = usingOverride
    ? options.overrideKeys!.map((k) => k.trim()).filter(Boolean)
    : groqKeyPool.getAllKeys();
  if (allKeys.length === 0) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  const timeoutMs = options?.timeoutMs ?? 10_000;
  let lastStatus = 0;
  const maxAttempts = Math.min(allKeys.length, 2);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const apiKey = usingOverride ? allKeys[attempt] : groqKeyPool.getNextKey();
    if (!apiKey) break;

    const body: Record<string, unknown> = {
      model: options?.model || "llama-3.1-8b-instant",
      messages: [{ role: "user", content: prompt }],
      temperature: options?.temperature ?? 0.2,
      max_tokens: options?.maxTokens ?? 250,
    };
    if (options?.jsonMode) {
      body.response_format = { type: "json_object" };
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status === 429) {
      console.warn("Groq API rate limited (429), rotating to next key...");
      if (!usingOverride) groqKeyPool.markExhausted(apiKey);
      lastStatus = 429;
      continue;
    }

    if (!response.ok) {
      throw new Error(`Groq API returned error status: ${response.status}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || "";
  }

  throw new Error(`Groq API failed across all keys (last status: ${lastStatus})`);
}
