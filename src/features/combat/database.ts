// Tipos do Combate (Fase 06 — Combate).
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão; enquanto o Lovable
// não regenerar os tipos com as tabelas de combate, este módulo descreve o schema aplicado por
// `docs/sql/0004_eldoria_combat.sql`.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CombatDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      combats: {
        Row: {
          id: string;
          location_id: string;
          status: string;
          winner_character_id: string | null;
          started_at: string;
          ended_at: string | null;
        };
        Insert: {
          id?: string;
          location_id: string;
          status?: string;
          winner_character_id?: string | null;
          started_at?: string;
          ended_at?: string | null;
        };
        Update: {
          id?: string;
          location_id?: string;
          status?: string;
          winner_character_id?: string | null;
          started_at?: string;
          ended_at?: string | null;
        };
        Relationships: [];
      };
      combat_participants: {
        Row: {
          id: string;
          combat_id: string;
          character_id: string;
          current_hp: number;
          max_hp: number;
          initiative: number;
          is_alive: boolean;
          is_fled: boolean;
          joined_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          character_id: string;
          current_hp: number;
          max_hp: number;
          initiative: number;
          is_alive?: boolean;
          is_fled?: boolean;
          joined_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
          character_id?: string;
          current_hp?: number;
          max_hp?: number;
          initiative?: number;
          is_alive?: boolean;
          is_fled?: boolean;
          joined_at?: string;
        };
        Relationships: [];
      };
      combat_actions: {
        Row: {
          id: string;
          combat_id: string;
          character_id: string;
          action_type: string;
          target_character_id: string | null;
          damage: number;
          healed: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          character_id: string;
          action_type: string;
          target_character_id?: string | null;
          damage?: number;
          healed?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
          character_id?: string;
          action_type?: string;
          target_character_id?: string | null;
          damage?: number;
          healed?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      combat_log: {
        Row: {
          id: string;
          combat_id: string;
          message: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          message: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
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
      start_combat: {
        Args: { p_character_id: string; p_opponent_character_id: string; p_location_id: string };
        Returns: CombatDatabase["public"]["Tables"]["combats"]["Row"];
      };
      execute_combat_action: {
        Args: {
          p_combat_id: string;
          p_character_id: string;
          p_action_type: string;
          p_target_character_id: string | null;
        };
        Returns: CombatDatabase["public"]["Tables"]["combat_actions"]["Row"];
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

export type CombatClient = SupabaseClient<CombatDatabase>;

export type Combat = CombatDatabase["public"]["Tables"]["combats"]["Row"];
export type CombatParticipant = CombatDatabase["public"]["Tables"]["combat_participants"]["Row"];
export type CombatAction = CombatDatabase["public"]["Tables"]["combat_actions"]["Row"];
export type CombatLogEntry = CombatDatabase["public"]["Tables"]["combat_log"]["Row"];

/** O cliente autenticado do Supabase conhece o schema até a Fase 05; este cast isolado adiciona o combate. */
export function combatClient(client: unknown): CombatClient {
  return client as CombatClient;
}
