import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";

const mockFindUnique = vi.fn();
vi.mock("@repo/db", () => ({
  prisma: {
    userApiKey: {
      findUnique: (...args: any[]) => mockFindUnique(...args),
    },
  },
}));

import { getUserLlmKeys } from "./userApiKeys";
import { encryptSecret } from "./crypto";

describe("getUserLlmKeys strict BYOK isolation", () => {
  const prevKey = process.env.BYOK_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.BYOK_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
    mockFindUnique.mockReset();
  });

  afterEach(() => {
    process.env.BYOK_ENCRYPTION_KEY = prevKey;
  });

  it("returns hasUserKeys=false when user has no saved key row", async () => {
    mockFindUnique.mockResolvedValueOnce(null);
    const ctx = await getUserLlmKeys("user-1");
    expect(ctx).toEqual({
      hasUserKeys: false,
      keys: [],
      geminiKeys: [],
      decryptFailed: false,
    });
  });

  it("decrypts Main + Backup keys in priority order and extracts Gemini keys", async () => {
    mockFindUnique.mockResolvedValueOnce({
      primaryProvider: "OPENAI",
      primaryApiKeyEnc: encryptSecret("sk-openai-main-123"),
      primaryModel: "gpt-4o-mini",
      backupProvider: "GEMINI",
      backupApiKeyEnc: encryptSecret("AIzaSyBackupKey456"),
      backupModel: null,
    });

    const ctx = await getUserLlmKeys("user-1");
    expect(ctx.hasUserKeys).toBe(true);
    expect(ctx.decryptFailed).toBe(false);
    expect(ctx.keys).toEqual([
      { provider: "OPENAI", apiKey: "sk-openai-main-123", model: "gpt-4o-mini" },
      { provider: "GEMINI", apiKey: "AIzaSyBackupKey456", model: null },
    ]);
    expect(ctx.geminiKeys).toEqual(["AIzaSyBackupKey456"]);
  });

  it("keeps hasUserKeys=true when decryption fails so platform keys are never used", async () => {
    mockFindUnique.mockResolvedValueOnce({
      primaryProvider: "ANTHROPIC",
      primaryApiKeyEnc: "v1:corrupt:payload:data",
      primaryModel: null,
      backupProvider: null,
      backupApiKeyEnc: null,
      backupModel: null,
    });

    const ctx = await getUserLlmKeys("user-1");
    expect(ctx.hasUserKeys).toBe(true);
    expect(ctx.decryptFailed).toBe(true);
    expect(ctx.keys).toEqual([]);
    expect(ctx.geminiKeys).toEqual([]);
  });
});
