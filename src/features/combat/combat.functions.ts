// Server functions para o combate de Eldoria (Fase 06 — Combate).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { combatClient } from "./database";
import { startCombatSchema, executeCombatActionSchema } from "./schema";
import { z } from "zod";

export type CombatResult =
  | {
      ok: true;
      kind: "combat_started";
      combat: { id: string; location_id: string; status: string };
    }
  | {
      ok: true;
      kind: "action_executed";
      action: { id: string; action_type: string; damage: number; healed: number };
    }
  | {
      ok: true;
      kind: "combat_state";
      combat: { id: string; status: string; winner_character_id: string | null };
    }
  | { ok: false; kind: "error"; reason: string };

export const startCombat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(startCombatSchema)
  .handler(async ({ data, context }) => {
    const combat = combatClient(context.supabase as unknown);

    const [character, opponent] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,name,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      context.supabase
        .from("characters")
        .select("id,name")
        .eq("id", data.opponent_character_id)
        .single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (opponent.error || !opponent.data) {
      return { ok: false, kind: "error", reason: "O oponente não existe." };
    }
    if (data.character_id === data.opponent_character_id) {
      return { ok: false, kind: "error", reason: "Não é possível combater contra si mesmo." };
    }

    const result = await combat.rpc("start_combat", {
      p_character_id: data.character_id,
      p_opponent_character_id: data.opponent_character_id,
      p_location_id: data.location_id,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível iniciar o combate.",
      };
    }

    return {
      ok: true,
      kind: "combat_started",
      combat: {
        id: result.data.id,
        location_id: result.data.location_id,
        status: result.data.status,
      },
    };
  });

export const executeCombatAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(executeCombatActionSchema)
  .handler(async ({ data, context }) => {
    const combat = combatClient(context.supabase as unknown);

    const [character, combatRow] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,name,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      combat.from("combats").select("id,status").eq("id", data.combat_id).single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (combatRow.error || !combatRow.data) {
      return { ok: false, kind: "error", reason: "Combate não encontrado." };
    }
    if (combatRow.data.status !== "active") {
      return { ok: false, kind: "error", reason: "Este combate já foi finalizado." };
    }

    const result = await combat.rpc("execute_combat_action", {
      p_combat_id: data.combat_id,
      p_character_id: data.character_id,
      p_action_type: data.action_type,
      p_target_character_id: data.target_character_id ?? null,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível executar a ação.",
      };
    }

    return {
      ok: true,
      kind: "action_executed",
      action: {
        id: result.data.id,
        action_type: result.data.action_type,
        damage: result.data.damage,
        healed: result.data.healed,
      },
    };
  });

export const getCombatState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      combat_id: z.string().uuid("Combate inválido."),
    }),
  )
  .handler(async ({ data, context }) => {
    const combat = combatClient(context.supabase as unknown);

    const [combats, participants, actions, logs] = await Promise.all([
      combat.from("combats").select("*").eq("id", data.combat_id).single(),
      combat
        .from("combat_participants")
        .select("*")
        .eq("combat_id", data.combat_id)
        .order("initiative", { ascending: false }),
      combat
        .from("combat_actions")
        .select("*")
        .eq("combat_id", data.combat_id)
        .order("created_at", { ascending: true }),
      combat
        .from("combat_log")
        .select("*")
        .eq("combat_id", data.combat_id)
        .order("created_at", { ascending: true }),
    ]);

    if (combats.error || !combats.data) {
      return { ok: false, kind: "error", reason: "Combate não encontrado." };
    }

    return {
      ok: true,
      kind: "combat_state",
      combat: {
        id: combats.data.id,
        status: combats.data.status,
        winner_character_id: combats.data.winner_character_id,
      },
    };
  });
