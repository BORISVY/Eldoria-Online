// Tipos da Economia (Fase 05), derivados do schema sincronizado em
// `src/integrations/supabase/types.ts` (docs/sql/0003_eldoria_economy.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RpcReturns } from "@/integrations/rpc-returns";
import type { Database, Tables } from "@/integrations/supabase/types";

export type EconomyDatabase = Database;
export type EconomyClient = SupabaseClient<Database>;

export type CharacterWallet = Tables<"character_wallets">;
export type Item = Tables<"items">;
export type CharacterInventory = Tables<"character_inventory">;
export type CharacterTransaction = Tables<"character_transactions">;
