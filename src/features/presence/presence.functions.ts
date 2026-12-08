// Server functions para presença em tempo real (Fase 08 — Presença em tempo real).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { presenceClient } from "./database";
import { sendChatMessageSchema, updateCharacterPresenceSchema } from "./schema";
import { authorizeSendMessage, authorizeUpdatePresence } from "./rules";
import { z } from "zod";

export type PresenceResult =
  | {
      ok: true;
      kind: "message_sent";
      message: {
        id: string;
        channel_id: string;
        character_id: string;
        content: string;
        created_at: string;
      };
    }
  | {
      ok: true;
      kind: "presence_updated";
      presence: {
        character_id: string;
        location_id: string | null;
        combat_id: string | null;
        status: string;
        updated_at: string;
      };
    }
  | { ok: false; kind: "error"; reason: string };

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(sendChatMessageSchema)
  .handler(async ({ data, context }) => {
    const presence = presenceClient(context.supabase as unknown);

    const [character, channelMember] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      presence
        .from("chat_channel_members")
        .select("*")
        .eq("channel_id", data.channel_id)
        .eq("character_id", data.character_id)
        .single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }

    const authorized = authorizeSendMessage({
      isMember: !channelMember.error && !!channelMember.data,
      characterOwnsMessage: true,
      contentLength: data.content.length,
    });
    if (!authorized.ok) {
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await presence.rpc("send_chat_message", {
      p_channel_id: data.channel_id,
      p_character_id: data.character_id,
      p_content: data.content,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível enviar a mensagem.",
      };
    }

    return {
      ok: true,
      kind: "message_sent",
      message: {
        id: result.data.id,
        channel_id: result.data.channel_id,
        character_id: result.data.character_id,
        content: result.data.content,
        created_at: result.data.created_at,
      },
    };
  });

export const updateCharacterPresence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(updateCharacterPresenceSchema)
  .handler(async ({ data, context }) => {
    const presence = presenceClient(context.supabase as unknown);

    const character = await context.supabase
      .from("characters")
      .select("id,owner_id")
      .eq("id", data.character_id)
      .eq("owner_id", context.userId)
      .single();

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }

    const authorized = authorizeUpdatePresence({
      characterOwnsPresence: true,
      statusValid: ["online", "idle", "offline", "in_combat"].includes(data.status),
    });
    if (!authorized.ok) {
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await presence.rpc("update_character_presence", {
      p_character_id: data.character_id,
      p_location_id: data.location_id ?? null,
      p_combat_id: data.combat_id ?? null,
      p_status: data.status,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível atualizar a presença.",
      };
    }

    return {
      ok: true,
      kind: "presence_updated",
      presence: {
        character_id: result.data.character_id,
        location_id: result.data.location_id,
        combat_id: result.data.combat_id,
        status: result.data.status,
        updated_at: result.data.updated_at,
      },
    };
  });

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      channel_id: z.string().uuid("Canal inválido."),
      limit: z.number().int().min(1).max(100).default(50).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const presence = presenceClient(context.supabase as unknown);

    // Encontra o character_id do usuário autenticado.
    const { data: userChars, error: charError } = await context.supabase
      .from("characters")
      .select("id")
      .eq("owner_id", context.userId)
      .limit(1);

    const characterId: string = userChars?.[0]?.id ?? "";
    if (!characterId) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }

    // Verifica se o personagem é membro do canal.
    const { data: member, error: memberError } = await presence
      .from("chat_channel_members")
      .select("*")
      .eq("channel_id", data.channel_id)
      .eq("character_id", characterId)
      .maybeSingle();

    if (memberError || !member) {
      return { ok: false, kind: "error", reason: "Você não é membro deste canal." };
    }

    const { data: messages, error: messagesError } = await presence
      .from("chat_messages")
      .select("*")
      .eq("channel_id", data.channel_id)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);

    if (messagesError) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar as mensagens." };
    }

    return {
      ok: true,
      kind: "messages_list",
      messages: (messages ?? []).map((m) => ({
        id: m.id,
        channel_id: m.channel_id,
        character_id: m.character_id,
        content: m.content,
        created_at: m.created_at,
      })),
    };
  });

export const getCharacterPresence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      character_id: z.string().uuid("Personagem inválido."),
    }),
  )
  .handler(async ({ data, context }) => {
    const presence = presenceClient(context.supabase as unknown);

    const [ownership, presenceRow] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      presence
        .from("character_presence")
        .select("*")
        .eq("character_id", data.character_id)
        .single(),
    ]);

    if (ownership.error || !ownership.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (presenceRow.error) {
      // Ainda não tem presença registrada: retorna offline sem criar.
      return {
        ok: true,
        kind: "presence_updated",
        presence: {
          character_id: data.character_id,
          location_id: null,
          combat_id: null,
          status: "offline",
          updated_at: new Date().toISOString(),
        },
      };
    }

    return {
      ok: true,
      kind: "presence_updated",
      presence: {
        character_id: presenceRow.data.character_id,
        location_id: presenceRow.data.location_id,
        combat_id: presenceRow.data.combat_id,
        status: presenceRow.data.status,
        updated_at: presenceRow.data.updated_at,
      },
    };
  });
