// Tipos do World Engine (Fase 02).
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão; enquanto o Lovable
// não regenerar os tipos com as tabelas de mundo, este módulo descreve o schema aplicado por
// `docs/sql/0002_eldoria_world.sql`.
import type { SupabaseClient } from '@supabase/supabase-js';

export type WorldDatabase = {
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      continents: {
        Row: { id: string; name: string; description: string; created_at: string };
        Insert: { id: string; name: string; description: string; created_at?: string };
        Update: { id?: string; name?: string; description?: string; created_at?: string };
        Relationships: [];
      };
      regions: {
        Row: {
          id: string;
          continent_id: string;
          name: string;
          description: string;
          danger_level: number;
          created_at: string;
        };
        Insert: {
          id: string;
          continent_id: string;
          name: string;
          description: string;
          danger_level?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          continent_id?: string;
          name?: string;
          description?: string;
          danger_level?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      locations: {
        Row: {
          id: string;
          region_id: string;
          name: string;
          description: string;
          kind: string;
          map_x: number;
          map_y: number;
          safe: boolean;
          hint: string;
          created_at: string;
        };
        Insert: {
          id: string;
          region_id: string;
          name: string;
          description: string;
          kind: string;
          map_x: number;
          map_y: number;
          safe?: boolean;
          hint?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          region_id?: string;
          name?: string;
          description?: string;
          kind?: string;
          map_x?: number;
          map_y?: number;
          safe?: boolean;
          hint?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      location_connections: {
        Row: {
          id: string;
          from_id: string;
          to_id: string;
          travel_minutes: number;
          requires_level: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          from_id: string;
          to_id: string;
          travel_minutes?: number;
          requires_level?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          from_id?: string;
          to_id?: string;
          travel_minutes?: number;
          requires_level?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      character_locations: {
        Row: {
          character_id: string;
          location_id: string;
          arrived_at: string;
          updated_at: string;
        };
        Insert: {
          character_id: string;
          location_id: string;
          arrived_at?: string;
          updated_at?: string;
        };
        Update: {
          character_id?: string;
          location_id?: string;
          arrived_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      character_travel_log: {
        Row: {
          id: number;
          character_id: string;
          from_location_id: string | null;
          to_location_id: string;
          travelled_at: string;
        };
        Insert: {
          id?: number;
          character_id: string;
          from_location_id?: string | null;
          to_location_id: string;
          travelled_at?: string;
        };
        Update: {
          id?: number;
          character_id?: string;
          from_location_id?: string | null;
          to_location_id?: string;
          travelled_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      move_character: {
        Args: { p_character_id: string; p_location_id: string };
        Returns: WorldDatabase['public']['Tables']['character_locations']['Row'];
      };
      world_population: {
        Args: Record<string, never>;
        Returns: { location_id: string; adventurers: number }[];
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

export type WorldClient = SupabaseClient<WorldDatabase>;

export type Continent = WorldDatabase['public']['Tables']['continents']['Row'];
export type Region = WorldDatabase['public']['Tables']['regions']['Row'];
export type WorldLocation = WorldDatabase['public']['Tables']['locations']['Row'];
export type LocationConnection = WorldDatabase['public']['Tables']['location_connections']['Row'];
export type CharacterLocation = WorldDatabase['public']['Tables']['character_locations']['Row'];
export type TravelEntry = WorldDatabase['public']['Tables']['character_travel_log']['Row'];

/** O cliente autenticado do Supabase conhece o schema da Fase 01; este cast isolado adiciona o mundo. */
export function worldClient(client: unknown): WorldClient {
  return client as WorldClient;
}
