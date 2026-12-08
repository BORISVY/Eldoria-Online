// Caso de uso inicial da Eldoria AI Engine: sugestão de narração para o
// mestre humano revisar. Esta função nunca publica nem altera estado do jogo.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadAiEngineConfig } from "./config.server";
import { suggestNarration } from "./engine.server";
import { checkAiRateLimit } from "./rate-limit.server";
import { suggestCampaignNarrationSchema } from "./schema";
import type { NarrationSuggestion } from "./types";

export type CampaignNarrationSuggestionResult =
  | { ok: true; kind: "narration_suggestion"; suggestion: NarrationSuggestion }
  | { ok: false; kind: "error"; reason: string };

function toneFromRules(rules: unknown): string | undefined {
  if (!rules || typeof rules !== "object" || !("tone" in rules)) return undefined;
  const tone = (rules as { tone?: unknown }).tone;
  return typeof tone === "string" && tone.trim() ? tone : undefined;
}

export const suggestCampaignNarration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(suggestCampaignNarrationSchema)
  .handler(async ({ data, context }): Promise<CampaignNarrationSuggestionResult> => {
    const result = await callRpc(context.supabase, "get_campaign", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar a campanha." };
    }

    const detail = result.data;
    if (detail.campaign.my_role !== "master" || detail.campaign.my_status !== "active") {
      return {
        ok: false,
        kind: "error",
        reason: "Somente o mestre humano ativo pode pedir sugestão de narração.",
      };
    }
    if (detail.campaign.status === "completed") {
      return { ok: false, kind: "error", reason: "Esta campanha já foi concluída." };
    }

    const config = loadAiEngineConfig();
    const limit = checkAiRateLimit(
      `${context.userId}:${data.campaign_id}`,
      config.rateLimitMax,
      config.rateLimitWindowMs,
    );
    if (!limit.allowed) {
      const minutes = Math.max(1, Math.ceil(limit.retryAfterMs / 60000));
      return {
        ok: false,
        kind: "error",
        reason: `Muitas sugestões em pouco tempo. Aguarde cerca de ${minutes} minuto(s).`,
      };
    }

    const suggestion = await suggestNarration(
      {
        campaignTitle: detail.campaign.title,
        campaignDescription: detail.campaign.description,
        tone: toneFromRules(detail.campaign.rules),
        masterDirection: data.direction,
        recentEvents: detail.events.slice(-8).map((event) => ({
          eventType: event.event_type,
          actorName: event.actor_name,
          title: event.title,
          content: event.content,
        })),
        members: detail.members
          .filter((member) => member.status === "active")
          .map((member) => ({
            name: member.character_name,
            classId: member.class_id,
            level: member.level,
            role: member.role,
          })),
      },
      { config },
    );

    return { ok: true, kind: "narration_suggestion", suggestion };
  });
