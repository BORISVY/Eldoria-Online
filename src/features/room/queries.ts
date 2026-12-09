import { queryOptions } from "@tanstack/react-query";
import { getRoomState } from "./room.functions";

/**
 * Estado da sala. Cada refetch é heartbeat de presença (get_room_state é
 * idempotente) e fallback do Realtime: tokens, chats e online se atualizam
 * mesmo sem publication do Supabase.
 */
export const roomStateQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["room-state", characterId] as const,
    queryFn: () => getRoomState({ data: { character_id: characterId, limit: 50 } }),
    refetchInterval: 4000,
  });
