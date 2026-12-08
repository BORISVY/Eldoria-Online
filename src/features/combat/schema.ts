// Validação de entradas de combate (Fase 06 — Combate).
import { z } from "zod";

export const combatActionKinds = ["attack", "heal", "flee", "item"] as const;

export const combatActionEnum = {
  attack: "attack",
  heal: "heal",
  flee: "flee",
  item: "item",
} as const;

export const startCombatSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  opponent_character_id: z.string().uuid("Oponente inválido."),
  location_id: z.string().trim().min(1, "Localização inválida."),
});

export type StartCombatInput = z.infer<typeof startCombatSchema>;

export const executeCombatActionSchema = z.object({
  combat_id: z.string().uuid("Combate inválido."),
  character_id: z.string().uuid("Personagem inválido."),
  action_type: z.enum(combatActionEnum),
  target_character_id: z.string().uuid().nullable().optional(),
});

export type ExecuteCombatActionInput = z.infer<typeof executeCombatActionSchema>;
