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

// --- Geração para a sala unificada (mapa / história / inimigo) ---
// Contratos estáveis consumidos pela UI. Somente booleanos/texto/imagem
// rotulados pela origem; nunca chave, endpoint interno ou corpo bruto.

export type AiSettingsStatus = {
  aiEnabled: boolean;
  nvidiaTextConfigured: boolean;
  ollamaTextConfigured: boolean;
  nvidiaImageConfigured: boolean;
  ollamaImageConfigured: boolean;
  playerKeyLinking: {
    /** Sempre false nesta etapa: não há vault criptografado por jogador. */
    available: false;
    reason: string;
  };
};

export type MapArtInput = {
  locationName: string;
  locationKind: string;
  description?: string | undefined;
  direction?: string | undefined;
};

export type MapArtResult =
  | {
      source: "nvidia" | "ollama";
      isFallback: false;
      /** JPEG/PNG em data URL, tamanho limitado no servidor. */
      imageDataUrl: string;
      seed: number;
      prompt: string;
      notice: string;
    }
  | {
      source: "deterministic";
      isFallback: true;
      /** Seed estável para a UI desenhar o SVG estilizado do mapa. */
      seed: number;
      prompt: string;
      notice: string;
    };

export type StoryHookInput = {
  locationName: string;
  direction?: string | undefined;
};

export type EnemyConceptInput = {
  locationName: string;
  level?: number | undefined;
};

/** Conceito/sugestão textual. Nunca altera estado nem mecânicas do jogo. */
export type GenerationConcept = {
  text: string;
  source: AiSource;
  providerLabel: string;
  isFallback: boolean;
  notice: string;
};
