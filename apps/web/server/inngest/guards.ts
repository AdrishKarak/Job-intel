import { sendEmail } from "../email";
import { logger } from "../logger";

export interface BudgetLimits {
  maxExternalCalls: number;
  maxLlmCalls: number;
  maxRunTimeMs: number;
}

export const DEFAULT_SYNC_BUDGET: BudgetLimits = {
  maxExternalCalls: Number(process.env.SYNC_MAX_EXTERNAL_CALLS) || 32,
  maxLlmCalls: Number(process.env.SYNC_MAX_LLM_CALLS) || 8,
  // Leave ~18s buffer inside maxDuration=60s so progress persists cleanly before Vercel kills the invocation
  maxRunTimeMs: Number(process.env.SYNC_MAX_RUNTIME_MS) || 42_000,
};

export function isDryRun(): boolean {
  return process.env.DRY_RUN === "true";
}

/**
 * Prevent Preview deployments from running background cron workloads unless explicitly opted in.
 */
export function isPreviewDeploymentBlocked(): boolean {
  return process.env.VERCEL_ENV === "preview" && process.env.ALLOW_PREVIEW_INNGEST !== "true";
}

export function createRunTimeGuard(maxRunTimeMs: number = DEFAULT_SYNC_BUDGET.maxRunTimeMs) {
  const startedAt = Date.now();
  const deadlineMs = startedAt + maxRunTimeMs;

  return {
    startedAt,
    deadlineMs,
    elapsedMs: () => Date.now() - startedAt,
    remainingMs: () => Math.max(0, deadlineMs - Date.now()),
    isExpired: () => Date.now() >= deadlineMs,
  };
}

// ── Circuit Breaker for periodic-job-sync ────────────────────────────────────
interface CircuitState {
  consecutiveFailures: number;
  openedUntil: number | null;
  alertSentForWindow: boolean;
  lastError: string | null;
}

const circuitState: CircuitState = {
  consecutiveFailures: 0,
  openedUntil: null,
  alertSentForWindow: false,
  lastError: null,
};

export function getCircuitBreakerConfig() {
  return {
    threshold: Math.max(1, Number(process.env.SYNC_CIRCUIT_BREAKER_THRESHOLD) || 3),
    cooldownMs: Math.max(60_000, Number(process.env.SYNC_CIRCUIT_BREAKER_COOLDOWN_MS) || 24 * 60 * 60 * 1000),
  };
}

export function isCircuitOpen(now: number = Date.now()): { open: boolean; retryAt?: string; consecutiveFailures: number } {
  if (circuitState.openedUntil !== null) {
    if (now < circuitState.openedUntil) {
      return {
        open: true,
        retryAt: new Date(circuitState.openedUntil).toISOString(),
        consecutiveFailures: circuitState.consecutiveFailures,
      };
    }
    // Cooldown expired: allow half-open probe
    circuitState.openedUntil = null;
    circuitState.alertSentForWindow = false;
  }
  return { open: false, consecutiveFailures: circuitState.consecutiveFailures };
}

export function recordSyncSuccess(): void {
  circuitState.consecutiveFailures = 0;
  circuitState.openedUntil = null;
  circuitState.alertSentForWindow = false;
  circuitState.lastError = null;
}

export async function recordSyncFailure(
  errorMessage: string,
  options?: { sendAlert?: boolean; now?: number }
): Promise<{ tripped: boolean; consecutiveFailures: number; openedUntil: string | null }> {
  const now = options?.now ?? Date.now();
  const { threshold, cooldownMs } = getCircuitBreakerConfig();

  circuitState.consecutiveFailures += 1;
  circuitState.lastError = errorMessage;

  let tripped = false;
  if (circuitState.consecutiveFailures >= threshold) {
    circuitState.openedUntil = now + cooldownMs;
    tripped = true;

    if (options?.sendAlert !== false && !circuitState.alertSentForWindow) {
      circuitState.alertSentForWindow = true;
      try {
        const operatorEmail = process.env.ALERT_EMAIL || process.env.SMTP_FROM;
        if (operatorEmail) {
          await sendEmail({
            to: operatorEmail,
            subject: `[JobIntel Alert] periodic-job-sync auto-paused after ${circuitState.consecutiveFailures} failures`,
            text: [
              `periodic-job-sync failed ${circuitState.consecutiveFailures} consecutive times and has been auto-paused until ${new Date(circuitState.openedUntil).toISOString()}.`,
              `Last error: ${errorMessage}`,
              `To pause permanently, set JOB_SYNC_ENABLED=false in Vercel.`,
            ].join("\n\n"),
            html: `<p><strong>periodic-job-sync</strong> failed <strong>${circuitState.consecutiveFailures}</strong> consecutive times and is paused until <code>${new Date(circuitState.openedUntil).toISOString()}</code>.</p><p>Last error: <code>${errorMessage}</code></p>`,
          });
        }
      } catch (alertErr) {
        logger.warn("inngest.circuitBreaker.alert", "Failed to send circuit breaker alert email", {
          metadata: { error: alertErr instanceof Error ? alertErr.message : String(alertErr) },
        });
      }
    }
  }

  return {
    tripped,
    consecutiveFailures: circuitState.consecutiveFailures,
    openedUntil: circuitState.openedUntil ? new Date(circuitState.openedUntil).toISOString() : null,
  };
}

export function resetCircuitBreaker(): void {
  circuitState.consecutiveFailures = 0;
  circuitState.openedUntil = null;
  circuitState.alertSentForWindow = false;
  circuitState.lastError = null;
}
