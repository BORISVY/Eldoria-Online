// Server functions para a economia expandida de Eldoria (Fase 07 — Economia e recursos expandidos).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { economyExpandedClient } from "./database";
import { claimCombatRewardSchema, purchaseFromVendorSchema } from "./schema";
import { authorizeClaimReward, authorizePurchase } from "./rules";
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

export const claimCombatReward = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(claimCombatRewardSchema)
  .handler(async ({ data, context }) => {
    const economy = economyExpandedClient(context.supabase as unknown);

    const [character, reward] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      economy.from("combat_rewards").select("*").eq("id", data.reward_id).single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (reward.error || !reward.data) {
      return { ok: false, kind: "error", reason: "Recompensa não encontrada." };
    }

    const authorized = authorizeClaimReward({
      rewardClaimed: reward.data.claimed,
      characterOwnsReward: reward.data.character_id === data.character_id,
      characterExists: true,
      coins: reward.data.coins,
      hasItem: reward.data.item_id !== null,
    });
    if (!authorized.ok) {
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await economy.rpc("claim_combat_reward", {
      p_reward_id: data.reward_id,
      p_character_id: data.character_id,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível reclamar a recompensa.",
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
    const economy = economyExpandedClient(context.supabase as unknown);

    const [character, vendorItem, wallet] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      economy.from("vendor_items").select("*").eq("id", data.vendor_item_id).single(),
      economy
        .from("character_wallets")
        .select("amount")
        .eq("character_id", data.character_id)
        .single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (vendorItem.error || !vendorItem.data) {
      return { ok: false, kind: "error", reason: "Item não encontrado neste vendedor." };
    }

    const authorized = authorizePurchase({
      characterExists: true,
      vendorItemExists: true,
      stockSufficient: vendorItem.data.stock === -1 || vendorItem.data.stock >= data.quantity,
      balanceSufficient: (wallet.data?.amount ?? 0) >= vendorItem.data.price * data.quantity,
      quantity: data.quantity,
    });
    if (!authorized.ok) {
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await economy.rpc("purchase_from_vendor", {
      p_character_id: data.character_id,
      p_vendor_item_id: data.vendor_item_id,
      p_quantity: data.quantity,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível concluir a compra.",
      };
    }

    return {
      ok: true,
      kind: "purchase_completed",
      wallet: {
        character_id: result.data.character_id,
        amount: result.data.amount,
      },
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
    const economy = economyExpandedClient(context.supabase as unknown);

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
    const economy = economyExpandedClient(context.supabase as unknown);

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
