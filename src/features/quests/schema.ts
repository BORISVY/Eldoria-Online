// Validação de entradas de missões determinísticas.
import { z } from "zod";

export const questObjectiveTypes = ["defeat_monster", "visit_location", "deliver_item"] as const;
export const questStatuses = ["available", "active", "completed", "claimed", "abandoned"] as const;

export const getQuestsSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
});

export const questActionSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  quest_id: z
    .string()
    .trim()
    .min(3, "Missão inválida.")
    .max(60, "Missão inválida.")
    .regex(/^[a-z0-9-]+$/, "Missão inválida."),
});
export type QuestActionInput = z.infer<typeof questActionSchema>;
