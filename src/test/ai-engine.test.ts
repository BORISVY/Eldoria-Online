import { describe, expect, it, vi } from "vitest";
import { loadAiEngineConfig } from "@/features/ai_engine/config.server";
import {
  suggestNarration,
  suggestNarrationWithProviders,
} from "@/features/ai_engine/engine.server";
import { MemoryRateLimiter } from "@/features/ai_engine/rate-limit.server";
import { sanitizeNarrationOutput } from "@/features/ai_engine/sanitize";
import type { AiProvider } from "@/features/ai_engine/types";

const input = {
  campaignTitle: "A Estrada Molhada",
  masterDirection: "Um sino toca sem ninguém por perto",
  recentEvents: [
    {
      eventType: "action",
      actorName: "Lia",
      title: null,
      content: "Lia segue as pegadas até a ponte.",
    },
  ],
};

function provider(
  id: "nvidia" | "ollama",
  generate: AiProvider["generate"],
  configured = true,
): AiProvider {
  return { id, label: id === "nvidia" ? "NVIDIA NIM" : "Ollama", configured, generate };
}

describe("Eldoria AI Engine", () => {
  it("stays disabled and deterministic without explicit config or credentials", async () => {
    const config = loadAiEngineConfig({});
    expect(config.enabled).toBe(false);

    const fetchImpl = vi.fn(async () => {
      throw new Error("fetch should not be called");
    });
    const result = await suggestNarration(input, { config, fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.source).toBe("deterministic");
    expect(result.isFallback).toBe(true);
    expect(result.notice).toContain("não uma resposta de IA");
  });

  it("uses NVIDIA first and sends the key only in the server request header", async () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_MODEL: "test/model",
      OLLAMA_MODEL: "llama-test",
    });
    const calls: Array<{ url: string; init?: RequestInit | undefined }> = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return Response.json({
        choices: [
          { message: { content: "O sino toca uma vez e a névoa abre caminho para a ponte." } },
        ],
      });
    });

    const result = await suggestNarration(input, { config, fetchImpl });
    expect(result.source).toBe("nvidia");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain("/chat/completions");
    expect(new Headers(calls[0]?.init?.headers).get("Authorization")).toBe(
      "Bearer test-key-not-real",
    );
    expect(JSON.stringify(result)).not.toContain("test-key-not-real");
    expect(JSON.stringify(result)).not.toContain("integrate.api.nvidia.com");
  });

  it("falls from the primary provider to Ollama, then to deterministic fallback", async () => {
    const failingNvidia = provider("nvidia", async () => {
      throw new Error("secret endpoint details");
    });
    const ollama = provider("ollama", async () => "A ponte range sob passos que ninguém vê.");
    const viaOllama = await suggestNarrationWithProviders(input, [failingNvidia, ollama], 1800);
    expect(viaOllama.source).toBe("ollama");

    const failingOllama = provider("ollama", async () => {
      throw new Error("offline");
    });
    const fallback = await suggestNarrationWithProviders(
      input,
      [failingNvidia, failingOllama],
      1800,
    );
    expect(fallback.source).toBe("deterministic");
    expect(JSON.stringify(fallback)).not.toContain("secret endpoint");
  });

  it("honors provider order from config and rejects unknown providers", () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_PRIMARY_PROVIDER: "ollama",
      ELDORIA_AI_SECONDARY_PROVIDER: "paid-provider",
    });
    expect(config.providerOrder).toEqual(["ollama"]);
  });

  it("times out a provider request and uses deterministic fallback", async () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      ELDORIA_AI_TIMEOUT_MS: "1000",
      ELDORIA_AI_SECONDARY_PROVIDER: "none",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_MODEL: "test/model",
    });
    const fetchImpl = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    vi.useFakeTimers();
    try {
      const pending = suggestNarration(input, { config, fetchImpl });
      await vi.advanceTimersByTimeAsync(1000);
      const result = await pending;
      expect(result.source).toBe("deterministic");
    } finally {
      vi.useRealTimers();
    }
  });

  it("sanitizes markup/control characters and limits output", () => {
    const raw = "```\n<b>Cena</b>\u0000 segura.\n\n\n" + "texto ".repeat(100) + "\n```";
    const clean = sanitizeNarrationOutput(raw, 200);
    expect(clean).not.toContain("<b>");
    expect(clean).not.toContain("```");
    expect(clean).not.toContain("\u0000");
    expect(clean.length).toBeLessThanOrEqual(200);
  });

  it("rate limits repeated requests in the same window", () => {
    const limiter = new MemoryRateLimiter(2, 60000);
    expect(limiter.check("user:campaign", 1000).allowed).toBe(true);
    expect(limiter.check("user:campaign", 2000).allowed).toBe(true);
    expect(limiter.check("user:campaign", 3000).allowed).toBe(false);
    expect(limiter.check("user:campaign", 62000).allowed).toBe(true);
  });
});
