// Configuração server-only da Eldoria AI Engine.
// Valores vêm exclusivamente de variáveis de ambiente/secrets do host.
// Nunca importe este arquivo em código de cliente e nunca registre os valores.
import type { AiProviderId } from "./types";

export type AiEngineConfig = {
  enabled: boolean;
  providerOrder: AiProviderId[];
  timeoutMs: number;
  maxOutputChars: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  nvidia: {
    apiKey: string;
    baseUrl: string;
    model: string;
    /** Modelo de imagem no formato `publisher/model`; "" se ausente/inválido. */
    imageModel: string;
    imageBaseUrl: string;
  };
  ollama: {
    apiKey: string;
    baseUrl: string;
    model: string;
    /** Modelo de imagem opcional; "" desativa imagem via Ollama. */
    imageModel: string;
  };
};

type Env = Record<string, string | undefined>;

function clean(value: string | undefined): string {
  return value?.trim() ?? "";
}

function parseBoolean(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes(clean(value).toLowerCase());
}

function parseBoundedInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(clean(value), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseProvider(
  value: string | undefined,
  fallback: AiProviderId | null,
): AiProviderId | null {
  const normalized = clean(value).toLowerCase();
  if (!normalized) return fallback;
  if (normalized === "nvidia" || normalized === "ollama") return normalized;
  return null;
}

export function normalizeProviderBaseUrl(raw: string, fallback: string): string {
  const candidate = clean(raw) || fallback;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password || url.search || url.hash) return "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * Valida um modelo de imagem NVIDIA NIM no formato exato `publisher/model`
 * (ex.: `black-forest-labs/flux.1-schnell`), pois ele vira segmento de URL
 * em `POST {base}/{publisher}/{model}`. Qualquer outra forma (sem barra,
 * barras extras, espaços, `..`, query) é rejeitada e tratada como
 * "não configurado" — nunca é interpolada na URL.
 */
export function parseNvidiaImageModel(value: string | undefined): string {
  const candidate = clean(value);
  if (candidate.length > 120) return "";
  const segment = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
  const parts = candidate.split("/");
  if (parts.length !== 2) return "";
  if (!parts.every((part) => segment.test(part) && !part.includes(".."))) return "";
  return candidate;
}

export function isValidNvidiaImageModel(value: string | undefined): boolean {
  return parseNvidiaImageModel(value) !== "";
}

/** Nome de modelo Ollama simples (sem espaços/URL); "" se ausente/inválido. */
export function parseOllamaImageModel(value: string | undefined): string {
  const candidate = clean(value);
  if (candidate.length > 120) return "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(candidate) || candidate.includes("..")) return "";
  return candidate;
}

export function loadAiEngineConfig(env: Env = process.env): AiEngineConfig {
  const primary = parseProvider(env["ELDORIA_AI_PRIMARY_PROVIDER"], "nvidia");
  const secondary = parseProvider(env["ELDORIA_AI_SECONDARY_PROVIDER"], "ollama");
  const providerOrder = [primary, secondary].filter(
    (provider, index, all): provider is AiProviderId =>
      provider !== null && all.indexOf(provider) === index,
  );

  return {
    // Desativado por padrão: sem opt-in explícito e credencial/modelo,
    // o jogo usa somente o fallback determinístico.
    enabled: parseBoolean(env["ELDORIA_AI_ENABLED"]),
    providerOrder,
    timeoutMs: parseBoundedInt(env["ELDORIA_AI_TIMEOUT_MS"], 12000, 1000, 60000),
    maxOutputChars: parseBoundedInt(env["ELDORIA_AI_MAX_OUTPUT_CHARS"], 1800, 200, 4000),
    rateLimitMax: parseBoundedInt(env["ELDORIA_AI_RATE_LIMIT_MAX"], 6, 1, 60),
    rateLimitWindowMs: parseBoundedInt(
      env["ELDORIA_AI_RATE_LIMIT_WINDOW_MS"],
      600000,
      60000,
      3600000,
    ),
    nvidia: {
      apiKey: clean(env["NVIDIA_NIM_API_KEY"]),
      baseUrl: normalizeProviderBaseUrl(
        clean(env["NVIDIA_NIM_BASE_URL"]),
        "https://integrate.api.nvidia.com/v1",
      ),
      model: clean(env["NVIDIA_NIM_MODEL"]),
      imageModel: parseNvidiaImageModel(env["NVIDIA_NIM_IMAGE_MODEL"]),
      imageBaseUrl: normalizeProviderBaseUrl(
        clean(env["NVIDIA_NIM_IMAGE_BASE_URL"]),
        "https://ai.api.nvidia.com/v1/genai",
      ),
    },
    ollama: {
      // Opcional: Ollama local normalmente não exige chave. Só use em
      // instância hospedada que exija autenticação.
      apiKey: clean(env["OLLAMA_API_KEY"]),
      baseUrl: normalizeProviderBaseUrl(clean(env["OLLAMA_BASE_URL"]), "http://localhost:11434"),
      model: clean(env["OLLAMA_MODEL"]),
      imageModel: parseOllamaImageModel(env["OLLAMA_IMAGE_MODEL"]),
    },
  };
}
