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
      ai_commands: {
        Row: {
          character_id: string
          created_at: string
          id: string
          prompt: string
          response: string
          session_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          created_at?: string
          id?: string
          prompt: string
          response?: string
          session_id: string
          status?: string
        }
        Update: {
          character_id?: string
          created_at?: string
          id?: string
          prompt?: string
          response?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_commands_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_commands_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "ai_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_providers: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          is_enabled: boolean
          kind: string
          model: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          is_enabled?: boolean
          kind: string
          model: string
          name: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          is_enabled?: boolean
          kind?: string
          model?: string
          name?: string
        }
        Relationships: []
      }
      ai_sessions: {
        Row: {
          character_id: string
          context_json: NonNullable<Json>
          created_at: string
          id: string
          last_used_at: string
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          context_json?: NonNullable<Json>
          created_at?: string
          id?: string
          last_used_at?: string
          provider_id: string
        }
        Update: {
          character_id?: string
          context_json?: NonNullable<Json>
          created_at?: string
          id?: string
          last_used_at?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_sessions_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_sessions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_events: {
        Row: {
          actor_character_id: string
          campaign_id: string
          content: string
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          sequence: number
          title: string | null
        }
        ComputedFields: never
        Insert: {
          actor_character_id: string
          campaign_id: string
          content: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          sequence?: never
          title?: string | null
        }
        Update: {
          actor_character_id?: string
          campaign_id?: string
          content?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          sequence?: never
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_events_actor_character_id_fkey"
            columns: ["actor_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_members: {
        Row: {
          campaign_id: string
          character_id: string
          created_at: string
          invited_by_character_id: string | null
          joined_at: string | null
          role: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          character_id: string
          created_at?: string
          invited_by_character_id?: string | null
          joined_at?: string | null
          role: string
          status: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          character_id?: string
          created_at?: string
          invited_by_character_id?: string | null
          joined_at?: string | null
          role?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_members_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_members_invited_by_character_id_fkey"
            columns: ["invited_by_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          campaign_type: string
          created_at: string
          description: string
          id: string
          join_policy: string
          master_character_id: string
          max_players: number
          rules: NonNullable<Json>
          rules_version: number
          status: string
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          campaign_type?: string
          created_at?: string
          description?: string
          id?: string
          join_policy?: string
          master_character_id: string
          max_players?: number
          rules?: NonNullable<Json>
          rules_version?: number
          status?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          campaign_type?: string
          created_at?: string
          description?: string
          id?: string
          join_policy?: string
          master_character_id?: string
          max_players?: number
          rules?: NonNullable<Json>
          rules_version?: number
          status?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_master_character_id_fkey"
            columns: ["master_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      character_attributes: {
        Row: {
          character_id: string
          charisma: number
          constitution: number
          dexterity: number
          experience: number
          intelligence: number
          strength: number
          updated_at: string
          wisdom: number
        }
        ComputedFields: never
        Insert: {
          character_id: string
          charisma: number
          constitution: number
          dexterity: number
          experience?: number
          intelligence: number
          strength: number
          updated_at?: string
          wisdom: number
        }
        Update: {
          character_id?: string
          charisma?: number
          constitution?: number
          dexterity?: number
          experience?: number
          intelligence?: number
          strength?: number
          updated_at?: string
          wisdom?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_attributes_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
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
      character_inventory: {
        Row: {
          acquired_at: string
          character_id: string
          equipped: boolean
          equipped_slot: string | null
          id: string
          item_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          character_id: string
          equipped?: boolean
          equipped_slot?: string | null
          id?: string
          item_id: string
          quantity?: number
        }
        Update: {
          acquired_at?: string
          character_id?: string
          equipped?: boolean
          equipped_slot?: string | null
          id?: string
          item_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_inventory_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_inventory_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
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
      character_presence: {
        Row: {
          character_id: string
          combat_id: string | null
          last_seen_at: string
          location_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          combat_id?: string | null
          last_seen_at?: string
          location_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          character_id?: string
          combat_id?: string | null
          last_seen_at?: string
          location_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_presence_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_presence_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_presence_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      character_quests: {
        Row: {
          abandoned_at: string | null
          accepted_at: string
          character_id: string
          claimed_at: string | null
          completed_at: string | null
          progress: number
          quest_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abandoned_at?: string | null
          accepted_at?: string
          character_id: string
          claimed_at?: string | null
          completed_at?: string | null
          progress?: number
          quest_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          abandoned_at?: string | null
          accepted_at?: string
          character_id?: string
          claimed_at?: string | null
          completed_at?: string | null
          progress?: number
          quest_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_quests_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_quests_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: false
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      character_room_positions: {
        Row: {
          character_id: string
          location_id: string
          updated_at: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          character_id: string
          location_id: string
          updated_at?: string
          x?: number
          y?: number
        }
        Update: {
          character_id?: string
          location_id?: string
          updated_at?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_room_positions_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_room_positions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      character_transactions: {
        Row: {
          amount: number
          created_at: string
          from_character_id: string | null
          id: string
          item_id: string | null
          kind: string
          to_character_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          from_character_id?: string | null
          id?: string
          item_id?: string | null
          kind: string
          to_character_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          from_character_id?: string | null
          id?: string
          item_id?: string | null
          kind?: string
          to_character_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_transactions_from_character_id_fkey"
            columns: ["from_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_transactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_transactions_to_character_id_fkey"
            columns: ["to_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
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
      character_wallets: {
        Row: {
          amount: number
          character_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          character_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          character_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_wallets_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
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
      chat_channel_members: {
        Row: {
          channel_id: string
          character_id: string
          id: string
          joined_at: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          character_id: string
          id?: string
          joined_at?: string
        }
        Update: {
          channel_id?: string
          character_id?: string
          id?: string
          joined_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channel_members_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_channel_members_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_channels: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          location_id: string | null
          name: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string | null
          name: string
          type?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string | null
          name?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_channels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          channel_id: string
          character_id: string
          content: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          character_id: string
          content: string
          created_at?: string
          id?: string
        }
        Update: {
          channel_id?: string
          character_id?: string
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_actions: {
        Row: {
          action_type: string
          character_id: string | null
          combat_id: string
          created_at: string
          damage: number
          healed: number
          id: string
          participant_id: string | null
          round_number: number | null
          target_character_id: string | null
          target_participant_id: string | null
          turn_version: number | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          character_id?: string | null
          combat_id: string
          created_at?: string
          damage?: number
          healed?: number
          id?: string
          participant_id?: string | null
          round_number?: number | null
          target_character_id?: string | null
          target_participant_id?: string | null
          turn_version?: number | null
        }
        Update: {
          action_type?: string
          character_id?: string | null
          combat_id?: string
          created_at?: string
          damage?: number
          healed?: number
          id?: string
          participant_id?: string | null
          round_number?: number | null
          target_character_id?: string | null
          target_participant_id?: string | null
          turn_version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "combat_actions_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_actions_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_actions_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "combat_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_actions_target_character_id_fkey"
            columns: ["target_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_actions_target_participant_id_fkey"
            columns: ["target_participant_id"]
            isOneToOne: false
            referencedRelation: "combat_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_log: {
        Row: {
          combat_id: string
          created_at: string
          id: string
          message: string
        }
        ComputedFields: never
        Insert: {
          combat_id: string
          created_at?: string
          id?: string
          message: string
        }
        Update: {
          combat_id?: string
          created_at?: string
          id?: string
          message?: string
        }
        Relationships: [
          {
            foreignKeyName: "combat_log_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_loot: {
        Row: {
          combat_id: string
          created_at: string
          dropped_by_character_id: string | null
          id: string
          item_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          combat_id: string
          created_at?: string
          dropped_by_character_id?: string | null
          id?: string
          item_id: string
          quantity?: number
        }
        Update: {
          combat_id?: string
          created_at?: string
          dropped_by_character_id?: string | null
          id?: string
          item_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "combat_loot_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_loot_dropped_by_character_id_fkey"
            columns: ["dropped_by_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_loot_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_notifications: {
        Row: {
          character_id: string
          combat_id: string
          created_at: string
          id: string
          message: string
          type: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          combat_id: string
          created_at?: string
          id?: string
          message: string
          type: string
        }
        Update: {
          character_id?: string
          combat_id?: string
          created_at?: string
          id?: string
          message?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "combat_notifications_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_notifications_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_participants: {
        Row: {
          character_id: string | null
          character_name: string
          charisma: number
          class_id: string
          coins_reward: number
          combat_id: string
          constitution: number
          current_hp: number
          dexterity: number
          id: string
          initiative: number
          intelligence: number
          is_alive: boolean
          is_fled: boolean
          joined_at: string
          level: number
          loot_item_id: string | null
          max_hp: number
          monster_id: string | null
          participant_kind: string
          strength: number
          turn_order: number
          wisdom: number
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          character_id?: string | null
          character_name: string
          charisma?: number
          class_id: string
          coins_reward?: number
          combat_id: string
          constitution?: number
          current_hp: number
          dexterity?: number
          id?: string
          initiative: number
          intelligence?: number
          is_alive?: boolean
          is_fled?: boolean
          joined_at?: string
          level: number
          loot_item_id?: string | null
          max_hp: number
          monster_id?: string | null
          participant_kind?: string
          strength?: number
          turn_order: number
          wisdom?: number
          xp_reward?: number
        }
        Update: {
          character_id?: string | null
          character_name?: string
          charisma?: number
          class_id?: string
          coins_reward?: number
          combat_id?: string
          constitution?: number
          current_hp?: number
          dexterity?: number
          id?: string
          initiative?: number
          intelligence?: number
          is_alive?: boolean
          is_fled?: boolean
          joined_at?: string
          level?: number
          loot_item_id?: string | null
          max_hp?: number
          monster_id?: string | null
          participant_kind?: string
          strength?: number
          turn_order?: number
          wisdom?: number
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "combat_participants_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_participants_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_participants_loot_item_id_fkey"
            columns: ["loot_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_participants_monster_id_fkey"
            columns: ["monster_id"]
            isOneToOne: false
            referencedRelation: "monsters"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_rewards: {
        Row: {
          character_id: string
          claimed: boolean
          coins: number
          combat_id: string
          created_at: string
          id: string
          item_id: string | null
        }
        ComputedFields: never
        Insert: {
          character_id: string
          claimed?: boolean
          coins?: number
          combat_id: string
          created_at?: string
          id?: string
          item_id?: string | null
        }
        Update: {
          character_id?: string
          claimed?: boolean
          coins?: number
          combat_id?: string
          created_at?: string
          id?: string
          item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "combat_rewards_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_rewards_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_rewards_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_xp_awards: {
        Row: {
          character_id: string
          combat_id: string
          created_at: string
          levels_gained: number
          xp: number
        }
        ComputedFields: never
        Insert: {
          character_id: string
          combat_id: string
          created_at?: string
          levels_gained?: number
          xp: number
        }
        Update: {
          character_id?: string
          combat_id?: string
          created_at?: string
          levels_gained?: number
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "combat_xp_awards_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_xp_awards_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: true
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
        ]
      }
      combats: {
        Row: {
          combat_kind: string
          current_round: number
          current_turn_character_id: string | null
          ended_at: string | null
          id: string
          location_id: string
          monster_id: string | null
          started_at: string
          status: string
          updated_at: string
          version: number
          winner_character_id: string | null
        }
        ComputedFields: never
        Insert: {
          combat_kind?: string
          current_round?: number
          current_turn_character_id?: string | null
          ended_at?: string | null
          id?: string
          location_id: string
          monster_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          version?: number
          winner_character_id?: string | null
        }
        Update: {
          combat_kind?: string
          current_round?: number
          current_turn_character_id?: string | null
          ended_at?: string | null
          id?: string
          location_id?: string
          monster_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          version?: number
          winner_character_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "combats_current_turn_character_id_fkey"
            columns: ["current_turn_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combats_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combats_monster_id_fkey"
            columns: ["monster_id"]
            isOneToOne: false
            referencedRelation: "monsters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combats_winner_character_id_fkey"
            columns: ["winner_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          addressee_character_id: string
          created_at: string
          id: string
          requester_character_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_character_id: string
          created_at?: string
          id?: string
          requester_character_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          addressee_character_id?: string
          created_at?: string
          id?: string
          requester_character_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_character_id_fkey"
            columns: ["addressee_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_character_id_fkey"
            columns: ["requester_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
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
      guild_invites: {
        Row: {
          created_at: string
          guild_id: string
          id: string
          invitee_character_id: string
          inviter_character_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guild_id: string
          id?: string
          invitee_character_id: string
          inviter_character_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          guild_id?: string
          id?: string
          invitee_character_id?: string
          inviter_character_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guild_invites_guild_id_fkey"
            columns: ["guild_id"]
            isOneToOne: false
            referencedRelation: "guilds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guild_invites_invitee_character_id_fkey"
            columns: ["invitee_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guild_invites_inviter_character_id_fkey"
            columns: ["inviter_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      guild_members: {
        Row: {
          character_id: string
          guild_id: string
          joined_at: string
          role: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          guild_id: string
          joined_at?: string
          role?: string
        }
        Update: {
          character_id?: string
          guild_id?: string
          joined_at?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "guild_members_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: true
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guild_members_guild_id_fkey"
            columns: ["guild_id"]
            isOneToOne: false
            referencedRelation: "guilds"
            referencedColumns: ["id"]
          },
        ]
      }
      guilds: {
        Row: {
          created_at: string
          description: string
          id: string
          leader_character_id: string
          name: string
          tag: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          leader_character_id: string
          name: string
          tag: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          leader_character_id?: string
          name?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "guilds_leader_character_id_fkey"
            columns: ["leader_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          created_at: string
          description: string
          equipment_slot: string | null
          id: string
          kind: string
          name: string
          value: number
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          equipment_slot?: string | null
          id: string
          kind: string
          name: string
          value?: number
          weight?: number
        }
        Update: {
          created_at?: string
          description?: string
          equipment_slot?: string | null
          id?: string
          kind?: string
          name?: string
          value?: number
          weight?: number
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
      monsters: {
        Row: {
          charisma: number
          coins_reward: number
          constitution: number
          created_at: string
          description: string
          dexterity: number
          id: string
          intelligence: number
          is_active: boolean
          level: number
          location_id: string
          loot_item_id: string | null
          max_hp: number
          name: string
          strength: number
          updated_at: string
          wisdom: number
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          charisma: number
          coins_reward?: number
          constitution: number
          created_at?: string
          description: string
          dexterity: number
          id: string
          intelligence: number
          is_active?: boolean
          level: number
          location_id: string
          loot_item_id?: string | null
          max_hp: number
          name: string
          strength: number
          updated_at?: string
          wisdom: number
          xp_reward: number
        }
        Update: {
          charisma?: number
          coins_reward?: number
          constitution?: number
          created_at?: string
          description?: string
          dexterity?: number
          id?: string
          intelligence?: number
          is_active?: boolean
          level?: number
          location_id?: string
          loot_item_id?: string | null
          max_hp?: number
          name?: string
          strength?: number
          updated_at?: string
          wisdom?: number
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "monsters_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monsters_loot_item_id_fkey"
            columns: ["loot_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      npc_vendors: {
        Row: {
          created_at: string
          description: string
          id: string
          location_id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          location_id: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          location_id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "npc_vendors_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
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
      quest_progress_events: {
        Row: {
          character_id: string
          created_at: string
          event_key: string
          quest_id: string
        }
        ComputedFields: never
        Insert: {
          character_id: string
          created_at?: string
          event_key: string
          quest_id: string
        }
        Update: {
          character_id?: string
          created_at?: string
          event_key?: string
          quest_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quest_progress_events_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quest_progress_events_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: false
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      quests: {
        Row: {
          created_at: string
          description: string
          giver_name: string
          id: string
          is_active: boolean
          objective_quantity: number
          objective_type: string
          required_level: number
          reward_coins: number
          reward_item_id: string | null
          reward_item_quantity: number
          reward_xp: number
          sort_order: number
          start_location_id: string
          target_item_id: string | null
          target_location_id: string | null
          target_monster_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          giver_name?: string
          id: string
          is_active?: boolean
          objective_quantity?: number
          objective_type: string
          required_level?: number
          reward_coins?: number
          reward_item_id?: string | null
          reward_item_quantity?: number
          reward_xp?: number
          sort_order?: number
          start_location_id: string
          target_item_id?: string | null
          target_location_id?: string | null
          target_monster_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          giver_name?: string
          id?: string
          is_active?: boolean
          objective_quantity?: number
          objective_type?: string
          required_level?: number
          reward_coins?: number
          reward_item_id?: string | null
          reward_item_quantity?: number
          reward_xp?: number
          sort_order?: number
          start_location_id?: string
          target_item_id?: string | null
          target_location_id?: string | null
          target_monster_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quests_reward_item_id_fkey"
            columns: ["reward_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_start_location_id_fkey"
            columns: ["start_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_target_item_id_fkey"
            columns: ["target_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_target_location_id_fkey"
            columns: ["target_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_target_monster_id_fkey"
            columns: ["target_monster_id"]
            isOneToOne: false
            referencedRelation: "monsters"
            referencedColumns: ["id"]
          },
        ]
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
      trade_offer_items: {
        Row: {
          item_id: string
          offer_id: string
          quantity: number
          side: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          offer_id: string
          quantity: number
          side: string
        }
        Update: {
          item_id?: string
          offer_id?: string
          quantity?: number
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_offer_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_offer_items_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "trade_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_offers: {
        Row: {
          created_at: string
          expires_at: string
          from_character_id: string
          from_coins: number
          id: string
          message: string
          resolved_at: string | null
          status: string
          to_character_id: string
          to_coins: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          from_character_id: string
          from_coins?: number
          id?: string
          message?: string
          resolved_at?: string | null
          status?: string
          to_character_id: string
          to_coins?: number
        }
        Update: {
          created_at?: string
          expires_at?: string
          from_character_id?: string
          from_coins?: number
          id?: string
          message?: string
          resolved_at?: string | null
          status?: string
          to_character_id?: string
          to_coins?: number
        }
        Relationships: [
          {
            foreignKeyName: "trade_offers_from_character_id_fkey"
            columns: ["from_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_offers_to_character_id_fkey"
            columns: ["to_character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_items: {
        Row: {
          created_at: string
          id: string
          item_id: string
          price: number
          stock: number
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          price?: number
          stock?: number
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          price?: number
          stock?: number
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_items_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "npc_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      abandon_quest: {
        Args: { p_character_id: string; p_quest_id: string }
        Returns: {
          abandoned_at: string | null
          accept_block_reason: string | null
          accepted_at: string | null
          can_accept: boolean
          claimed_at: string | null
          completed_at: string | null
          description: string
          giver_name: string
          id: string
          objective_quantity: number
          objective_type: string
          progress: number
          required_level: number
          reward_coins: number
          reward_item_id: string | null
          reward_item_name: string | null
          reward_item_quantity: number
          reward_xp: number
          sort_order: number
          start_location_id: string
          start_location_name: string | null
          status: string
          target_item_id: string | null
          target_item_name: string | null
          target_location_id: string | null
          target_location_name: string | null
          target_monster_id: string | null
          target_monster_name: string | null
          title: string
        }
      }
      accept_quest: {
        Args: { p_character_id: string; p_quest_id: string }
        Returns: {
          abandoned_at: string | null
          accept_block_reason: string | null
          accepted_at: string | null
          can_accept: boolean
          claimed_at: string | null
          completed_at: string | null
          description: string
          giver_name: string
          id: string
          objective_quantity: number
          objective_type: string
          progress: number
          required_level: number
          reward_coins: number
          reward_item_id: string | null
          reward_item_name: string | null
          reward_item_quantity: number
          reward_xp: number
          sort_order: number
          start_location_id: string
          start_location_name: string | null
          status: string
          target_item_id: string | null
          target_item_name: string | null
          target_location_id: string | null
          target_location_name: string | null
          target_monster_id: string | null
          target_monster_name: string | null
          title: string
        }
      }
      add_coins: {
        Args: { p_amount: number; p_character_id: string }
        Returns: {
          amount: number
          character_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_wallets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      campaign_active_member_for_current_user: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      campaign_detail_json: {
        Args: { p_campaign_id: string; p_character_id: string }
        Returns: Json
      }
      campaign_summary_json: {
        Args: { p_campaign_id: string; p_character_id: string }
        Returns: Json
      }
      campaign_visible_for_current_user: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      cancel_trade_offer: {
        Args: { p_character_id: string; p_offer_id: string }
        Returns: Json
      }
      chat_channel_member_for_current_user: {
        Args: { p_channel_id: string }
        Returns: boolean
      }
      claim_combat_reward: {
        Args: { p_character_id: string; p_reward_id: string }
        Returns: {
          character_id: string
          claimed: boolean
          coins: number
          combat_id: string
          created_at: string
          id: string
          item_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "combat_rewards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_quest: {
        Args: { p_character_id: string; p_quest_id: string }
        Returns: {
          quest: {
            abandoned_at: string | null
            accept_block_reason: string | null
            accepted_at: string | null
            can_accept: boolean
            claimed_at: string | null
            completed_at: string | null
            description: string
            giver_name: string
            id: string
            objective_quantity: number
            objective_type: string
            progress: number
            required_level: number
            reward_coins: number
            reward_item_id: string | null
            reward_item_name: string | null
            reward_item_quantity: number
            reward_xp: number
            sort_order: number
            start_location_id: string
            start_location_name: string | null
            status: string
            target_item_id: string | null
            target_item_name: string | null
            target_location_id: string | null
            target_location_name: string | null
            target_monster_id: string | null
            target_monster_name: string | null
            title: string
          }
          reward: {
            coins: number
            item_id: string | null
            item_name: string | null
            item_quantity: number
            levels_gained: number
            xp: number
          }
        }
      }
      create_ai_session: {
        Args: { p_character_id: string; p_provider_id: string }
        Returns: {
          character_id: string
          context_json: NonNullable<Json>
          created_at: string
          id: string
          last_used_at: string
          provider_id: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_campaign: {
        Args: {
          p_character_id: string
          p_description?: string
          p_join_policy?: string
          p_max_players?: number
          p_rules?: Json
          p_title: string
          p_visibility?: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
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
      create_guild: {
        Args: {
          p_character_id: string
          p_description?: string
          p_name: string
          p_tag: string
        }
        Returns: Json
      }
      create_trade_offer: {
        Args: {
          p_from_character_id: string
          p_from_coins?: number
          p_items?: Json
          p_message?: string
          p_to_character_id: string
          p_to_coins?: number
        }
        Returns: Json
      }
      eldoria_attribute_modifier: { Args: { p_value: number }; Returns: number }
      eldoria_class_attribute_growth: {
        Args: { p_class_id: string }
        Returns: {
          charisma: number
          constitution: number
          dexterity: number
          intelligence: number
          strength: number
          wisdom: number
        }[]
      }
      eldoria_class_attributes: {
        Args: { p_class_id: string; p_level: number }
        Returns: {
          charisma: number
          constitution: number
          dexterity: number
          intelligence: number
          strength: number
          wisdom: number
        }[]
      }
      eldoria_combat_max_hp: {
        Args: { p_class_id: string; p_level: number }
        Returns: number
      }
      eldoria_combat_reward_coins: {
        Args: { p_loser_level: number; p_winner_level: number }
        Returns: number
      }
      eldoria_default_room_x: {
        Args: { p_character_id: string }
        Returns: number
      }
      eldoria_default_room_y: {
        Args: { p_character_id: string }
        Returns: number
      }
      eldoria_grant_experience: {
        Args: { p_character_id: string; p_xp: number }
        Returns: number
      }
      eldoria_own_character: {
        Args: { p_character_id: string }
        Returns: boolean
      }
      eldoria_primary_attribute: {
        Args: {
          p_class_id: string
          p_dexterity: number
          p_intelligence: number
          p_strength: number
        }
        Returns: number
      }
      eldoria_quest_view: {
        Args: { p_character_id: string; p_quest_id: string }
        Returns: Json
      }
      eldoria_sync_deliver_quests: {
        Args: { p_character_id: string }
        Returns: undefined
      }
      eldoria_xp_required_for_level: {
        Args: { p_level: number }
        Returns: number
      }
      ensure_character_attributes: {
        Args: { p_character_id: string }
        Returns: {
          character_id: string
          charisma: number
          constitution: number
          dexterity: number
          experience: number
          intelligence: number
          strength: number
          updated_at: string
          wisdom: number
        }
        SetofOptions: {
          from: "*"
          to: "character_attributes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      equip_item: {
        Args: { p_character_id: string; p_item_id: string }
        Returns: Json
      }
      execute_combat_action: {
        Args: {
          p_action_type: string
          p_character_id: string
          p_combat_id: string
          p_expected_version?: number | null
          p_target_character_id: string | null
        }
        Returns: {
          action_type: string
          character_id: string | null
          combat_id: string
          created_at: string
          damage: number
          healed: number
          id: string
          participant_id: string | null
          round_number: number | null
          target_character_id: string | null
          target_participant_id: string | null
          turn_version: number | null
        }
        SetofOptions: {
          from: "*"
          to: "combat_actions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_campaign: {
        Args: { p_campaign_id: string; p_character_id: string }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      get_character_progression: {
        Args: { p_character_id: string }
        Returns: {
          attributes: {
            charisma: number
            constitution: number
            dexterity: number
            intelligence: number
            strength: number
            wisdom: number
          }
          character_id: string
          experience: number
          level: number
          xp_for_current_level: number
          xp_for_next_level: number | null
        }
      }
      get_chat_messages: {
        Args: { p_channel_id: string; p_character_id: string; p_limit?: number }
        Returns: {
          channel_id: string
          character_id: string
          character_name: string
          content: string
          created_at: string
          id: string
        }[]
      }
      get_combat_lobby: { Args: { p_character_id: string }; Returns: {
          active_combat_id: string | null
          character: {
            attributes: {
              charisma: number
              constitution: number
              dexterity: number
              intelligence: number
              strength: number
              wisdom: number
            }
            class_id: string
            experience: number
            id: string
            level: number
            location_id: string | null
            location_name: string | null
            name: string
            xp_for_current_level: number
            xp_for_next_level: number | null
          }
          monsters: {
            coins_reward: number
            description: string
            id: string
            level: number
            max_hp: number
            name: string
            xp_reward: number
          }[]
          opponents: {
            class_id: string
            id: string
            level: number
            name: string
          }[]
        } }
      get_combat_state: { Args: { p_combat_id: string }; Returns: {
          actions: {
            action_type: string
            character_id: string | null
            combat_id: string
            created_at: string
            damage: number
            healed: number
            id: string
            participant_id: string | null
            round_number: number | null
            target_character_id: string | null
            target_participant_id: string | null
            turn_version: number | null
          }[]
          combat: {
            combat_kind: string
            current_round: number
            current_turn_character_id: string | null
            ended_at: string | null
            id: string
            location_id: string
            monster_id: string | null
            started_at: string
            status: string
            updated_at: string
            version: number
            winner_character_id: string | null
            location_name: string | null
          }
          logs: {
            combat_id: string
            created_at: string
            id: string
            message: string
          }[]
          participants: {
            character_id: string | null
            character_name: string
            charisma: number
            class_id: string
            coins_reward: number
            combat_id: string
            constitution: number
            current_hp: number
            dexterity: number
            id: string
            initiative: number
            intelligence: number
            is_alive: boolean
            is_fled: boolean
            joined_at: string
            level: number
            max_hp: number
            monster_id: string | null
            participant_kind: string
            strength: number
            turn_order: number
            wisdom: number
            xp_reward: number
          }[]
          reward: {
            character_id: string
            claimed: boolean
            coins: number
            combat_id: string
            created_at: string
            id: string
            item_id: string | null
          } | null
          xp_award: {
            character_id: string
            combat_id: string
            created_at: string
            levels_gained: number
            xp: number
          } | null
        } }
      get_equipment: { Args: { p_character_id: string }; Returns: Json }
      get_local_economy: { Args: { p_character_id: string }; Returns: Json }
      get_quests: { Args: { p_character_id: string }; Returns: {
          character: { id: string; level: number; name: string }
          location: { id: string; name: string | null }
          quests: {
            abandoned_at: string | null
            accept_block_reason: string | null
            accepted_at: string | null
            can_accept: boolean
            claimed_at: string | null
            completed_at: string | null
            description: string
            giver_name: string
            id: string
            objective_quantity: number
            objective_type: string
            progress: number
            required_level: number
            reward_coins: number
            reward_item_id: string | null
            reward_item_name: string | null
            reward_item_quantity: number
            reward_xp: number
            sort_order: number
            start_location_id: string
            start_location_name: string | null
            status: string
            target_item_id: string | null
            target_item_name: string | null
            target_location_id: string | null
            target_location_name: string | null
            target_monster_id: string | null
            target_monster_name: string | null
            title: string
          }[]
        } }
      get_room_state: {
        Args: { p_character_id: string; p_limit?: number }
        Returns: Json
      }
      get_social_state: { Args: { p_character_id: string }; Returns: Json }
      invite_campaign_member: {
        Args: {
          p_campaign_id: string
          p_character_id: string
          p_master_character_id: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      invite_to_guild: {
        Args: { p_character_id: string; p_target_character_id: string }
        Returns: Json
      }
      is_combat_participant_owner: {
        Args: { p_combat_id: string }
        Returns: boolean
      }
      is_guild_member_for_current_user: {
        Args: { p_guild_id: string }
        Returns: boolean
      }
      join_local_chat: {
        Args: { p_character_id: string; p_limit?: number }
        Returns: {
          channel: {
            id: string
            location_id: string
            name: string
            type: "location"
          }
          character: {
            class_id: string
            id: string
            level: number
            name: string
          }
          location: {
            id: string
            name: string
          }
          messages: {
            channel_id: string
            character_id: string
            character_name: string
            content: string
            created_at: string
            id: string
          }[]
          present: {
            character_id: string
            character_name: string
            class_id: string
            is_self: boolean
            last_seen_at: string | null
            level: number
            status: "idle" | "in_combat" | "offline" | "online"
          }[]
          server_time: string
        }
      }
      kick_guild_member: {
        Args: { p_character_id: string; p_target_character_id: string }
        Returns: Json
      }
      leave_campaign: {
        Args: { p_campaign_id: string; p_character_id: string }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      leave_guild: { Args: { p_character_id: string }; Returns: Json }
      leave_local_chat: {
        Args: { p_character_id: string }
        Returns: {
          character_id: string
          combat_id: string | null
          last_seen_at: string
          location_id: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_presence"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      list_campaigns: { Args: { p_character_id: string }; Returns: {
          mine: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }[]
          public_open: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }[]
        } }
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
      move_room_token: {
        Args: { p_character_id: string; p_x: number; p_y: number }
        Returns: Json
      }
      publish_campaign_event: {
        Args: {
          p_campaign_id: string
          p_character_id: string
          p_content: string
          p_event_type: string
          p_title: string | null
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      purchase_from_vendor: {
        Args: {
          p_character_id: string
          p_quantity: number
          p_vendor_item_id: string
        }
        Returns: {
          amount: number
          character_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_wallets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      register_ai_command: {
        Args: { p_character_id: string; p_prompt: string; p_session_id: string }
        Returns: {
          character_id: string
          created_at: string
          id: string
          prompt: string
          response: string
          session_id: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_commands"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      register_ai_provider: {
        Args: {
          p_endpoint: string
          p_kind: string
          p_model: string
          p_name: string
        }
        Returns: {
          created_at: string
          endpoint: string
          id: string
          is_enabled: boolean
          kind: string
          model: string
          name: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_providers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_campaign_member: {
        Args: {
          p_campaign_id: string
          p_character_id: string
          p_master_character_id: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      remove_friendship: {
        Args: { p_character_id: string; p_friendship_id: string }
        Returns: Json
      }
      request_friendship: {
        Args: { p_character_id: string; p_target_character_id: string }
        Returns: Json
      }
      request_join_campaign: {
        Args: { p_campaign_id: string; p_character_id: string }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      respond_campaign_invite: {
        Args: {
          p_accept: boolean
          p_campaign_id: string
          p_character_id: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      respond_friendship: {
        Args: {
          p_accept: boolean
          p_character_id: string
          p_friendship_id: string
        }
        Returns: Json
      }
      respond_guild_invite: {
        Args: { p_accept: boolean; p_character_id: string; p_invite_id: string }
        Returns: Json
      }
      respond_trade_offer: {
        Args: { p_accept: boolean; p_character_id: string; p_offer_id: string }
        Returns: Json
      }
      review_campaign_member: {
        Args: {
          p_approve: boolean
          p_campaign_id: string
          p_character_id: string
          p_master_character_id: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      search_campaign_invite_candidates: {
        Args: {
          p_campaign_id: string
          p_master_character_id: string
          p_query: string
        }
        Returns: {
          character_id: string
          character_name: string
          class_id: string
          level: number
        }[]
      }
      search_characters: {
        Args: { p_character_id: string; p_query: string }
        Returns: Json
      }
      send_chat_message: {
        Args: {
          p_channel_id: string
          p_character_id: string
          p_content: string
        }
        Returns: {
          channel_id: string
          character_id: string
          character_name: string
          content: string
          created_at: string
          id: string
        }
      }
      set_campaign_status: {
        Args: {
          p_campaign_id: string
          p_master_character_id: string
          p_status: string
        }
        Returns: {
          campaign: {
            active_member_count: number
            campaign_type: string
            created_at: string
            description: string
            id: string
            join_policy: string
            master_character_id: string
            master_name: string
            max_players: number
            my_role: string | null
            my_status: string | null
            pending_member_count: number
            rules: Json
            rules_version: number
            status: string
            title: string
            updated_at: string
            visibility: string
          }
          events: {
            actor_character_id: string
            actor_name: string
            campaign_id: string
            content: string
            created_at: string
            event_type: string
            id: string
            metadata: Json
            sequence: number
            title: string | null
          }[]
          members: {
            character_id: string
            character_name: string
            class_id: string
            joined_at: string | null
            level: number
            role: string
            status: string
          }[]
        }
      }
      set_guild_member_role: {
        Args: {
          p_character_id: string
          p_role: string
          p_target_character_id: string
        }
        Returns: Json
      }
      start_combat: {
        Args: {
          p_character_id: string
          p_location_id: string | null
          p_opponent_character_id: string
        }
        Returns: {
          combat_kind: string
          current_round: number
          current_turn_character_id: string | null
          ended_at: string | null
          id: string
          location_id: string
          monster_id: string | null
          started_at: string
          status: string
          updated_at: string
          version: number
          winner_character_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "combats"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_monster_combat: {
        Args: { p_character_id: string; p_monster_id: string }
        Returns: {
          combat_kind: string
          current_round: number
          current_turn_character_id: string | null
          ended_at: string | null
          id: string
          location_id: string
          monster_id: string | null
          started_at: string
          status: string
          updated_at: string
          version: number
          winner_character_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "combats"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transfer_coins: {
        Args: {
          p_amount: number
          p_from_character_id: string
          p_to_character_id: string
        }
        Returns: {
          amount: number
          character_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_wallets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transfer_guild_leadership: {
        Args: { p_character_id: string; p_new_leader_character_id: string }
        Returns: Json
      }
      unequip_item: {
        Args: { p_character_id: string; p_slot: string }
        Returns: Json
      }
      update_character_presence: {
        Args: {
          p_character_id: string
          p_combat_id: string | null
          p_location_id: string | null
          p_status: string
        }
        Returns: {
          character_id: string
          combat_id: string | null
          last_seen_at: string
          location_id: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "character_presence"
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
