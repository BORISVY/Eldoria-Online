// Tipos da Economia (Fase 05).
// `src/integrations/supabase/types.ts` é gerado e não deve ser editado à mão; enquanto o Lovable
// não regenerar os tipos com as tabelas de economia, este módulo descreve o schema aplicado por
// `docs/sql/0003_eldoria_economy.sql`.
import type { SupabaseClient } from "@supabase/supabase-js";

export type EconomyDatabase = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      character_wallets: {
        Row: { character_id: string; amount: number; updated_at: string };
        Insert: { character_id: string; amount?: number; updated_at?: string };
        Update: { character_id?: string; amount?: number; updated_at?: string };
        Relationships: [];
      };
      items: {
        Row: {
          id: string;
          name: string;
          description: string;
          kind: string;
          value: number;
          weight: number;
          created_at: string;
        };
        Insert: {
          id: string;
          name: string;
          description: string;
          kind: string;
          value?: number;
          weight?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          kind?: string;
          value?: number;
          weight?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      character_inventory: {
        Row: {
          id: string;
          character_id: string;
          item_id: string;
          quantity: number;
          equipped: boolean;
          acquired_at: string;
        };
        Insert: {
          id?: string;
          character_id: string;
          item_id: string;
          quantity?: number;
          equipped?: boolean;
          acquired_at?: string;
        };
        Update: {
          id?: string;
          character_id?: string;
          item_id?: string;
          quantity?: number;
          equipped?: boolean;
          acquired_at?: string;
        };
        Relationships: [];
      };
      character_transactions: {
        Row: {
          id: string;
          from_character_id: string | null;
          to_character_id: string;
          amount: number;
          item_id: string | null;
          kind: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          from_character_id?: string | null;
          to_character_id: string;
          amount?: number;
          item_id?: string | null;
          kind: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          from_character_id?: string | null;
          to_character_id?: string;
          amount?: number;
          item_id?: string | null;
          kind?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      transfer_coins: {
        Args: { p_from_character_id: string; p_to_character_id: string; p_amount: number };
        Returns: EconomyDatabase["public"]["Tables"]["character_wallets"]["Row"];
      };
      add_coins: {
        Args: { p_character_id: string; p_amount: number };
        Returns: EconomyDatabase["public"]["Tables"]["character_wallets"]["Row"];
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

export type EconomyClient = SupabaseClient<EconomyDatabase>;

export type CharacterWallet = EconomyDatabase["public"]["Tables"]["character_wallets"]["Row"];
export type Item = EconomyDatabase["public"]["Tables"]["items"]["Row"];
export type CharacterInventory = EconomyDatabase["public"]["Tables"]["character_inventory"]["Row"];
export type CharacterTransaction =
  EconomyDatabase["public"]["Tables"]["character_transactions"]["Row"];

/** O cliente autenticado do Supabase conhece o schema até a Fase 04; este cast isolado adiciona a economia. */
export function economyClient(client: unknown): EconomyClient {
  return client as EconomyClient;
}
