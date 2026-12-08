// Validação de entradas de chat local e presença.
import { z } from "zod";

export const chatChannelTypes = ["private", "group", "combat", "location"] as const;
export const presenceStatuses = ["online", "idle", "offline", "in_combat"] as const;

export const joinLocalChatSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  limit: z.number().int().min(1).max(100).default(50).optional(),
});
export type JoinLocalChatInput = z.infer<typeof joinLocalChatSchema>;

export const leaveLocalChatSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
});

export const getChatMessagesSchema = z.object({
  channel_id: z.string().uuid("Canal inválido."),
  character_id: z.string().uuid("Personagem inválido."),
  limit: z.number().int().min(1).max(100).default(50).optional(),
});

export const sendChatMessageSchema = z.object({
  channel_id: z.string().uuid("Canal inválido."),
  character_id: z.string().uuid("Personagem inválido."),
  content: z.string().trim().min(1, "Mensagem vazia.").max(500, "Mensagem muito longa."),
});
export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;

// location_id/combat_id permanecem aceitos por compatibilidade, mas o backend
// os ignora e deriva local/combate das tabelas autoritativas.
export const updateCharacterPresenceSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  location_id: z.string().nullable().optional(),
  combat_id: z.string().uuid().nullable().optional(),
  status: z.enum(presenceStatuses),
});
export type UpdateCharacterPresenceInput = z.infer<typeof updateCharacterPresenceSchema>;

export const getCharacterPresenceSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
});
