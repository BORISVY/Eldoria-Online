import { queryOptions } from "@tanstack/react-query";
import { getCharacterPresence, joinLocalChat } from "./presence.functions";

/**
 * Estado do canal local. Cada refetch também é o heartbeat de presença
 * (join_local_chat é idempotente), por isso o polling curto é intencional e
 * serve de fallback quando o Realtime não estiver disponível.
 */
export const localChatQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["local-chat", characterId] as const,
    queryFn: () => joinLocalChat({ data: { character_id: characterId, limit: 50 } }),
    refetchInterval: 5000,
  });

export const characterPresenceQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["character-presence", characterId] as const,
    queryFn: () => getCharacterPresence({ data: { character_id: characterId } }),
  });
