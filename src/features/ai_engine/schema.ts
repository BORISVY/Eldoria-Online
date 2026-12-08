import { z } from "zod";

export const suggestCampaignNarrationSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  character_id: z.string().uuid("Personagem inválido."),
  direction: z.string().trim().max(1000).optional(),
});

export type SuggestCampaignNarrationInput = z.infer<typeof suggestCampaignNarrationSchema>;
