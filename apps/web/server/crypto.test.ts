import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import { encryptSecret, decryptSecret, maskApiKey, isByokEncryptionConfigured } from "./crypto";

describe("BYOK crypto helper", () => {
  const prevKey = process.env.BYOK_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.BYOK_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  });

  afterEach(() => {
    process.env.BYOK_ENCRYPTION_KEY = prevKey;
  });

  it("encrypts and decrypts secrets round-trip with random IV", () => {
    const secret = "sk-proj-1234567890abcdef";
    const enc1 = encryptSecret(secret);
    const enc2 = encryptSecret(secret);

    expect(enc1).not.toBe(secret);
    expect(enc1).not.toBe(enc2); // random IV
    expect(enc1.startsWith("v1:")).toBe(true);
    expect(decryptSecret(enc1)).toBe(secret);
    expect(decryptSecret(enc2)).toBe(secret);
  });

  it("rejects tampered ciphertext", () => {
    const enc = encryptSecret("AIzaSyTestKey123456");
    const tampered = enc.slice(0, -2) + (enc.endsWith("00") ? "ff" : "00");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("masks API keys safely", () => {
    expect(maskApiKey("sk-proj-abcdef9876")).toBe("sk-p...9876");
    expect(maskApiKey("short")).toBe("•••••");
  });

  it("reports missing configuration accurately", () => {
    expect(isByokEncryptionConfigured()).toBe(true);
    delete process.env.BYOK_ENCRYPTION_KEY;
    expect(isByokEncryptionConfigured()).toBe(false);
    expect(() => encryptSecret("test")).toThrow("BYOK_ENCRYPTION_KEY");
  });
});
