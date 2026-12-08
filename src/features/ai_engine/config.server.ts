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
  };
  ollama: {
    apiKey: string;
    baseUrl: string;
    model: string;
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
    },
    ollama: {
      // Opcional: Ollama local normalmente não exige chave. Só use em
      // instância hospedada que exija autenticação.
      apiKey: clean(env["OLLAMA_API_KEY"]),
      baseUrl: normalizeProviderBaseUrl(clean(env["OLLAMA_BASE_URL"]), "http://localhost:11434"),
      model: clean(env["OLLAMA_MODEL"]),
    },
  };
}
