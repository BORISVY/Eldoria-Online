// Server functions autenticadas de geração da sala unificada.
// Contrato para a UI: getAiSettingsStatus, generateMapArt,
// generateStoryHook e generateEnemyConcept. Nenhuma delas aceita, pede ou
// guarda chave de jogador (docs/AI_PLAYER_KEYS.md); a geração usa somente
// secrets do host ou o fallback determinístico rotulado.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadAiEngineConfig, type AiEngineConfig } from "./config.server";
import {
  generateEnemyConcept as generateEnemyConceptImpl,
  generateMapArt as generateMapArtImpl,
  generateStoryHook as generateStoryHookImpl,
  getAiSettingsStatus as getAiSettingsStatusImpl,
} from "./generation.server";
import { checkAiRateLimit } from "./rate-limit.server";
import {
  generateEnemyConceptSchema,
  generateMapArtSchema,
  generateStoryHookSchema,
} from "./schema";
import type { AiSettingsStatus, GenerationConcept, MapArtResult } from "./types";

export type AiSettingsStatusResult = { ok: true; status: AiSettingsStatus };

export type GenerateMapArtResult =
  | { ok: true; kind: "map_art"; result: MapArtResult }
  | { ok: false; kind: "error"; reason: string };

export type GenerateConceptResult =
  | { ok: true; kind: "story_hook" | "enemy_concept"; result: GenerationConcept }
  | { ok: false; kind: "error"; reason: string };

function rateLimitReason(userId: string, kind: string, config: AiEngineConfig): string | null {
  const limit = checkAiRateLimit(
    `${userId}:generation:${kind}`,
    config.rateLimitMax,
    config.rateLimitWindowMs,
  );
  if (limit.allowed) return null;
  const minutes = Math.max(1, Math.ceil(limit.retryAfterMs / 60000));
  return `Muitas gerações em pouco tempo. Aguarde cerca de ${minutes} minuto(s).`;
}

export const getAiSettingsStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<AiSettingsStatusResult> => {
    // Somente booleanos + motivo do vínculo desativado. Nunca chave/endpoint.
    return { ok: true, status: getAiSettingsStatusImpl(loadAiEngineConfig()) };
  });

export const generateMapArt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateMapArtSchema)
  .handler(async ({ data, context }): Promise<GenerateMapArtResult> => {
    const config = loadAiEngineConfig();
    const reason = rateLimitReason(context.userId, "map_art", config);
    if (reason) return { ok: false, kind: "error", reason };
    const result = await generateMapArtImpl(data, { config });
    return { ok: true, kind: "map_art", result };
  });

export const generateStoryHook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateStoryHookSchema)
  .handler(async ({ data, context }): Promise<GenerateConceptResult> => {
    const config = loadAiEngineConfig();
    const reason = rateLimitReason(context.userId, "story_hook", config);
    if (reason) return { ok: false, kind: "error", reason };
    const result = await generateStoryHookImpl(data, { config });
    return { ok: true, kind: "story_hook", result };
  });

export const generateEnemyConcept = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateEnemyConceptSchema)
  .handler(async ({ data, context }): Promise<GenerateConceptResult> => {
    const config = loadAiEngineConfig();
    const reason = rateLimitReason(context.userId, "enemy_concept", config);
    if (reason) return { ok: false, kind: "error", reason };
    const result = await generateEnemyConceptImpl(data, { config });
    return { ok: true, kind: "enemy_concept", result };
  });
