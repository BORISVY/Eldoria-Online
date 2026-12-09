import { describe, expect, it, vi } from "vitest";
import {
  isValidNvidiaImageModel,
  loadAiEngineConfig,
  parseNvidiaImageModel,
} from "@/features/ai_engine/config.server";
import {
  generateEnemyConcept,
  generateMapArt,
  generateStoryHook,
  getAiSettingsStatus,
  parseNvidiaImageArtifacts,
  parseOllamaImagePayload,
} from "@/features/ai_engine/generation.server";
import {
  generateEnemyConceptSchema,
  generateMapArtSchema,
  generateStoryHookSchema,
} from "@/features/ai_engine/schema";

const jpegBase64 = "/9j/" + "A".repeat(200);
const pngBase64 = "iVBORw0KGgo" + "A".repeat(200);

describe("AI generation contracts", () => {
  it("falls back deterministically for map/story/enemy without config and never calls fetch", async () => {
    const config = loadAiEngineConfig({});
    const fetchImpl = vi.fn(async () => {
      throw new Error("fetch should not be called");
    });

    const map = await generateMapArt(
      { locationName: "Praça do Juramento", locationKind: "praça" },
      { config, fetchImpl },
    );
    expect(map.source).toBe("deterministic");
    expect(map.isFallback).toBe(true);
    if (map.source === "deterministic") {
      expect(map.seed).toBeGreaterThan(0);
      expect(map.prompt).toContain("Praça do Juramento");
      expect(map.notice).toContain("não uma imagem de IA");
    }
    // Seed estável para o mesmo local (SVG reproduzível na UI).
    const again = await generateMapArt(
      { locationName: "Praça do Juramento", locationKind: "praça" },
      { config, fetchImpl },
    );
    expect(again.seed).toBe(map.seed);

    const story = await generateStoryHook(
      { locationName: "Praça do Juramento" },
      { config, fetchImpl },
    );
    expect(story.source).toBe("deterministic");
    expect(story.notice).toContain("não uma resposta de IA");
    expect(story.notice).toContain("nenhuma mecânica");

    const enemy = await generateEnemyConcept(
      { locationName: "Praça do Juramento", level: 3 },
      { config, fetchImpl },
    );
    expect(enemy.source).toBe("deterministic");
    expect(enemy.text).toContain("nível 3");
    expect(enemy.notice).toContain("nada foi aplicado ao jogo");

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("validates NVIDIA image model as exactly publisher/model", () => {
    expect(parseNvidiaImageModel("black-forest-labs/flux.1-schnell")).toBe(
      "black-forest-labs/flux.1-schnell",
    );
    expect(isValidNvidiaImageModel("flux.1-schnell")).toBe(false);
    expect(isValidNvidiaImageModel("a/b/c")).toBe(false);
    expect(isValidNvidiaImageModel("../etc/passwd")).toBe(false);
    expect(isValidNvidiaImageModel("publisher/model?x=1")).toBe(false);
    expect(isValidNvidiaImageModel("publisher / model")).toBe(false);
    expect(isValidNvidiaImageModel("")).toBe(false);
    expect(isValidNvidiaImageModel(undefined)).toBe(false);

    const invalid = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_IMAGE_MODEL: "sem-barra",
    });
    expect(invalid.nvidia.imageModel).toBe("");
    expect(getAiSettingsStatus(invalid).nvidiaImageConfigured).toBe(false);
  });

  it("parses NVIDIA artifacts and rejects non-JPEG/oversized/invalid payloads", () => {
    expect(parseNvidiaImageArtifacts({ artifacts: [{ base64: jpegBase64 }] })).toBe(jpegBase64);
    expect(parseNvidiaImageArtifacts({ artifacts: [{ base64: pngBase64 }] })).toBeNull();
    expect(parseNvidiaImageArtifacts({ artifacts: [{ base64: "not base64!!" }] })).toBeNull();
    expect(
      parseNvidiaImageArtifacts({ artifacts: [{ base64: "/9j/" + "A".repeat(3_000_000) }] }),
    ).toBeNull();
    expect(parseNvidiaImageArtifacts({})).toBeNull();
    expect(parseNvidiaImageArtifacts(null)).toBeNull();
    expect(parseNvidiaImageArtifacts({ artifacts: "x" })).toBeNull();
  });

  it("parses tolerated Ollama image payloads only", () => {
    expect(parseOllamaImagePayload({ image: pngBase64 })).toEqual({
      base64: pngBase64,
      mime: "image/png",
    });
    expect(parseOllamaImagePayload({ response: "texto sem imagem" })).toBeNull();
    expect(parseOllamaImagePayload(null)).toBeNull();
  });

  it("generates map art via NVIDIA image endpoint with host secret only in header", async () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_IMAGE_MODEL: "black-forest-labs/flux.1-schnell",
    });
    expect(config.nvidia.imageBaseUrl).toBe("https://ai.api.nvidia.com/v1/genai");
    const calls: Array<{ url: string; init?: RequestInit | undefined }> = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return Response.json({ artifacts: [{ base64: jpegBase64 }] });
    });

    const map = await generateMapArt(
      { locationName: "Floresta Sombria", locationKind: "floresta" },
      { config, fetchImpl },
    );
    expect(map.source).toBe("nvidia");
    expect(map.isFallback).toBe(false);
    if (map.source === "nvidia") {
      expect(map.imageDataUrl).toBe(`data:image/jpeg;base64,${jpegBase64}`);
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell",
    );
    expect(new Headers(calls[0]?.init?.headers).get("Authorization")).toBe(
      "Bearer test-key-not-real",
    );
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ width: 1024, height: 768, samples: 1 });
    expect(typeof body["prompt"]).toBe("string");
    expect(typeof body["seed"]).toBe("number");
    expect(JSON.stringify(map)).not.toContain("test-key-not-real");
    expect(JSON.stringify(map)).not.toContain("ai.api.nvidia.com");
  });

  it("falls back honestly when NVIDIA image fails or Ollama has no image support", async () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_IMAGE_MODEL: "black-forest-labs/flux.1-schnell",
      OLLAMA_IMAGE_MODEL: "modelo-imagem-teste",
    });
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/api/generate")) {
        return Response.json({ response: "não sei gerar imagem" });
      }
      return new Response("erro bruto do provedor", { status: 500 });
    });
    const map = await generateMapArt(
      { locationName: "Caverna", locationKind: "caverna" },
      { config, fetchImpl },
    );
    expect(map.source).toBe("deterministic");
    expect(JSON.stringify(map)).not.toContain("erro bruto");
    expect(JSON.stringify(map)).not.toContain("test-key-not-real");
  });

  it("status exposes only booleans and disabled player-key linking, never secrets", () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_MODEL: "test/model",
      NVIDIA_NIM_IMAGE_MODEL: "black-forest-labs/flux.1-schnell",
      OLLAMA_MODEL: "llama-test",
      OLLAMA_IMAGE_MODEL: "modelo-imagem-teste",
    });
    const status = getAiSettingsStatus(config);
    expect(status).toMatchObject({
      aiEnabled: true,
      nvidiaTextConfigured: true,
      ollamaTextConfigured: true,
      nvidiaImageConfigured: true,
      ollamaImageConfigured: true,
    });
    expect(status.playerKeyLinking.available).toBe(false);
    expect(status.playerKeyLinking.reason).toContain("vault");
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain("test-key-not-real");
    expect(serialized).not.toContain("nvidia.com");
    expect(serialized).not.toContain("localhost");
    expect(serialized).not.toContain("flux.1-schnell");

    const disabled = getAiSettingsStatus(loadAiEngineConfig({}));
    expect(disabled).toMatchObject({
      aiEnabled: false,
      nvidiaTextConfigured: false,
      ollamaTextConfigured: false,
      nvidiaImageConfigured: false,
      ollamaImageConfigured: false,
    });
  });

  it("validates generation inputs with zod and accepts no player key field", () => {
    expect(
      generateMapArtSchema.safeParse({ locationName: "Praça", locationKind: "praça" }).success,
    ).toBe(true);
    expect(generateMapArtSchema.safeParse({ locationName: "", locationKind: "x" }).success).toBe(
      false,
    );
    expect(
      generateMapArtSchema.safeParse({
        locationName: "a".repeat(121),
        locationKind: "x",
      }).success,
    ).toBe(false);
    expect(generateStoryHookSchema.safeParse({ locationName: "Praça" }).success).toBe(true);
    expect(generateEnemyConceptSchema.safeParse({ locationName: "Praça", level: 0 }).success).toBe(
      false,
    );
    expect(
      generateEnemyConceptSchema.safeParse({ locationName: "Praça", level: 101 }).success,
    ).toBe(false);
    // Campo extra de chave é descartado pelo schema (nunca chega ao handler).
    const parsed = generateStoryHookSchema.parse({
      locationName: "Praça",
      apiKey: "nvapi-nao-deve-entrar",
    } as never);
    expect(parsed).not.toHaveProperty("apiKey");
  });

  it("uses configured text provider for story hook and labels the source", async () => {
    const config = loadAiEngineConfig({
      ELDORIA_AI_ENABLED: "true",
      ELDORIA_AI_SECONDARY_PROVIDER: "none",
      NVIDIA_NIM_API_KEY: "test-key-not-real",
      NVIDIA_NIM_MODEL: "test/model",
    });
    const fetchImpl = vi.fn(async () =>
      Response.json({
        choices: [
          { message: { content: "Um sino enterrado toca sob a praça. Vocês cavam ou fogem?" } },
        ],
      }),
    );
    const story = await generateStoryHook({ locationName: "Praça" }, { config, fetchImpl });
    expect(story.source).toBe("nvidia");
    expect(story.isFallback).toBe(false);
    expect(story.notice).toContain("só um conceito");
    expect(JSON.stringify(story)).not.toContain("test-key-not-real");
  });
});
