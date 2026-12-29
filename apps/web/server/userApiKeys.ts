import { prisma } from "@repo/db";
import {
  DEFAULT_PROVIDER_MODELS,
  generateTextWithProvider,
  type LlmProviderId,
  type UserLlmKeyEntry,
} from "@repo/ai-clients";
import {
  decryptSecret,
  encryptSecret,
  isByokEncryptionConfigured,
  maskApiKey,
} from "./crypto";

export interface UserLlmKeyContext {
  /**
   * True whenever the user has configured at least one key slot in DB.
   * When true, platform env keys MUST NEVER be used — even if decryption or the API call fails.
   */
  hasUserKeys: boolean;
  keys: UserLlmKeyEntry[];
  geminiKeys: string[];
  decryptFailed: boolean;
}

export interface SlotSummary {
  provider: LlmProviderId;
  keyHint: string;
  model: string | null;
}

export interface UserApiKeySummary {
  encryptionConfigured: boolean;
  hasUserKeys: boolean;
  primary: SlotSummary | null;
  backup: SlotSummary | null;
  updatedAt: string | null;
}

/**
 * Resolves and decrypts the user's BYOK LLM keys on the server.
 * Never returns or logs plaintext keys outside server memory.
 */
export async function getUserLlmKeys(userId: string): Promise<UserLlmKeyContext> {
  const row = await prisma.userApiKey.findUnique({
    where: { userId },
    select: {
      primaryProvider: true,
      primaryApiKeyEnc: true,
      primaryModel: true,
      backupProvider: true,
      backupApiKeyEnc: true,
      backupModel: true,
    },
  });

  if (!row) {
    return { hasUserKeys: false, keys: [], geminiKeys: [], decryptFailed: false };
  }

  const hasPrimaryStored = Boolean(row.primaryProvider && row.primaryApiKeyEnc);
  const hasBackupStored = Boolean(row.backupProvider && row.backupApiKeyEnc);
  if (!hasPrimaryStored && !hasBackupStored) {
    return { hasUserKeys: false, keys: [], geminiKeys: [], decryptFailed: false };
  }

  const keys: UserLlmKeyEntry[] = [];
  const geminiKeys: string[] = [];
  let decryptFailed = false;

  if (row.primaryProvider && row.primaryApiKeyEnc) {
    try {
      const apiKey = decryptSecret(row.primaryApiKeyEnc);
      keys.push({
        provider: row.primaryProvider as LlmProviderId,
        apiKey,
        model: row.primaryModel,
      });
      if (row.primaryProvider === "GEMINI") {
        geminiKeys.push(apiKey);
      }
    } catch {
      decryptFailed = true;
      console.warn(`[BYOK] Failed to decrypt primary API key for user ${userId}`);
    }
  }

  if (row.backupProvider && row.backupApiKeyEnc) {
    try {
      const apiKey = decryptSecret(row.backupApiKeyEnc);
      keys.push({
        provider: row.backupProvider as LlmProviderId,
        apiKey,
        model: row.backupModel,
      });
      if (row.backupProvider === "GEMINI") {
        geminiKeys.push(apiKey);
      }
    } catch {
      decryptFailed = true;
      console.warn(`[BYOK] Failed to decrypt backup API key for user ${userId}`);
    }
  }

  return {
    hasUserKeys: true,
    keys,
    geminiKeys,
    decryptFailed,
  };
}

/**
 * Returns safe, non-sensitive metadata for displaying in the Profile UI.
 */
export async function getUserApiKeySummary(userId: string): Promise<UserApiKeySummary> {
  const row = await prisma.userApiKey.findUnique({
    where: { userId },
    select: {
      primaryProvider: true,
      primaryApiKeyEnc: true,
      primaryKeyHint: true,
      primaryModel: true,
      backupProvider: true,
      backupApiKeyEnc: true,
      backupKeyHint: true,
      backupModel: true,
      updatedAt: true,
    },
  });

  const primary =
    row?.primaryProvider && row?.primaryApiKeyEnc && row?.primaryKeyHint
      ? {
          provider: row.primaryProvider as LlmProviderId,
          keyHint: row.primaryKeyHint,
          model: row.primaryModel,
        }
      : null;

  const backup =
    row?.backupProvider && row?.backupApiKeyEnc && row?.backupKeyHint
      ? {
          provider: row.backupProvider as LlmProviderId,
          keyHint: row.backupKeyHint,
          model: row.backupModel,
        }
      : null;

  return {
    encryptionConfigured: isByokEncryptionConfigured(),
    hasUserKeys: Boolean(primary || backup),
    primary,
    backup,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export interface SaveSlotInput {
  provider: LlmProviderId;
  apiKey?: string;
  model?: string | null;
}

export async function saveUserApiKeys(
  userId: string,
  input: {
    primary?: SaveSlotInput | null;
    backup?: SaveSlotInput | null;
  }
): Promise<UserApiKeySummary> {
  const existing = await prisma.userApiKey.findUnique({
    where: { userId },
  });

  const data: {
    primaryProvider?: LlmProviderId | null;
    primaryApiKeyEnc?: string | null;
    primaryKeyHint?: string | null;
    primaryModel?: string | null;
    backupProvider?: LlmProviderId | null;
    backupApiKeyEnc?: string | null;
    backupKeyHint?: string | null;
    backupModel?: string | null;
  } = {};

  if (input.primary === null) {
    data.primaryProvider = null;
    data.primaryApiKeyEnc = null;
    data.primaryKeyHint = null;
    data.primaryModel = null;
  } else if (input.primary) {
    const trimmedKey = input.primary.apiKey?.trim();
    if (trimmedKey) {
      data.primaryProvider = input.primary.provider;
      data.primaryApiKeyEnc = encryptSecret(trimmedKey);
      data.primaryKeyHint = maskApiKey(trimmedKey);
      data.primaryModel = input.primary.model?.trim() || null;
    } else if (existing?.primaryApiKeyEnc) {
      // Allow updating model/provider metadata only when user leaves key blank
      data.primaryProvider = input.primary.provider;
      data.primaryModel = input.primary.model?.trim() || null;
    }
  }

  if (input.backup === null) {
    data.backupProvider = null;
    data.backupApiKeyEnc = null;
    data.backupKeyHint = null;
    data.backupModel = null;
  } else if (input.backup) {
    const trimmedKey = input.backup.apiKey?.trim();
    if (trimmedKey) {
      data.backupProvider = input.backup.provider;
      data.backupApiKeyEnc = encryptSecret(trimmedKey);
      data.backupKeyHint = maskApiKey(trimmedKey);
      data.backupModel = input.backup.model?.trim() || null;
    } else if (existing?.backupApiKeyEnc) {
      data.backupProvider = input.backup.provider;
      data.backupModel = input.backup.model?.trim() || null;
    }
  }

  await prisma.userApiKey.upsert({
    where: { userId },
    create: {
      userId,
      primaryProvider: data.primaryProvider ?? null,
      primaryApiKeyEnc: data.primaryApiKeyEnc ?? null,
      primaryKeyHint: data.primaryKeyHint ?? null,
      primaryModel: data.primaryModel ?? null,
      backupProvider: data.backupProvider ?? null,
      backupApiKeyEnc: data.backupApiKeyEnc ?? null,
      backupKeyHint: data.backupKeyHint ?? null,
      backupModel: data.backupModel ?? null,
    },
    update: data,
  });

  // If both slots are empty after update, delete the row cleanly
  const updated = await prisma.userApiKey.findUnique({ where: { userId } });
  if (updated && !updated.primaryApiKeyEnc && !updated.backupApiKeyEnc) {
    await prisma.userApiKey.delete({ where: { userId } });
  }

  return getUserApiKeySummary(userId);
}

export async function removeUserApiKeySlot(
  userId: string,
  slot: "primary" | "backup" | "all"
): Promise<UserApiKeySummary> {
  if (slot === "all") {
    await prisma.userApiKey.deleteMany({ where: { userId } });
    return getUserApiKeySummary(userId);
  }

  const existing = await prisma.userApiKey.findUnique({ where: { userId } });
  if (!existing) {
    return getUserApiKeySummary(userId);
  }

  if (slot === "primary") {
    await prisma.userApiKey.update({
      where: { userId },
      data: {
        primaryProvider: null,
        primaryApiKeyEnc: null,
        primaryKeyHint: null,
        primaryModel: null,
      },
    });
  } else {
    await prisma.userApiKey.update({
      where: { userId },
      data: {
        backupProvider: null,
        backupApiKeyEnc: null,
        backupKeyHint: null,
        backupModel: null,
      },
    });
  }

  const after = await prisma.userApiKey.findUnique({ where: { userId } });
  if (after && !after.primaryApiKeyEnc && !after.backupApiKeyEnc) {
    await prisma.userApiKey.delete({ where: { userId } });
  }

  return getUserApiKeySummary(userId);
}

/**
 * Performs a lightweight single-call connectivity test against a provider key.
 */
export async function testUserApiKey(params: {
  provider: LlmProviderId;
  apiKey: string;
  model?: string | null;
}): Promise<
  | { ok: true; provider: LlmProviderId; model: string; latencyMs: number }
  | { ok: false; provider: LlmProviderId; model: string; error: string }
> {
  const model = params.model?.trim() || DEFAULT_PROVIDER_MODELS[params.provider];
  const startedAt = Date.now();
  try {
    await generateTextWithProvider(
      params.provider,
      params.apiKey,
      "Reply with the single word OK.",
      {
        model: params.model?.trim() || undefined,
        temperature: 0,
        maxOutputTokens: 16,
        timeoutMs: 10_000,
      }
    );
    return {
      ok: true,
      provider: params.provider,
      model,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: any) {
    const rawMsg = err?.message || "Connection failed";
    // Ensure key value can never leak in error message
    const sanitized = params.apiKey.trim()
      ? rawMsg.split(params.apiKey.trim()).join("[REDACTED]")
      : rawMsg;
    return {
      ok: false,
      provider: params.provider,
      model,
      error: sanitized.slice(0, 220),
    };
  }
}
