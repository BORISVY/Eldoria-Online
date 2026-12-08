// Tipos da Economia Expandida (Fase 07), derivados do schema sincronizado em
// `src/integrations/supabase/types.ts`
// (docs/sql/0005_eldoria_economy_expanded.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RpcReturns } from "@/integrations/rpc-returns";
import type { Database, Tables } from "@/integrations/supabase/types";

export type EconomyExpandedDatabase = Database;
export type EconomyExpandedClient = SupabaseClient<Database>;

export type CombatReward = Tables<"combat_rewards">;
export type CombatLoot = Tables<"combat_loot">;
export type NpcVendor = Tables<"npc_vendors">;
export type VendorItem = Tables<"vendor_items">;
export type CharacterWallet = Tables<"character_wallets">;
