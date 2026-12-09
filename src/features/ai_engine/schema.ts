import { z } from "zod";

export const suggestCampaignNarrationSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  character_id: z.string().uuid("Personagem inválido."),
  direction: z.string().trim().max(1000).optional(),
});

export type SuggestCampaignNarrationInput = z.infer<typeof suggestCampaignNarrationSchema>;

// Entradas de geração da sala unificada. Limites curtos de propósito: são
// nomes/descrições de local, não documentos. Nenhum schema aceita chave de
// jogador — o vínculo de chave pessoal está desativado (docs/AI_PLAYER_KEYS.md).
const locationName = z.string().trim().min(1, "Local inválido.").max(120);

export const generateMapArtSchema = z.object({
  locationName,
  locationKind: z.string().trim().min(1, "Tipo de local inválido.").max(60),
  description: z.string().trim().max(500).optional(),
  direction: z.string().trim().max(300).optional(),
});

export const generateStoryHookSchema = z.object({
  locationName,
  direction: z.string().trim().max(500).optional(),
});

export const generateEnemyConceptSchema = z.object({
  locationName,
  level: z.number().int().min(1).max(100).optional(),
});

export type GenerateMapArtInput = z.infer<typeof generateMapArtSchema>;
export type GenerateStoryHookInput = z.infer<typeof generateStoryHookSchema>;
export type GenerateEnemyConceptInput = z.infer<typeof generateEnemyConceptSchema>;
