/**
 * Shared HTTP fetch helper with hard AbortSignal timeout and fast-fail on 4xx responses.
 */
export async function fetchJsonWithTimeout<T>(
  url: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    maxAttempts?: number;
    label?: string;
  } = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxAttempts = options.maxAttempts ?? 2;
  let response: Response | null = null;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(url, {
        method: options.method ?? "GET",
        headers: options.headers,
        body: options.body,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      // Never retry client errors (400, 401, 403, 404, 429) — fail fast
      if (response.status >= 400 && response.status < 500) {
        throw new Error(`${options.label || "API"} returned HTTP ${response.status}`);
      }
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts) break;
      await new Promise((res) => setTimeout(res, 1000));
    }
  }

  if (response && !response.ok) {
    throw new Error(`${options.label || "API"} failed with status ${response.status}`);
  }
  throw lastError instanceof Error ? lastError : new Error(`${options.label || "API"} request failed`);
}
