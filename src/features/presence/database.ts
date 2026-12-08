// Tipos do chat local e presença consolidados.
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão;
// enquanto o Lovable não regenerar os tipos, este módulo descreve o schema de
// docs/sql/0006_eldoria_presence.sql + docs/sql/0008_eldoria_chat_presence_consolidation.sql.
import type { SupabaseClient } from "@supabase/supabase-js";

export type PresenceStatus = "online" | "idle" | "offline" | "in_combat";

export type ChatChannel = {
  id: string;
  name: string;
  type: "private" | "group" | "combat" | "location";
  location_id: string | null;
  created_at: string;
  created_by: string | null;
};

export type ChatChannelMember = {
  id: string;
  channel_id: string;
  character_id: string;
  joined_at: string;
};

export type ChatMessage = {
  id: string;
  channel_id: string;
  character_id: string;
  content: string;
  created_at: string;
};

/** Mensagem como a UI consome: nome resolvido no backend, nunca pelo cliente. */
export type ChatMessageView = ChatMessage & { character_name: string };

export type CharacterPresence = {
  character_id: string;
  location_id: string | null;
  combat_id: string | null;
  status: PresenceStatus;
  updated_at: string;
  last_seen_at: string;
};

export type CombatNotification = {
  id: string;
  combat_id: string;
  character_id: string;
  type: string;
  message: string;
  created_at: string;
};

export type PresentCharacter = {
  character_id: string;
  character_name: string;
  level: number;
  class_id: string;
  status: PresenceStatus;
  last_seen_at: string | null;
  is_self: boolean;
};

export type LocalChatState = {
  character: { id: string; name: string; level: number; class_id: string };
  location: { id: string; name: string };
  channel: {
    id: string;
    name: string;
    type: "location";
    location_id: string;
  };
  messages: ChatMessageView[];
  present: PresentCharacter[];
  server_time: string;
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export type PresenceDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      chat_channels: Table<ChatChannel>;
      chat_channel_members: Table<ChatChannelMember>;
      chat_messages: Table<ChatMessage>;
      character_presence: Table<CharacterPresence>;
      combat_notifications: Table<CombatNotification>;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      join_local_chat: {
        Args: { p_character_id: string; p_limit?: number };
        Returns: LocalChatState;
      };
      leave_local_chat: {
        Args: { p_character_id: string };
        Returns: CharacterPresence;
      };
      get_chat_messages: {
        Args: { p_channel_id: string; p_character_id: string; p_limit?: number };
        Returns: ChatMessageView[];
      };
      send_chat_message: {
        Args: { p_channel_id: string; p_character_id: string; p_content: string };
        Returns: ChatMessageView;
      };
      update_character_presence: {
        Args: {
          p_character_id: string;
          p_location_id: string | null;
          p_combat_id: string | null;
          p_status: string;
        };
        Returns: CharacterPresence;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type PresenceClient = SupabaseClient<PresenceDatabase>;

/** Cast isolado até o Lovable regenerar os tipos gerados do Supabase. */
export function presenceClient(client: unknown): PresenceClient {
  return client as PresenceClient;
}
