export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      character_classes: {
        Row: {
          archetype: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          archetype: string
          description: string
          id: string
          name: string
        }
        Update: {
          archetype?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      character_locations: {
        Row: {
          arrived_at: string
          character_id: string
          location_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string
          character_id: string
          location_id: string
          updated_at?: string
        }
        Update: {
          arrived_at?: string
          character_id?: string
          location_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_locations_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      character_travel_log: {
        Row: {
          character_id: string
          from_location_id: string | null
          id: number
          to_location_id: string
          travelled_at: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          from_location_id?: string | null
          id?: never
          to_location_id: string
          travelled_at?: string
        }
        Update: {
          character_id?: string
          from_location_id?: string | null
          id?: never
          to_location_id?: string
          travelled_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_travel_log_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_travel_log_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_travel_log_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      characters: {
        Row: {
          appearance: string
          class_id: string
          created_at: string
          history: string
          id: string
          level: number
          name: string
          owner_id: string
          race: string
        }
        ComputedFields: never
        Insert: {
          appearance: string
          class_id: string
          created_at?: string
          history?: string
          id?: string
          level?: number
          name: string
          owner_id: string
          race: string
        }
        Update: {
          appearance?: string
          class_id?: string
          created_at?: string
          history?: string
          id?: string
          level?: number
          name?: string
          owner_id?: string
          race?: string
        }
        Relationships: [
          {
            foreignKeyName: "characters_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "character_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "characters_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      continents: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      game_settings: {
        Row: {
          key: string
          value: number
        }
        ComputedFields: never
        Insert: {
          key: string
          value: number
        }
        Update: {
          key?: string
          value?: number
        }
        Relationships: []
      }
      location_connections: {
        Row: {
          created_at: string
          from_id: string
          id: string
          requires_level: number
          to_id: string
          travel_minutes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_id: string
          id?: string
          requires_level?: number
          to_id: string
          travel_minutes?: number
        }
        Update: {
          created_at?: string
          from_id?: string
          id?: string
          requires_level?: number
          to_id?: string
          travel_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "location_connections_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_connections_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          created_at: string
          description: string
          hint: string
          id: string
          kind: string
          map_x: number
          map_y: number
          name: string
          region_id: string
          safe: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          hint?: string
          id: string
          kind: string
          map_x: number
          map_y: number
          name: string
          region_id: string
          safe?: boolean
        }
        Update: {
          created_at?: string
          description?: string
          hint?: string
          id?: string
          kind?: string
          map_x?: number
          map_y?: number
          name?: string
          region_id?: string
          safe?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "locations_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_key: string
          created_at: string
          display_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_key?: string
          created_at?: string
          display_name?: string
          id: string
        }
        Update: {
          avatar_key?: string
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      regions: {
        Row: {
          continent_id: string
          created_at: string
          danger_level: number
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          continent_id: string
          created_at?: string
          danger_level?: number
          description: string
          id: string
          name: string
        }
        Update: {
          continent_id?: string
          created_at?: string
          danger_level?: number
          description?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "regions_continent_id_fkey"
            columns: ["continent_id"]
            isOneToOne: false
            referencedRelation: "continents"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_character: {
        Args: {
          p_appearance: string
          p_class_id: string
          p_history?: string
          p_name: string
          p_race: string
        }
        Returns: {
          appearance: string
          class_id: string
          created_at: string
          history: string
          id: string
          level: number
          name: string
          owner_id: string
          race: string
        }
        SetofOptions: {
          from: "*"
          to: "characters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      move_character: {
        Args: { p_character_id: string; p_location_id: string }
        Returns: {
          arrived_at: string
          character_id: string
          location_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_locations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      world_population: {
        Args: Record<PropertyKey, never>
        Returns: {
          adventurers: number
          location_id: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
