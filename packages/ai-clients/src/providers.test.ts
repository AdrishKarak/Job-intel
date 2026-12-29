import { describe, it, expect, vi, afterEach } from "vitest";
import {
  generateTextWithProvider,
  generateTextWithUserKeys,
  stripJsonCodeFence,
} from "./providers";

describe("Multi-provider BYOK clients", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls OpenAI with Bearer header and returns text", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: "openai-ok" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const text = await generateTextWithProvider("OPENAI", "sk-test-openai", "hi", {
      jsonMode: true,
    });

    expect(text).toBe("openai-ok");
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sk-test-openai");
    expect(JSON.parse(String(init?.body)).response_format).toEqual({ type: "json_object" });
  });

  it("calls Anthropic Claude with x-api-key and anthropic-version headers", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ content: [{ type: "text", text: "claude-ok" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const text = await generateTextWithProvider("ANTHROPIC", "sk-ant-test", "hi");
    expect(text).toBe("claude-ok");
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("sk-ant-test");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
  });

  it("calls OpenRouter with attribution headers", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: "openrouter-ok" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const text = await generateTextWithProvider("OPENROUTER", "sk-or-test", "hi", {
      model: "meta-llama/llama-3.3-70b-instruct",
    });

    expect(text).toBe("openrouter-ok");
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-or-test");
    expect(headers["X-Title"]).toBe("JobIntel");
    expect(JSON.parse(String(init?.body)).model).toBe("meta-llama/llama-3.3-70b-instruct");
  });

  it("fails over from Primary to Backup and never touches platform env keys", async () => {
    const prevGroq = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "gsk_platform_should_never_be_used";

    try {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ choices: [{ message: { content: "backup-succeeded" } }] }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );

      const res = await generateTextWithUserKeys(
        [
          { provider: "OPENAI", apiKey: "sk-user-primary" },
          { provider: "GROQ", apiKey: "gsk-user-backup" },
        ],
        "hello"
      );

      expect(res.text).toBe("backup-succeeded");
      expect(res.provider).toBe("GROQ");
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect((fetchSpy.mock.calls[1][1]?.headers as Record<string, string>).Authorization).toBe(
        "Bearer gsk-user-backup"
      );
    } finally {
      process.env.GROQ_API_KEY = prevGroq;
    }
  });

  it("throws when all user keys fail without calling platform env keys", async () => {
    const prevGroq = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "gsk_platform_should_never_be_used";

    try {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }));

      await expect(
        generateTextWithUserKeys([{ provider: "OPENAI", apiKey: "sk-bad" }], "hello")
      ).rejects.toThrow("All user API keys failed");

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      process.env.GROQ_API_KEY = prevGroq;
    }
  });

  it("strips markdown JSON code fences", () => {
    expect(stripJsonCodeFence("```json\n{\"ok\":true}\n```")).toBe("{\"ok\":true}");
    expect(stripJsonCodeFence("{\"ok\":true}")).toBe("{\"ok\":true}");
  });
});
