// Validação de entradas de presença (Fase 08 — Presença em tempo real).
import { z } from "zod";

export const chatChannelTypes = ["private", "group", "combat"] as const;

export const sendChatMessageSchema = z.object({
  channel_id: z.string().uuid("Canal inválido."),
  character_id: z.string().uuid("Personagem inválido."),
  content: z.string().trim().min(1, "Mensagem vazia.").max(500, "Mensagem muito longa."),
});

export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;

export const updateCharacterPresenceSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  location_id: z.string().nullable().optional(),
  combat_id: z.string().uuid().nullable().optional(),
  status: z.enum(["online", "idle", "offline", "in_combat"]),
});

export type UpdateCharacterPresenceInput = z.infer<typeof updateCharacterPresenceSchema>;
