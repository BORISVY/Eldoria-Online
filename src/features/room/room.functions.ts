// Server functions da sala unificada.
// Autoridade no banco: get_room_state / move_room_token
// (docs/sql/0013_eldoria_sala_unificada.sql). Antes do SQL 0013, a sala
// degrada honestamente para o chat local/presença já existentes (0008),
// sem inventar chat global nem posição persistida.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { RoomState } from "./database";
import { defaultTokenPosition } from "./rules";
import { getRoomStateSchema, moveRoomTokenSchema } from "./schema";

export type RoomError = { ok: false; kind: "error"; reason: string };
export type RoomStateResult = { ok: true; kind: "room_state"; state: RoomState } | RoomError;
export type MoveTokenResult = { ok: true; kind: "token_moved"; x: number; y: number } | RoomError;

type RpcError = { message?: string; code?: string } | null;

const DEGRADED_REASON =
  "A sala completa (chat global e tokens persistidos) depende do SQL 0013. " +
  "Por enquanto você está no modo local real: chat e presença do local, sem posição salva.";

function isMissingRoomSchema(error: RpcError): boolean {
  const message = error?.message ?? "";
  return (
    error?.code === "PGRST202" ||
    message.includes("Could not find the function") ||
    message.includes("get_room_state") ||
    message.includes("move_room_token") ||
    message.includes("character_room_positions") ||
    message.includes("schema cache")
  );
}

function knownReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  const known = [
    "Sessão necessária",
    "Este personagem não está disponível na sua conta",
    "Posição fora do mapa",
  ];
  if (message && known.some((item) => message.startsWith(item))) return message;
  if (error) console.error("Erro de RPC da sala", error);
  return fallback;
}

export const getRoomState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getRoomStateSchema)
  .handler(async ({ data, context }): Promise<RoomStateResult> => {
    const supabase = context.supabase;
    const result = await supabase.rpc("get_room_state", {
      p_character_id: data.character_id,
      p_limit: data.limit ?? 50,
    });
    if (!result.error && result.data) {
      const state = result.data as unknown as Omit<RoomState, "degraded">;
      return { ok: true, kind: "room_state", state: { ...state, degraded: false } };
    }
    if (!isMissingRoomSchema(result.error)) {
      return {
        ok: false,
        kind: "error",
        reason: knownReason(result.error, "Não foi possível entrar na sala."),
      };
    }

    // Fallback honesto pré-0013: chat local + presença reais (SQL 0008).
    const local = await supabase.rpc("join_local_chat", {
      p_character_id: data.character_id,
      p_limit: data.limit ?? 50,
    });
    if (local.error || !local.data) {
      return {
        ok: false,
        kind: "error",
        reason: knownReason(local.error, "Não foi possível entrar na sala."),
      };
    }
    const chat = local.data;
    const present = chat.present.map((person) => ({
      ...person,
      ...defaultTokenPosition(person.character_id),
    }));
    const self = present.find((person) => person.is_self);
    const state: RoomState = {
      character: chat.character,
      location: {
        id: chat.location.id,
        name: chat.location.name,
        kind: null,
        description: null,
        map_x: null,
        map_y: null,
        safe: null,
      },
      position: self ? { x: self.x, y: self.y } : { x: 50, y: 55 },
      local_channel: {
        id: chat.channel.id,
        name: chat.channel.name,
        type: "location",
        location_id: chat.channel.location_id,
      },
      global_channel: null,
      local_messages: chat.messages,
      global_messages: [],
      present,
      online: chat.present.map((person) => ({
        character_id: person.character_id,
        character_name: person.character_name,
        level: person.level,
        class_id: person.class_id,
        status: person.status,
        location_id: chat.location.id,
        location_name: chat.location.name,
        is_self: person.is_self,
        last_seen_at: person.last_seen_at,
      })),
      server_time: chat.server_time,
      degraded: true,
      degraded_reason: DEGRADED_REASON,
    };
    return { ok: true, kind: "room_state", state };
  });

export const moveRoomToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(moveRoomTokenSchema)
  .handler(async ({ data, context }): Promise<MoveTokenResult> => {
    const result = await context.supabase.rpc("move_room_token", {
      p_character_id: data.character_id,
      p_x: data.x,
      p_y: data.y,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: isMissingRoomSchema(result.error)
          ? DEGRADED_REASON
          : knownReason(result.error, "Não foi possível mover o personagem."),
      };
    }
    const payload = result.data as unknown as { x: number; y: number };
    return { ok: true, kind: "token_moved", x: Number(payload.x), y: Number(payload.y) };
  });
