import { queryOptions } from "@tanstack/react-query";
import { getChatMessages, getCharacterPresence } from "./presence.functions";

export const chatMessagesQuery = (channelId: string) =>
  queryOptions({
    queryKey: ["chat-messages", channelId],
    queryFn: () => getChatMessages({ data: { channel_id: channelId } }),
  });

export const characterPresenceQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["character-presence", characterId],
    queryFn: () => getCharacterPresence({ data: { character_id: characterId } }),
  });
