// Tipos da Economia Expandida (Fase 07 — Economia e recursos expandidos).
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão; enquanto o Lovable
// não regenerar os tipos com as tabelas de economia expandida, este módulo descreve o schema aplicado por
// `docs/sql/0005_eldoria_economy_expanded.sql`.
import type { SupabaseClient } from "@supabase/supabase-js";

export type EconomyExpandedDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      combat_rewards: {
        Row: {
          id: string;
          combat_id: string;
          character_id: string;
          coins: number;
          item_id: string | null;
          claimed: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          character_id: string;
          coins?: number;
          item_id?: string | null;
          claimed?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
          character_id?: string;
          coins?: number;
          item_id?: string | null;
          claimed?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      character_wallets: {
        Row: { character_id: string; amount: number; updated_at: string };
        Insert: { character_id: string; amount?: number; updated_at?: string };
        Update: { character_id?: string; amount?: number; updated_at?: string };
        Relationships: [];
      };
      combat_loot: {
        Row: {
          id: string;
          combat_id: string;
          item_id: string;
          quantity: number;
          dropped_by_character_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          combat_id: string;
          item_id: string;
          quantity?: number;
          dropped_by_character_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          combat_id?: string;
          item_id?: string;
          quantity?: number;
          dropped_by_character_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      npc_vendors: {
        Row: {
          id: string;
          name: string;
          location_id: string;
          description: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          location_id: string;
          description: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          location_id?: string;
          description?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      vendor_items: {
        Row: {
          id: string;
          vendor_id: string;
          item_id: string;
          price: number;
          stock: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          vendor_id: string;
          item_id: string;
          price?: number;
          stock?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          vendor_id?: string;
          item_id?: string;
          price?: number;
          stock?: number;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_combat_reward: {
        Args: { p_reward_id: string; p_character_id: string };
        Returns: EconomyExpandedDatabase["public"]["Tables"]["combat_rewards"]["Row"];
      };
      purchase_from_vendor: {
        Args: { p_character_id: string; p_vendor_item_id: string; p_quantity: number };
        Returns: EconomyExpandedDatabase["public"]["Tables"]["character_wallets"]["Row"];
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

export type EconomyExpandedClient = SupabaseClient<EconomyExpandedDatabase>;

export type CombatReward = EconomyExpandedDatabase["public"]["Tables"]["combat_rewards"]["Row"];
export type CombatLoot = EconomyExpandedDatabase["public"]["Tables"]["combat_loot"]["Row"];
export type NpcVendor = EconomyExpandedDatabase["public"]["Tables"]["npc_vendors"]["Row"];
export type VendorItem = EconomyExpandedDatabase["public"]["Tables"]["vendor_items"]["Row"];
export type CharacterWallet =
  EconomyExpandedDatabase["public"]["Tables"]["character_wallets"]["Row"];

/** O cliente autenticado do Supabase conhece o schema até a Fase 06; este cast isolado adiciona a economia expandida. */
export function economyExpandedClient(client: unknown): EconomyExpandedClient {
  return client as EconomyExpandedClient;
}
