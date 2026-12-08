// Server functions de missões determinísticas. O cliente nunca informa
// progresso: dono, nível, local, conclusão e recompensa são validados nas
// RPCs SECURITY DEFINER e triggers do SQL 0012.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { QuestClaim, QuestList, QuestView } from "./database";
import { getQuestsSchema, questActionSchema } from "./schema";

export type QuestError = { ok: false; kind: "error"; reason: string };
export type QuestListResult = { ok: true; kind: "quest_list"; list: QuestList } | QuestError;
export type QuestViewResult = { ok: true; kind: "quest"; quest: QuestView } | QuestError;
export type QuestClaimResult = { ok: true; kind: "quest_claim"; claim: QuestClaim } | QuestError;

type RpcError = { message?: string; code?: string } | null;

const knownRpcMessages = [
  "Sessão necessária",
  "Este personagem não está disponível na sua conta",
  "Missão não encontrada",
  "Nível",
  "Você precisa estar no local onde a missão é oferecida",
  "Esta missão já está ativa",
  "Esta missão já foi concluída; resgate a recompensa",
  "Esta missão já foi resgatada",
  "Somente missões ativas podem ser abandonadas",
  "Missão não aceita",
  "Esta recompensa já foi resgatada",
  "Esta missão ainda não foi concluída",
  "Você não tem os itens exigidos para a entrega",
];

function rpcErrorReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  if (message && knownRpcMessages.some((known) => message.startsWith(known))) {
    return message;
  }
  if (
    error?.code === "PGRST202" ||
    message?.includes("Could not find the function") ||
    message?.includes("quest") ||
    message?.includes("schema cache")
  ) {
    return "As missões ainda não foram aplicadas no banco. Aplique docs/sql/0012_eldoria_quests.sql pelo Lovable/SQL editor.";
  }
  if (error) console.error("Erro de RPC de missões", error);
  return fallback;
}

export const getQuests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getQuestsSchema)
  .handler(async ({ data, context }): Promise<QuestListResult> => {
    const result = await callRpc(context.supabase, "get_quests", {
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível carregar as missões."),
      };
    }
    return { ok: true, kind: "quest_list", list: result.data };
  });

export const acceptQuest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(questActionSchema)
  .handler(async ({ data, context }): Promise<QuestViewResult> => {
    const result = await callRpc(context.supabase, "accept_quest", {
      p_character_id: data.character_id,
      p_quest_id: data.quest_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível aceitar a missão."),
      };
    }
    return { ok: true, kind: "quest", quest: result.data };
  });

export const abandonQuest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(questActionSchema)
  .handler(async ({ data, context }): Promise<QuestViewResult> => {
    const result = await callRpc(context.supabase, "abandon_quest", {
      p_character_id: data.character_id,
      p_quest_id: data.quest_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível abandonar a missão."),
      };
    }
    return { ok: true, kind: "quest", quest: result.data };
  });

export const claimQuest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(questActionSchema)
  .handler(async ({ data, context }): Promise<QuestClaimResult> => {
    const result = await callRpc(context.supabase, "claim_quest", {
      p_character_id: data.character_id,
      p_quest_id: data.quest_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível resgatar a recompensa."),
      };
    }
    return { ok: true, kind: "quest_claim", claim: result.data };
  });
