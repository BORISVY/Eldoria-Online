// Server functions do combate 1v1 consolidado.
// O cliente nunca é autoridade: dono, local, turno, alvo, HP e vencedor são
// validados nas RPCs SECURITY DEFINER de docs/sql/0007_eldoria_combat_consolidation.sql.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  type Combat,
  type CombatAction,
  type CombatLobby,
  type CombatStatePayload,
} from "./database";
import {
  combatLobbySchema,
  combatStateSchema,
  executeCombatActionSchema,
  startCombatSchema,
  startMonsterCombatSchema,
} from "./schema";

export type CombatError = { ok: false; kind: "error"; reason: string };
export type CombatLobbyResult =
  { ok: true; kind: "combat_lobby"; lobby: CombatLobby } | CombatError;
export type CombatStateResult =
  { ok: true; kind: "combat_state"; state: CombatStatePayload } | CombatError;
export type StartCombatResult =
  | { ok: true; kind: "combat_started"; combat: Combat; state: CombatStatePayload | null }
  | CombatError;
export type ExecuteCombatActionResult =
  | { ok: true; kind: "action_executed"; action: CombatAction; state: CombatStatePayload | null }
  | CombatError;

type RpcError = { message?: string; code?: string } | null;

const knownRpcMessages = [
  "Sessão necessária",
  "Este personagem não está disponível na sua conta",
  "Oponente não encontrado",
  "Escolha um oponente de outra conta",
  "Não é possível combater contra si mesmo",
  "Personagem e oponente são obrigatórios",
  "Um dos personagens ainda não está posicionado no mundo",
  "O oponente não está no mesmo local",
  "O local informado não corresponde à posição real do personagem",
  "Um dos personagens já está em um combate ativo",
  "Combate não encontrado",
  "Este combate já foi finalizado",
  "O estado do combate mudou; atualize e tente novamente",
  "Este combate não é um duelo 1v1 válido",
  "Personagem não pode agir neste combate",
  "Oponente não pode continuar neste combate",
  "Ataque só pode mirar o oponente",
  "Cura só pode mirar o próprio personagem",
  "Fuga não aceita alvo",
  "Tipo de ação inválido",
  "Personagem e monstro são obrigatórios",
  "Monstro não encontrado",
  "Este monstro não está neste local",
  "Este personagem já está em um combate ativo",
  "Este personagem ainda não está posicionado no mundo",
];

function rpcErrorReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  if (
    error?.code === "PGRST202" ||
    message?.includes("Could not find the function") ||
    message?.includes("function public.get_combat") ||
    message?.includes("current_turn_character_id") ||
    message?.includes("max_hp") ||
    message?.includes("schema cache")
  ) {
    return "Atributos/progressão/monstros ainda não foram aplicados no banco. Aplique docs/sql/0010_eldoria_attributes_progression_monsters.sql pelo Lovable/SQL editor.";
  }
  if (message && knownRpcMessages.some((known) => message.startsWith(known))) return message;
  if (message?.startsWith("Não é o turno de ") || message?.includes("já está com a vida cheia")) {
    return message;
  }
  if (error) console.error("Erro de RPC de combate", error);
  return fallback;
}

async function fetchState(
  client: SupabaseClient<Database>,
  combatId: string,
): Promise<CombatStatePayload | null> {
  const result = await callRpc(client, "get_combat_state", { p_combat_id: combatId });
  return result.error ? null : result.data;
}

export const getCombatLobby = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(combatLobbySchema)
  .handler(async ({ data, context }): Promise<CombatLobbyResult> => {
    const combat = context.supabase;
    const result = await callRpc(combat, "get_combat_lobby", {
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível carregar a arena de combate."),
      };
    }
    return { ok: true, kind: "combat_lobby", lobby: result.data };
  });

export const startCombat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(startCombatSchema)
  .handler(async ({ data, context }): Promise<StartCombatResult> => {
    const combat = context.supabase;
    // Não consultamos o oponente em `characters`: a RLS só expõe personagens
    // próprios. Existência/local/dono são validados dentro da RPC.
    const result = await callRpc(combat, "start_combat", {
      p_character_id: data.character_id,
      p_opponent_character_id: data.opponent_character_id,
      p_location_id: data.location_id ?? null,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível iniciar o combate."),
      };
    }
    return {
      ok: true,
      kind: "combat_started",
      combat: result.data,
      state: await fetchState(combat, result.data.id),
    };
  });

export const startMonsterCombat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(startMonsterCombatSchema)
  .handler(async ({ data, context }): Promise<StartCombatResult> => {
    const combat = context.supabase;
    const result = await callRpc(combat, "start_monster_combat", {
      p_character_id: data.character_id,
      p_monster_id: data.monster_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível iniciar o combate PvE."),
      };
    }
    return {
      ok: true,
      kind: "combat_started",
      combat: result.data,
      state: await fetchState(combat, result.data.id),
    };
  });

export const executeCombatAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(executeCombatActionSchema)
  .handler(async ({ data, context }): Promise<ExecuteCombatActionResult> => {
    const combat = context.supabase;
    const result = await callRpc(combat, "execute_combat_action", {
      p_combat_id: data.combat_id,
      p_character_id: data.character_id,
      p_action_type: data.action_type,
      p_target_character_id: data.target_character_id ?? null,
      p_expected_version: data.expected_version ?? null,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível executar a ação."),
      };
    }
    return {
      ok: true,
      kind: "action_executed",
      action: result.data,
      state: await fetchState(combat, data.combat_id),
    };
  });

export const getCombatState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(combatStateSchema)
  .handler(async ({ data, context }): Promise<CombatStateResult> => {
    const combat = context.supabase;
    const result = await callRpc(combat, "get_combat_state", {
      p_combat_id: data.combat_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Combate não encontrado."),
      };
    }
    return { ok: true, kind: "combat_state", state: result.data };
  });
