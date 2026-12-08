// Server functions do chat local e presença consolidados.
// O cliente nunca é autoridade: dono, local real, membresia, limites e status
// são validados nas RPCs SECURITY DEFINER de
// docs/sql/0008_eldoria_chat_presence_consolidation.sql.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { type CharacterPresence, type ChatMessageView, type LocalChatState } from "./database";
import {
  getCharacterPresenceSchema,
  getChatMessagesSchema,
  joinLocalChatSchema,
  leaveLocalChatSchema,
  presenceStatuses,
  sendChatMessageSchema,
  updateCharacterPresenceSchema,
} from "./schema";
import { derivePresenceStatus } from "./rules";

export type PresenceError = { ok: false; kind: "error"; reason: string };
export type LocalChatResult =
  { ok: true; kind: "local_chat"; state: LocalChatState } | PresenceError;
export type SendMessageResult =
  { ok: true; kind: "message_sent"; message: ChatMessageView } | PresenceError;
export type MessagesResult =
  { ok: true; kind: "messages_list"; messages: ChatMessageView[] } | PresenceError;
export type PresenceResult =
  { ok: true; kind: "presence_updated"; presence: CharacterPresence } | PresenceError;

type RpcError = { message?: string; code?: string } | null;

const knownRpcMessages = [
  "Sessão necessária",
  "Personagem obrigatório",
  "Este personagem não está disponível na sua conta",
  "Local atual desconhecido",
  "Você não é membro deste canal",
  "Você não está mais neste local",
  "A mensagem deve ter entre 1 e 500 caracteres",
  "Muitas mensagens em pouco tempo; aguarde um instante",
  "Status inválido",
];

function rpcErrorReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  if (
    error?.code === "PGRST202" ||
    message?.includes("Could not find the function") ||
    message?.includes("join_local_chat") ||
    message?.includes("leave_local_chat") ||
    message?.includes("get_chat_messages") ||
    message?.includes("location_id") ||
    message?.includes("last_seen_at") ||
    message?.includes("schema cache")
  ) {
    return "O chat local consolidado ainda não foi aplicado no banco. Aplique docs/sql/0008_eldoria_chat_presence_consolidation.sql pelo Lovable/SQL editor.";
  }
  if (message && knownRpcMessages.some((known) => message.startsWith(known))) return message;
  if (error) console.error("Erro de RPC de chat/presença", error);
  return fallback;
}

/**
 * Descobre/cria/entra no canal da localização atual, registra heartbeat e
 * devolve histórico + presentes. Idempotente; o polling da UI é o heartbeat.
 */
export const joinLocalChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(joinLocalChatSchema)
  .handler(async ({ data, context }): Promise<LocalChatResult> => {
    const presence = context.supabase;
    const result = await callRpc(presence, "join_local_chat", {
      p_character_id: data.character_id,
      p_limit: data.limit ?? 50,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível entrar no canal local."),
      };
    }
    return { ok: true, kind: "local_chat", state: result.data };
  });

export const leaveLocalChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(leaveLocalChatSchema)
  .handler(async ({ data, context }): Promise<PresenceResult> => {
    const presence = context.supabase;
    const result = await callRpc(presence, "leave_local_chat", {
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível atualizar a presença."),
      };
    }
    return { ok: true, kind: "presence_updated", presence: result.data };
  });

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(sendChatMessageSchema)
  .handler(async ({ data, context }): Promise<SendMessageResult> => {
    const presence = context.supabase;
    const result = await callRpc(presence, "send_chat_message", {
      p_channel_id: data.channel_id,
      p_character_id: data.character_id,
      p_content: data.content,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível enviar a mensagem."),
      };
    }
    return { ok: true, kind: "message_sent", message: result.data };
  });

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getChatMessagesSchema)
  .handler(async ({ data, context }): Promise<MessagesResult> => {
    const presence = context.supabase;
    const result = await callRpc(presence, "get_chat_messages", {
      p_channel_id: data.channel_id,
      p_character_id: data.character_id,
      p_limit: data.limit ?? 50,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível carregar as mensagens."),
      };
    }
    return { ok: true, kind: "messages_list", messages: result.data };
  });

export const updateCharacterPresence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(updateCharacterPresenceSchema)
  .handler(async ({ data, context }): Promise<PresenceResult> => {
    const presence = context.supabase;
    // Local/combate informados pelo cliente são ignorados pela RPC.
    const result = await callRpc(presence, "update_character_presence", {
      p_character_id: data.character_id,
      p_location_id: null,
      p_combat_id: null,
      p_status: data.status,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível atualizar a presença."),
      };
    }
    return { ok: true, kind: "presence_updated", presence: result.data };
  });

export const getCharacterPresence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getCharacterPresenceSchema)
  .handler(async ({ data, context }): Promise<PresenceResult> => {
    const presence = context.supabase;
    const [ownership, presenceRow] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .maybeSingle(),
      presence
        .from("character_presence")
        .select("*")
        .eq("character_id", data.character_id)
        .maybeSingle(),
    ]);

    if (ownership.error || !ownership.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (presenceRow.error) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(presenceRow.error, "Não foi possível carregar a presença."),
      };
    }
    if (!presenceRow.data) {
      const now = new Date().toISOString();
      return {
        ok: true,
        kind: "presence_updated",
        presence: {
          character_id: data.character_id,
          location_id: null,
          combat_id: null,
          status: "offline",
          updated_at: now,
          last_seen_at: now,
        },
      };
    }

    const row = presenceRow.data;
    const status = (presenceStatuses as readonly string[]).includes(row.status)
      ? derivePresenceStatus(row.status, row.last_seen_at)
      : "offline";
    return {
      ok: true,
      kind: "presence_updated",
      presence: { ...row, status },
    };
  });
