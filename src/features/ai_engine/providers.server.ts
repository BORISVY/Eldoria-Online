// Provedores server-only: NVIDIA NIM (OpenAI-compatible) e Ollama.
// Erros expõem apenas códigos genéricos — nunca chave, endpoint ou corpo bruto.
import type { AiEngineConfig } from "./config.server";
import type { AiProvider, AiProviderId, AiProviderRequest } from "./types";

export type FetchLike = typeof fetch;

export class AiProviderError extends Error {
  readonly code: "not_configured" | "timeout" | "unavailable" | "invalid_response";

  constructor(code: AiProviderError["code"]) {
    super(`AI provider ${code}`);
    this.name = "AiProviderError";
    this.code = code;
  }
}

export async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AiProviderError("timeout");
    }
    throw new AiProviderError("unavailable");
  } finally {
    clearTimeout(timer);
  }
}

export async function readProviderJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new AiProviderError("unavailable");
  try {
    return await response.json();
  } catch {
    throw new AiProviderError("invalid_response");
  }
}

function textFromOpenAiContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === "object" && "text" in part && typeof part.text === "string"
          ? part.text
          : "",
      )
      .join("");
  }
  return "";
}

export function createNvidiaProvider(
  config: AiEngineConfig,
  fetchImpl: FetchLike = fetch,
): AiProvider {
  const { apiKey, baseUrl, model } = config.nvidia;
  return {
    id: "nvidia",
    label: "NVIDIA NIM",
    configured: Boolean(config.enabled && apiKey && baseUrl && model),
    async generate(request: AiProviderRequest): Promise<string> {
      if (!config.enabled || !apiKey || !baseUrl || !model) {
        throw new AiProviderError("not_configured");
      }
      const response = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl}/chat/completions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: request.systemPrompt },
              { role: "user", content: request.userPrompt },
            ],
            temperature: 0.7,
            max_tokens: 600,
            stream: false,
          }),
        },
        config.timeoutMs,
      );
      const payload = (await readProviderJson(response)) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      const text = textFromOpenAiContent(payload.choices?.[0]?.message?.content);
      if (!text.trim()) throw new AiProviderError("invalid_response");
      return text;
    },
  };
}

export function createOllamaProvider(
  config: AiEngineConfig,
  fetchImpl: FetchLike = fetch,
): AiProvider {
  const { apiKey, baseUrl, model } = config.ollama;
  return {
    id: "ollama",
    label: "Ollama",
    configured: Boolean(config.enabled && baseUrl && model),
    async generate(request: AiProviderRequest): Promise<string> {
      if (!config.enabled || !baseUrl || !model) {
        throw new AiProviderError("not_configured");
      }
      const response = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl}/api/chat`,
        {
          method: "POST",
          headers: {
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: request.systemPrompt },
              { role: "user", content: request.userPrompt },
            ],
            stream: false,
            options: { temperature: 0.7, num_predict: 600 },
          }),
        },
        config.timeoutMs,
      );
      const payload = (await readProviderJson(response)) as {
        message?: { content?: unknown };
      };
      const text = typeof payload.message?.content === "string" ? payload.message.content : "";
      if (!text.trim()) throw new AiProviderError("invalid_response");
      return text;
    },
  };
}

export function createConfiguredProviders(
  config: AiEngineConfig,
  fetchImpl: FetchLike = fetch,
): AiProvider[] {
  const byId: Record<AiProviderId, AiProvider> = {
    nvidia: createNvidiaProvider(config, fetchImpl),
    ollama: createOllamaProvider(config, fetchImpl),
  };
  // Somente provedores gratuitos explicitamente configurados, na ordem
  // definida pelo administrador. Não existe provedor pago nesta lista.
  return config.providerOrder.map((id) => byId[id]).filter((provider) => provider.configured);
}
