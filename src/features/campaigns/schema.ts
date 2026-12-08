// Validação de entradas de campanhas independentes com mestre humano.
import { z } from "zod";

export const campaignVisibilities = ["private", "public"] as const;
export const campaignJoinPolicies = ["approval", "open"] as const;
export const campaignStatuses = ["open", "active", "paused", "completed"] as const;
export const campaignEventTypes = ["narration", "action"] as const;

export const campaignRulesSchema = z
  .object({
    version: z.literal(1),
    allow_player_actions: z.boolean().default(true),
    tone: z.string().trim().max(80).optional(),
  })
  .strict();

export const createCampaignSchema = z
  .object({
    character_id: z.string().uuid("Personagem inválido."),
    title: z.string().trim().min(3, "Use pelo menos 3 caracteres.").max(80),
    description: z.string().trim().max(1000).default(""),
    visibility: z.enum(campaignVisibilities).default("private"),
    join_policy: z.enum(campaignJoinPolicies).default("approval"),
    max_players: z.number().int().min(2).max(12).default(8),
    rules: campaignRulesSchema.default({ version: 1, allow_player_actions: true }),
  })
  .refine((data) => data.visibility === "public" || data.join_policy === "approval", {
    message: "Campanha privada exige aprovação ou convite.",
    path: ["join_policy"],
  });
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export const listCampaignsSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
});

export const getCampaignSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  character_id: z.string().uuid("Personagem inválido."),
});

export const requestJoinCampaignSchema = getCampaignSchema;

export const searchCampaignInviteCandidatesSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  master_character_id: z.string().uuid("Personagem inválido."),
  query: z.string().trim().min(2, "Digite pelo menos 2 letras.").max(40),
});

export const inviteCampaignMemberSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  master_character_id: z.string().uuid("Personagem inválido."),
  character_id: z.string().uuid("Personagem convidado inválido."),
});

export const respondCampaignInviteSchema = getCampaignSchema.extend({
  accept: z.boolean(),
});

export const reviewCampaignMemberSchema = inviteCampaignMemberSchema.extend({
  approve: z.boolean(),
});

export const removeCampaignMemberSchema = inviteCampaignMemberSchema;
export const leaveCampaignSchema = getCampaignSchema;

export const setCampaignStatusSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  master_character_id: z.string().uuid("Personagem inválido."),
  status: z.enum(campaignStatuses),
});

export const publishCampaignEventSchema = z.object({
  campaign_id: z.string().uuid("Campanha inválida."),
  character_id: z.string().uuid("Personagem inválido."),
  event_type: z.enum(campaignEventTypes),
  title: z.string().trim().max(120).nullable().optional(),
  content: z.string().trim().min(1, "Escreva um texto.").max(4000),
});
export type PublishCampaignEventInput = z.infer<typeof publishCampaignEventSchema>;
