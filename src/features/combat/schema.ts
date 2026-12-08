// Validação de entradas do combate 1v1 consolidado.
import { z } from "zod";

export const combatActionKinds = ["attack", "heal", "flee"] as const;
export type CombatActionKind = (typeof combatActionKinds)[number];

export const combatLobbySchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
});

export const combatStateSchema = z.object({
  combat_id: z.string().uuid("Combate inválido."),
});

export const startCombatSchema = z
  .object({
    character_id: z.string().uuid("Personagem inválido."),
    opponent_character_id: z.string().uuid("Oponente inválido."),
    // Apenas conferência opcional: o banco usa a posição real dos personagens.
    location_id: z.string().trim().min(1, "Localização inválida.").nullable().optional(),
  })
  .refine((data) => data.character_id !== data.opponent_character_id, {
    message: "Não é possível combater contra si mesmo.",
    path: ["opponent_character_id"],
  });

export type StartCombatInput = z.infer<typeof startCombatSchema>;

export const executeCombatActionSchema = z
  .object({
    combat_id: z.string().uuid("Combate inválido."),
    character_id: z.string().uuid("Personagem inválido."),
    action_type: z.enum(combatActionKinds),
    target_character_id: z.string().uuid().nullable().optional(),
    expected_version: z.number().int().positive().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.action_type === "attack" &&
      data.target_character_id &&
      data.target_character_id === data.character_id
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Ataque só pode mirar o oponente.",
        path: ["target_character_id"],
      });
    }
    if (
      data.action_type === "heal" &&
      data.target_character_id &&
      data.target_character_id !== data.character_id
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Cura só pode mirar o próprio personagem.",
        path: ["target_character_id"],
      });
    }
    if (
      data.action_type === "flee" &&
      data.target_character_id &&
      data.target_character_id !== data.character_id
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Fuga não aceita alvo.",
        path: ["target_character_id"],
      });
    }
  });

export type ExecuteCombatActionInput = z.infer<typeof executeCombatActionSchema>;

export const startMonsterCombatSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  monster_id: z.string().trim().min(3, "Monstro inválido.").max(60),
});
export type StartMonsterCombatInput = z.infer<typeof startMonsterCombatSchema>;
