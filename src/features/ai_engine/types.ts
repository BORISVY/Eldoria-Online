// Tipos públicos e seguros da Eldoria AI Engine.
// Nenhum tipo aqui carrega chave, endpoint interno ou configuração de provedor.

export type AiProviderId = "nvidia" | "ollama";
export type AiSource = AiProviderId | "deterministic";

export type NarrationSuggestionInput = {
  campaignTitle: string;
  campaignDescription?: string | undefined;
  tone?: string | undefined;
  masterDirection?: string | undefined;
  recentEvents?: Array<{
    eventType: string;
    actorName: string;
    title?: string | null;
    content: string;
  }>;
  members?: Array<{ name: string; classId: string; level: number; role: string }>;
};

export type NarrationSuggestion = {
  text: string;
  source: AiSource;
  providerLabel: string;
  isFallback: boolean;
  notice: string;
};

export type AiProviderRequest = {
  systemPrompt: string;
  userPrompt: string;
  maxOutputChars: number;
};

export interface AiProvider {
  readonly id: AiProviderId;
  readonly label: string;
  readonly configured: boolean;
  generate(request: AiProviderRequest): Promise<string>;
}
