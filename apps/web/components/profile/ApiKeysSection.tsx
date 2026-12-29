"use client";

import React, { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc/client";
import {
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Save,
  FlaskConical,
} from "lucide-react";

type LlmProvider = "GEMINI" | "GROQ" | "OPENAI" | "ANTHROPIC" | "OPENROUTER";

interface ProviderMeta {
  value: LlmProvider;
  label: string;
  keyPlaceholder: string;
  defaultModel: string;
  note?: string;
}

const PROVIDERS: ProviderMeta[] = [
  {
    value: "GEMINI",
    label: "Google Gemini",
    keyPlaceholder: "AIzaSy...",
    defaultModel: "gemini-2.0-flash-lite",
    note: "Supports chat, JSON parsing & embeddings",
  },
  {
    value: "GROQ",
    label: "Groq",
    keyPlaceholder: "gsk_...",
    defaultModel: "llama-3.1-8b-instant",
    note: "Ultra-fast inference for explanations & parsing",
  },
  {
    value: "OPENAI",
    label: "OpenAI",
    keyPlaceholder: "sk-proj-...",
    defaultModel: "gpt-4o-mini",
    note: "Reliable JSON extraction & scoring",
  },
  {
    value: "ANTHROPIC",
    label: "Claude (Anthropic)",
    keyPlaceholder: "sk-ant-...",
    defaultModel: "claude-3-5-haiku-latest",
    note: "High-quality structured extraction",
  },
  {
    value: "OPENROUTER",
    label: "OpenRouter",
    keyPlaceholder: "sk-or-v1-...",
    defaultModel: "openai/gpt-4o-mini",
    note: "One key for 100+ models (custom model supported)",
  },
];

function getProviderMeta(provider: LlmProvider): ProviderMeta {
  return PROVIDERS.find((p) => p.value === provider) || PROVIDERS[0];
}

interface SlotTestResult {
  ok: boolean;
  message: string;
}

export function ApiKeysSection() {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.apiKeys.get.useQuery();

  // Primary (Main) key state
  const [primaryProvider, setPrimaryProvider] = useState<LlmProvider>("GEMINI");
  const [primaryKeyInput, setPrimaryKeyInput] = useState("");
  const [primaryModel, setPrimaryModel] = useState("");
  const [showPrimaryKey, setShowPrimaryKey] = useState(false);
  const [primaryTest, setPrimaryTest] = useState<SlotTestResult | null>(null);

  // Backup key state
  const [backupProvider, setBackupProvider] = useState<LlmProvider>("GROQ");
  const [backupKeyInput, setBackupKeyInput] = useState("");
  const [backupModel, setBackupModel] = useState("");
  const [showBackupKey, setShowBackupKey] = useState(false);
  const [backupTest, setBackupTest] = useState<SlotTestResult | null>(null);

  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (data?.primary) {
      setPrimaryProvider(data.primary.provider);
      setPrimaryModel(data.primary.model || "");
    }
    if (data?.backup) {
      setBackupProvider(data.backup.provider);
      setBackupModel(data.backup.model || "");
    }
  }, [data]);

  const saveMutation = trpc.apiKeys.save.useMutation({
    onSuccess: () => {
      setPrimaryKeyInput("");
      setBackupKeyInput("");
      setSaveMessage({
        type: "success",
        text: "API keys encrypted & saved. Platform keys are bypassed for your account.",
      });
      utils.apiKeys.get.invalidate();
      setTimeout(() => setSaveMessage(null), 5000);
    },
    onError: (err) => {
      setSaveMessage({
        type: "error",
        text: err.message || "Failed to save API keys",
      });
    },
  });

  const testMutation = trpc.apiKeys.test.useMutation();

  const removeMutation = trpc.apiKeys.remove.useMutation({
    onSuccess: (_, variables) => {
      if (variables.slot === "primary" || variables.slot === "all") {
        setPrimaryKeyInput("");
        setPrimaryModel("");
        setPrimaryTest(null);
      }
      if (variables.slot === "backup" || variables.slot === "all") {
        setBackupKeyInput("");
        setBackupModel("");
        setBackupTest(null);
      }
      setSaveMessage({
        type: "success",
        text:
          variables.slot === "all"
            ? "All custom keys removed. Your account now uses platform default keys."
            : `Removed ${variables.slot} API key.`,
      });
      utils.apiKeys.get.invalidate();
      setTimeout(() => setSaveMessage(null), 4000);
    },
    onError: (err) => {
      setSaveMessage({
        type: "error",
        text: err.message || "Failed to remove key",
      });
    },
  });

  const handleSave = () => {
    setSaveMessage(null);

    const payload: {
      primary?: { provider: LlmProvider; apiKey?: string; model?: string | null };
      backup?: { provider: LlmProvider; apiKey?: string; model?: string | null };
    } = {};

    const trimmedPrimary = primaryKeyInput.trim();
    const trimmedBackup = backupKeyInput.trim();

    if (trimmedPrimary) {
      payload.primary = {
        provider: primaryProvider,
        apiKey: trimmedPrimary,
        model: primaryModel.trim() || null,
      };
    } else if (data?.primary) {
      payload.primary = {
        provider: primaryProvider,
        model: primaryModel.trim() || null,
      };
    }

    if (trimmedBackup) {
      payload.backup = {
        provider: backupProvider,
        apiKey: trimmedBackup,
        model: backupModel.trim() || null,
      };
    } else if (data?.backup) {
      payload.backup = {
        provider: backupProvider,
        model: backupModel.trim() || null,
      };
    }

    if (!payload.primary && !payload.backup) {
      setSaveMessage({
        type: "error",
        text: "Enter at least a Main or Backup API key before saving.",
      });
      return;
    }

    saveMutation.mutate(payload);
  };

  const handleTest = async (slot: "primary" | "backup") => {
    const isPrimary = slot === "primary";
    const provider = isPrimary ? primaryProvider : backupProvider;
    const rawKey = (isPrimary ? primaryKeyInput : backupKeyInput).trim();
    const model = (isPrimary ? primaryModel : backupModel).trim() || null;
    const hasSaved = isPrimary ? Boolean(data?.primary) : Boolean(data?.backup);
    const setResult = isPrimary ? setPrimaryTest : setBackupTest;

    setResult(null);

    if (!rawKey && !hasSaved) {
      setResult({ ok: false, message: "Paste a key first (or save one) to test it." });
      return;
    }

    try {
      const res = await testMutation.mutateAsync({
        slot,
        provider: rawKey ? provider : undefined,
        apiKey: rawKey || undefined,
        model,
      });

      if (res.ok) {
        setResult({
          ok: true,
          message: `Connected (${res.model}) in ${res.latencyMs}ms`,
        });
      } else {
        setResult({
          ok: false,
          message: res.error,
        });
      }
    } catch (err: any) {
      setResult({
        ok: false,
        message: err?.message || "Connection test failed",
      });
    }
  };

  const primaryMeta = getProviderMeta(primaryProvider);
  const backupMeta = getProviderMeta(backupProvider);

  return (
    <div className="neo-card p-6 md:p-8 bg-paper border-2 border-ink rounded-[24px] shadow-[8px_8px_0px_0px_#09090B] space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-ink pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 bg-[#D2E823] text-ink border-2 border-ink rounded-[10px]">
              <KeyRound className="w-5 h-5" />
            </span>
            <h2 className="font-display text-lg sm:text-xl uppercase text-ink">
              Your Own AI API Keys (BYOK)
            </h2>
            {data?.hasUserKeys ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#D2E823] border-2 border-ink text-[10px] font-mono font-bold uppercase text-ink">
                <ShieldCheck className="w-3 h-3" />
                BYOK Active · Platform Keys Disabled
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 bg-[#F8F4E8] border-2 border-ink/40 text-[10px] font-mono font-bold uppercase text-ink/70">
                Using Platform Keys
              </span>
            )}
          </div>
          <p className="text-xs font-mono text-ink/70 max-w-2xl">
            Add your own <strong>Main</strong> and optional <strong>Backup</strong> LLM key (Gemini, Groq, OpenAI, Claude, or OpenRouter).
            Once you save any key, <strong>our platform keys are completely bypassed</strong> for your job explanations and resume parsing.
          </p>
        </div>

        {data?.hasUserKeys && (
          <button
            type="button"
            onClick={() => removeMutation.mutate({ slot: "all" })}
            disabled={removeMutation.isPending}
            className="px-3.5 py-2 bg-[#F8F4E8] text-ink border-2 border-ink text-xs font-mono font-bold uppercase neo-shadow-press flex items-center gap-1.5 shrink-0 hover:bg-red-100"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove All Keys</span>
          </button>
        )}
      </div>

      {/* Server config notice */}
      {!isLoading && data && !data.encryptionConfigured && (
        <div className="p-3 bg-amber-100 border-2 border-ink flex items-start gap-2.5 text-xs font-mono text-ink">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Server encryption key (<strong>BYOK_ENCRYPTION_KEY</strong>) is not set yet. Add it to your environment variables (Vercel &amp; local <code>.env</code>) to enable saving encrypted keys.
          </span>
        </div>
      )}

      {/* Two Slot Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* MAIN / PRIMARY KEY */}
        <div className="p-5 bg-[#F8F4E8] border-2 border-ink rounded-[16px] shadow-[4px_4px_0px_0px_#09090B] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm uppercase text-ink">
                1. Main API Key (Primary)
              </h3>
              <p className="text-[11px] font-mono text-ink/60">
                Tried first for all AI tasks
              </p>
            </div>
            {data?.primary ? (
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 bg-mint border border-ink text-[10px] font-mono font-bold text-ink">
                  Saved: {data.primary.keyHint}
                </span>
                <button
                  type="button"
                  onClick={() => removeMutation.mutate({ slot: "primary" })}
                  disabled={removeMutation.isPending}
                  title="Remove main key"
                  className="p-1 text-ink/60 hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-mono uppercase text-ink/50">
                Not set
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                Provider
              </label>
              <select
                value={primaryProvider}
                onChange={(e) => {
                  setPrimaryProvider(e.target.value as LlmProvider);
                  setPrimaryTest(null);
                }}
                className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              {primaryMeta.note && (
                <p className="text-[10px] font-mono text-ink/60 mt-1">
                  {primaryMeta.note}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                API Key {data?.primary && <span className="font-normal text-ink/50">(leave blank to keep saved)</span>}
              </label>
              <div className="relative">
                <input
                  type={showPrimaryKey ? "text" : "password"}
                  autoComplete="off"
                  value={primaryKeyInput}
                  onChange={(e) => {
                    setPrimaryKeyInput(e.target.value);
                    setPrimaryTest(null);
                  }}
                  placeholder={data?.primary ? `Saved (${data.primary.keyHint}) — paste to replace` : primaryMeta.keyPlaceholder}
                  className="w-full pl-3 pr-10 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
                />
                <button
                  type="button"
                  onClick={() => setShowPrimaryKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/60 hover:text-ink"
                  aria-label={showPrimaryKey ? "Hide main key" : "Show main key"}
                >
                  {showPrimaryKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                Model Override <span className="font-normal text-ink/50">(optional)</span>
              </label>
              <input
                type="text"
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
                placeholder={`Default: ${primaryMeta.defaultModel}`}
                className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleTest("primary")}
                disabled={testMutation.isPending}
                className="px-3 py-1.5 bg-paper border-2 border-ink text-[11px] font-mono font-bold uppercase neo-shadow-press flex items-center gap-1.5"
              >
                {testMutation.isPending && testMutation.variables?.slot === "primary" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="w-3.5 h-3.5" />
                )}
                <span>Test Main Key</span>
              </button>
            </div>

            {primaryTest && (
              <div
                className={`p-2 border-2 border-ink text-[11px] font-mono flex items-start gap-1.5 ${
                  primaryTest.ok ? "bg-mint text-ink" : "bg-red-100 text-red-900"
                }`}
              >
                {primaryTest.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span className="break-words">{primaryTest.message}</span>
              </div>
            )}
          </div>
        </div>

        {/* BACKUP / SECONDARY KEY */}
        <div className="p-5 bg-[#F8F4E8] border-2 border-ink rounded-[16px] shadow-[4px_4px_0px_0px_#09090B] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm uppercase text-ink">
                2. Backup API Key (Failover)
              </h3>
              <p className="text-[11px] font-mono text-ink/60">
                Used automatically if Main hits rate limits or fails
              </p>
            </div>
            {data?.backup ? (
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 bg-mint border border-ink text-[10px] font-mono font-bold text-ink">
                  Saved: {data.backup.keyHint}
                </span>
                <button
                  type="button"
                  onClick={() => removeMutation.mutate({ slot: "backup" })}
                  disabled={removeMutation.isPending}
                  title="Remove backup key"
                  className="p-1 text-ink/60 hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-mono uppercase text-ink/50">
                Optional
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                Provider
              </label>
              <select
                value={backupProvider}
                onChange={(e) => {
                  setBackupProvider(e.target.value as LlmProvider);
                  setBackupTest(null);
                }}
                className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              {backupMeta.note && (
                <p className="text-[10px] font-mono text-ink/60 mt-1">
                  {backupMeta.note}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                API Key {data?.backup && <span className="font-normal text-ink/50">(leave blank to keep saved)</span>}
              </label>
              <div className="relative">
                <input
                  type={showBackupKey ? "text" : "password"}
                  autoComplete="off"
                  value={backupKeyInput}
                  onChange={(e) => {
                    setBackupKeyInput(e.target.value);
                    setBackupTest(null);
                  }}
                  placeholder={data?.backup ? `Saved (${data.backup.keyHint}) — paste to replace` : backupMeta.keyPlaceholder}
                  className="w-full pl-3 pr-10 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
                />
                <button
                  type="button"
                  onClick={() => setShowBackupKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/60 hover:text-ink"
                  aria-label={showBackupKey ? "Hide backup key" : "Show backup key"}
                >
                  {showBackupKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase mb-1 text-ink">
                Model Override <span className="font-normal text-ink/50">(optional)</span>
              </label>
              <input
                type="text"
                value={backupModel}
                onChange={(e) => setBackupModel(e.target.value)}
                placeholder={`Default: ${backupMeta.defaultModel}`}
                className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#D2E823]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleTest("backup")}
                disabled={testMutation.isPending}
                className="px-3 py-1.5 bg-paper border-2 border-ink text-[11px] font-mono font-bold uppercase neo-shadow-press flex items-center gap-1.5"
              >
                {testMutation.isPending && testMutation.variables?.slot === "backup" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="w-3.5 h-3.5" />
                )}
                <span>Test Backup Key</span>
              </button>
            </div>

            {backupTest && (
              <div
                className={`p-2 border-2 border-ink text-[11px] font-mono flex items-start gap-1.5 ${
                  backupTest.ok ? "bg-mint text-ink" : "bg-red-100 text-red-900"
                }`}
              >
                {backupTest.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span className="break-words">{backupTest.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Save Bar & Security Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <p className="text-[11px] font-mono text-ink/65 flex items-start gap-2 max-w-xl">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-ink" />
          <span>
            Keys are encrypted at rest with <strong>AES-256-GCM</strong> and never sent back to your browser after saving.
            If both of your keys fail, we fall back to rule-based scoring — never to our platform keys.
          </span>
        </p>

        <button
          type="button"
          onClick={handleSave}
          disabled={saveMutation.isPending || (data ? !data.encryptionConfigured : false)}
          className="px-6 py-2.5 bg-[#D2E823] text-ink border-2 border-ink shadow-neo-sm font-display font-black text-xs uppercase neo-shadow-press flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
        >
          {saveMutation.isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Encrypting &amp; Saving...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Save API Keys</span>
            </>
          )}
        </button>
      </div>

      {saveMessage && (
        <div
          className={`p-3 border-2 border-ink text-xs font-mono flex items-center gap-2 ${
            saveMessage.type === "success" ? "bg-mint text-ink" : "bg-red-100 text-red-900"
          }`}
        >
          {saveMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{saveMessage.text}</span>
        </div>
      )}
    </div>
  );
}
