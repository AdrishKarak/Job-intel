import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { prisma } from "@repo/db";
import { router, protectedProcedure } from "./trpc";
import {
  getUserApiKeySummary,
  removeUserApiKeySlot,
  saveUserApiKeys,
  testUserApiKey,
} from "@/server/userApiKeys";
import { decryptSecret, isByokEncryptionConfigured } from "@/server/crypto";
import type { LlmProviderId } from "@repo/ai-clients";

const LlmProviderSchema = z.enum([
  "GEMINI",
  "GROQ",
  "OPENAI",
  "ANTHROPIC",
  "OPENROUTER",
]);

const KeySlotInputSchema = z
  .object({
    provider: LlmProviderSchema,
    apiKey: z.string().trim().min(6, "API key is too short").max(512).optional(),
    model: z.string().trim().max(120).nullable().optional(),
  })
  .nullable()
  .optional();

export const apiKeysRouter = router({
  // Safe masked summary only — never returns plaintext or encrypted keys
  get: protectedProcedure.query(async ({ ctx }) => {
    return getUserApiKeySummary(ctx.userId);
  }),

  // Save or update Main and/or Backup API key slots
  save: protectedProcedure
    .input(
      z.object({
        primary: KeySlotInputSchema,
        backup: KeySlotInputSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!isByokEncryptionConfigured()) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Server encryption key (BYOK_ENCRYPTION_KEY) is not configured yet. Add it to your environment variables and try again.",
        });
      }

      try {
        return await saveUserApiKeys(ctx.userId, input);
      } catch (err: any) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: err?.message || "Failed to save API keys",
        });
      }
    }),

  // Test either a freshly entered key OR an already-saved slot
  test: protectedProcedure
    .input(
      z.object({
        slot: z.enum(["primary", "backup"]),
        provider: LlmProviderSchema.optional(),
        apiKey: z.string().trim().min(6).max(512).optional(),
        model: z.string().trim().max(120).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (input.apiKey && input.provider) {
        return testUserApiKey({
          provider: input.provider,
          apiKey: input.apiKey,
          model: input.model,
        });
      }

      const row = await prisma.userApiKey.findUnique({
        where: { userId: ctx.userId },
      });
      if (!row) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No saved API key found to test",
        });
      }

      const provider =
        input.slot === "primary" ? row.primaryProvider : row.backupProvider;
      const enc =
        input.slot === "primary" ? row.primaryApiKeyEnc : row.backupApiKeyEnc;
      const model =
        input.model !== undefined
          ? input.model
          : input.slot === "primary"
          ? row.primaryModel
          : row.backupModel;

      if (!provider || !enc) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `No saved ${input.slot} API key found to test`,
        });
      }

      let apiKey: string;
      try {
        apiKey = decryptSecret(enc);
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            "Saved key could not be decrypted. Please re-enter and save it again.",
        });
      }

      return testUserApiKey({
        provider: provider as LlmProviderId,
        apiKey,
        model,
      });
    }),

  // Clear one slot or all keys (reverting to platform keys)
  remove: protectedProcedure
    .input(z.object({ slot: z.enum(["primary", "backup", "all"]) }))
    .mutation(async ({ ctx, input }) => {
      return removeUserApiKeySlot(ctx.userId, input.slot);
    }),
});
