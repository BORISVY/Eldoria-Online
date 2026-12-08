// Tipos do combate 1v1 consolidado.
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão;
// enquanto o Lovable não regenerar os tipos, este módulo descreve o schema de
// docs/sql/0004_eldoria_combat.sql + docs/sql/0007_eldoria_combat_consolidation.sql.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CombatStatus = "active" | "completed" | "fled";
export type CombatActionType = "attack" | "heal" | "flee";

export type Combat = {
  id: string;
  location_id: string;
  status: CombatStatus;
  winner_character_id: string | null;
  current_turn_character_id: string | null;
  current_round: number;
  version: number;
  started_at: string;
  ended_at: string | null;
  updated_at: string;
};

export type CombatParticipant = {
  id: string;
  combat_id: string;
  character_id: string;
  character_name: string;
  class_id: string;
  level: number;
  current_hp: number;
  max_hp: number;
  initiative: number;
  turn_order: number;
  is_alive: boolean;
  is_fled: boolean;
  joined_at: string;
};

export type CombatAction = {
  id: string;
  combat_id: string;
  character_id: string;
  action_type: CombatActionType | "item";
  target_character_id: string | null;
  damage: number;
  healed: number;
  round_number: number | null;
  turn_version: number | null;
  created_at: string;
};

export type CombatLogEntry = {
  id: string;
  combat_id: string;
  message: string;
  created_at: string;
};

/** Dados públicos mínimos de um oponente elegível (nunca inclui owner_id). */
export type CombatOpponent = {
  id: string;
  name: string;
  level: number;
  class_id: string;
};

export type CombatLobby = {
  character: {
    id: string;
    name: string;
    level: number;
    class_id: string;
    location_id: string | null;
    location_name: string | null;
  };
  active_combat_id: string | null;
  opponents: CombatOpponent[];
};

export type CombatStatePayload = {
  combat: Combat & { location_name: string | null };
  participants: CombatParticipant[];
  actions: CombatAction[];
  logs: CombatLogEntry[];
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export type CombatDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      combats: Table<Combat>;
      combat_participants: Table<CombatParticipant>;
      combat_actions: Table<CombatAction>;
      combat_log: Table<CombatLogEntry>;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      start_combat: {
        Args: {
          p_character_id: string;
          p_opponent_character_id: string;
          p_location_id: string | null;
        };
        Returns: Combat;
      };
      execute_combat_action: {
        Args: {
          p_combat_id: string;
          p_character_id: string;
          p_action_type: CombatActionType | "item";
          p_target_character_id: string | null;
          p_expected_version: number | null;
        };
        Returns: CombatAction;
      };
      get_combat_lobby: {
        Args: { p_character_id: string };
        Returns: CombatLobby;
      };
      get_combat_state: {
        Args: { p_combat_id: string };
        Returns: CombatStatePayload;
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

/** Cast isolado até o Lovable regenerar os tipos gerados do Supabase. */
export function combatClient(client: unknown): CombatClient {
  return client as CombatClient;
}
