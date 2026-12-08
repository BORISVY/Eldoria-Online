// Tipos do chat local e presença consolidados, derivados do schema
// sincronizado em `src/integrations/supabase/types.ts`
// (docs/sql/0006_eldoria_presence.sql +
// docs/sql/0008_eldoria_chat_presence_consolidation.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";

export type PresenceStatus = "online" | "idle" | "offline" | "in_combat";

export type ChatChannel = Tables<"chat_channels">;
export type ChatChannelMember = Tables<"chat_channel_members">;
export type ChatMessage = Tables<"chat_messages">;

/** Mensagem como a UI consome: nome resolvido no backend, nunca pelo cliente. */
export type ChatMessageView = Database["public"]["Functions"]["send_chat_message"]["Returns"];

export type CharacterPresence = Tables<"character_presence">;
export type CombatNotification = Tables<"combat_notifications">;

export type LocalChatState = Database["public"]["Functions"]["join_local_chat"]["Returns"];
export type PresentCharacter = LocalChatState["present"][number];

export type PresenceDatabase = Database;
export type PresenceClient = SupabaseClient<Database>;
