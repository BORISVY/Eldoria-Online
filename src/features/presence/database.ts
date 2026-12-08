// Tipos de Presença (Fase 08 — Presença em tempo real).
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão; enquanto o Lovable
// não regenerar os tipos com as tabelas de presença, este módulo descreve o schema aplicado por
// `docs/sql/0006_eldoria_presence.sql`.
import type { SupabaseClient } from "@supabase/supabase-js";

export type PresenceDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      chat_channels: {
        Row: {
          id: string;
          name: string;
          type: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          type?: string;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          type?: string;
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      chat_channel_members: {
        Row: {
          id: string;
          channel_id: string;
          character_id: string;
          joined_at: string;
        };
        Insert: {
          id?: string;
          channel_id: string;
          character_id: string;
          joined_at?: string;
        };
        Update: {
          id?: string;
          channel_id?: string;
          character_id?: string;
          joined_at?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          channel_id: string;
          character_id: string;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          channel_id: string;
          character_id: string;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          channel_id?: string;
          character_id?: string;
          content?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      character_presence: {
        Row: {
          character_id: string;
          location_id: string | null;
          combat_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          character_id: string;
          location_id?: string | null;
          combat_id?: string | null;
          status: string;
          updated_at?: string;
        };
        Update: {
          character_id?: string;
          location_id?: string | null;
          combat_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      combat_notifications: {
        Row: {
          id: string;
          combat_id: string;
          character_id: string;
          type: string;
          message: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          character_id: string;
          type: string;
          message: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
          character_id?: string;
          type?: string;
          message?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      send_chat_message: {
        Args: { p_channel_id: string; p_character_id: string; p_content: string };
        Returns: PresenceDatabase["public"]["Tables"]["chat_messages"]["Row"];
      };
      update_character_presence: {
        Args: {
          p_character_id: string;
          p_location_id: string | null;
          p_combat_id: string | null;
          p_status: string;
        };
        Returns: PresenceDatabase["public"]["Tables"]["character_presence"]["Row"];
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

export type ChatChannel = PresenceDatabase["public"]["Tables"]["chat_channels"]["Row"];
export type ChatChannelMember = PresenceDatabase["public"]["Tables"]["chat_channel_members"]["Row"];
export type ChatMessage = PresenceDatabase["public"]["Tables"]["chat_messages"]["Row"];
export type CharacterPresence = PresenceDatabase["public"]["Tables"]["character_presence"]["Row"];
export type CombatNotification =
  PresenceDatabase["public"]["Tables"]["combat_notifications"]["Row"];

/** O cliente autenticado do Supabase conhece o schema até a Fase 07; este cast isolado adiciona presença. */
export function presenceClient(client: unknown): PresenceClient {
  return client as PresenceClient;
}
