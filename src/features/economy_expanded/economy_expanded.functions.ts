// Server functions para a economia expandida de Eldoria (Fase 07 — Economia e recursos expandidos).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { claimCombatRewardSchema, purchaseFromVendorSchema } from "./schema";
import { z } from "zod";

export type EconomyExpandedResult =
  | {
      ok: true;
      kind: "reward_claimed";
      reward: { id: string; coins: number; item_id: string | null; claimed: boolean };
    }
  | { ok: true; kind: "purchase_completed"; wallet: { character_id: string; amount: number } }
  | { ok: false; kind: "error"; reason: string };

export type CombatRewardsResult =
  | {
      ok: true;
      kind: "rewards_list";
      rewards: Array<{
        id: string;
        combat_id: string;
        character_id: string;
        coins: number;
        item_id: string | null;
        claimed: boolean;
        created_at: string;
      }>;
    }
  | { ok: false; kind: "error"; reason: string };

export type NpcVendorsResult =
  | {
      ok: true;
      kind: "vendors_list";
      vendors: Array<{
        id: string;
        name: string;
        location_id: string;
        description: string;
        created_at: string;
      }>;
      items: Array<{
        id: string;
        vendor_id: string;
        item_id: string;
        price: number;
        stock: number;
        created_at: string;
      }>;
    }
  | { ok: false; kind: "error"; reason: string };

export type LocalShopItem = {
  id: string;
  item_id: string;
  name: string;
  description: string;
  kind: string;
  price: number;
  stock: number;
};

export type LocalEconomy = {
  character: { id: string; name: string; level: number };
  location: { id: string; name: string };
  balance: number;
  vendors: Array<{
    id: string;
    name: string;
    description: string;
    location_id: string;
    items: LocalShopItem[];
  }>;
  pending_rewards: Array<{
    id: string;
    combat_id: string;
    coins: number;
    item_id: string | null;
    item_name: string | null;
    created_at: string;
  }>;
};

export type LocalEconomyResult =
  | { ok: true; kind: "local_economy"; economy: LocalEconomy }
  | { ok: false; kind: "error"; reason: string };

export const getLocalEconomy = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ character_id: z.string().uuid("Personagem inválido.") }))
  .handler(async ({ data, context }): Promise<LocalEconomyResult> => {
    const result = await callRpc(context.supabase, "get_local_economy", {
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason:
          result.error?.message ??
          "Não foi possível carregar a loja local. Verifique se o SQL 0009 foi aplicado.",
      };
    }
    return { ok: true, kind: "local_economy", economy: result.data as unknown as LocalEconomy };
  });

export const claimCombatReward = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(claimCombatRewardSchema)
  .handler(async ({ data, context }) => {
    // A RPC valida dono e resgate único atomicamente.
    const result = await callRpc(context.supabase, "claim_combat_reward", {
      p_reward_id: data.reward_id,
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: result.error?.message || "Não foi possível reclamar a recompensa.",
      };
    }
    return {
      ok: true,
      kind: "reward_claimed",
      reward: {
        id: result.data.id,
        coins: result.data.coins,
        item_id: result.data.item_id,
        claimed: result.data.claimed,
      },
    };
  });

export const purchaseFromVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(purchaseFromVendorSchema)
  .handler(async ({ data, context }) => {
    // A RPC valida dono, local do vendedor, estoque e saldo atomicamente.
    const result = await callRpc(context.supabase, "purchase_from_vendor", {
      p_character_id: data.character_id,
      p_vendor_item_id: data.vendor_item_id,
      p_quantity: data.quantity,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: result.error?.message || "Não foi possível concluir a compra.",
      };
    }
    return {
      ok: true,
      kind: "purchase_completed",
      wallet: { character_id: result.data.character_id, amount: result.data.amount },
    };
  });

export const getCombatRewards = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      character_id: z.string().uuid("Personagem inválido."),
    }),
  )
  .handler(async ({ data, context }) => {
    const economy = context.supabase;

    const [character, rewards] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      economy
        .from("combat_rewards")
        .select("*")
        .eq("character_id", data.character_id)
        .order("created_at", { ascending: false }),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (rewards.error) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar as recompensas." };
    }

    return {
      ok: true,
      kind: "rewards_list",
      rewards: (rewards.data ?? []).map((r) => ({
        id: r.id,
        combat_id: r.combat_id,
        character_id: r.character_id,
        coins: r.coins,
        item_id: r.item_id,
        claimed: r.claimed,
        created_at: r.created_at,
      })),
    };
  });

export const getNpcVendors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const economy = context.supabase;

    const [vendors, vendorItems] = await Promise.all([
      economy.from("npc_vendors").select("*").order("name"),
      economy.from("vendor_items").select("*"),
    ]);

    if (vendors.error || vendorItems.error) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar os vendedores." };
    }

    return {
      ok: true,
      kind: "vendors_list",
      vendors: (vendors.data ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        location_id: v.location_id,
        description: v.description,
        created_at: v.created_at,
      })),
      items: (vendorItems.data ?? []).map((i) => ({
        id: i.id,
        vendor_id: i.vendor_id,
        item_id: i.item_id,
        price: i.price,
        stock: i.stock,
        created_at: i.created_at,
      })),
    };
  });
