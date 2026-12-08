// Server functions para a economia de Eldoria (Fase 05 — Economia e recursos).
// Toda validação de estado e escrita no banco acontece aqui, nunca no cliente.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { economyClient } from "./database";
import { transferSchema, addCoinsSchema } from "./schema";
import { authorizeTransfer, authorizeAddCoins } from "./rules";
import { z } from "zod";

export type EconomyResult =
  | { ok: true; kind: "wallet"; characterId: string; amount: number }
  | {
      ok: true;
      kind: "inventory";
      items: Array<{
        item: { id: string; name: string; description: string; kind: string; value: number };
        quantity: number;
        equipped: boolean;
      }>;
    }
  | {
      ok: true;
      kind: "transactions";
      transactions: Array<{
        id: string;
        from: string | null;
        to: string;
        amount: number;
        kind: string;
        created_at: string;
      }>;
    }
  | { ok: true; kind: "transfer"; message: string; fromBalance: number; toBalance: number }
  | { ok: false; kind: "error"; reason: string };

export type WalletResult = Extract<EconomyResult, { kind: "wallet" }>;
export type InventoryResult = Extract<EconomyResult, { kind: "inventory" }>;
export type TransactionsResult = Extract<EconomyResult, { kind: "transactions" }>;
export type TransferResult = Extract<EconomyResult, { kind: "transfer" }>;

export const getWallet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      character_id: z.string().uuid("Personagem inválido."),
    }),
  )
  .handler(async ({ data, context }) => {
    const economy = economyClient(context.supabase);

    const [wallet, character] = await Promise.all([
      economy.from("character_wallets").select("*").eq("character_id", data.character_id).single(),
      context.supabase
        .from("characters")
        .select("id,name,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (wallet.error) {
      // Ainda não tem carteira: retorna saldo zero sem criar (a carteira é criada pelo trigger).
      return { ok: true, kind: "wallet", characterId: data.character_id, amount: 0 };
    }

    return { ok: true, kind: "wallet", characterId: data.character_id, amount: wallet.data.amount };
  });

export const getInventory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      character_id: z.string().uuid("Personagem inválido."),
    }),
  )
  .handler(async ({ data, context }) => {
    const economy = economyClient(context.supabase);

    const [character, inventory] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      economy
        .from("character_inventory")
        .select("*, items(*)")
        .eq("character_id", data.character_id)
        .order("acquired_at", { ascending: false }),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (inventory.error) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar o inventário." };
    }

    const items = (inventory.data ?? []).map((row) => ({
      item: ((row as unknown as Record<string, unknown>)["items"] ?? {
        id: "",
        name: "",
        description: "",
        kind: "outro",
        value: 0,
      }) as {
        id: string;
        name: string;
        description: string;
        kind: string;
        value: number;
      },
      quantity: row.quantity,
      equipped: row.equipped,
    }));

    return { ok: true, kind: "inventory", items };
  });

export const getTransactions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      character_id: z.string().uuid("Personagem inválido."),
      limit: z.number().int().min(1).max(100).default(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const economy = economyClient(context.supabase);

    const [character, transactions] = await Promise.all([
      context.supabase
        .from("characters")
        .select("id,owner_id")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      economy
        .from("character_transactions")
        .select("*")
        .or(`from_character_id.eq.${data.character_id},to_character_id.eq.${data.character_id}`)
        .order("created_at", { ascending: false })
        .limit(data.limit ?? 20),
    ]);

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (transactions.error) {
      return { ok: false, kind: "error", reason: "Não foi possível carregar as transações." };
    }

    return {
      ok: true,
      kind: "transactions",
      transactions: (transactions.data ?? []).map((row) => ({
        id: row.id,
        from: row.from_character_id,
        to: row.to_character_id,
        amount: row.amount,
        kind: row.kind,
        created_at: row.created_at,
      })),
    };
  });

export const transferCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(transferSchema)
  .handler(async ({ data, context }) => {
    const economy = economyClient(context.supabase);

    const [fromWallet, fromCharacter, toCharacter] = await Promise.all([
      economy
        .from("character_wallets")
        .select("*")
        .eq("character_id", data.from_character_id)
        .single(),
      context.supabase
        .from("characters")
        .select("id,name,owner_id")
        .eq("id", data.from_character_id)
        .eq("owner_id", context.userId)
        .single(),
      context.supabase.from("characters").select("id,name").eq("id", data.to_character_id).single(),
    ]);

    if (fromCharacter.error || !fromCharacter.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    if (toCharacter.error || !toCharacter.data) {
      return { ok: false, kind: "error", reason: "O personagem de destino não existe." };
    }
    if (data.from_character_id === data.to_character_id) {
      return {
        ok: false,
        kind: "error",
        reason: "Não é possível transferir moeda para o próprio personagem.",
      };
    }

    const authorized = authorizeTransfer({
      senderBalance: fromWallet.data?.amount ?? 0,
      recipientExists: true,
      sameCharacter: false,
      amount: data.amount,
    });
    if (!authorized.ok) {
      if (authorized.reason === "Saldo insuficiente para concluir a transferência.") {
        return {
          ok: false,
          kind: "error",
          reason: "Saldo insuficiente para concluir a transferência.",
        };
      }
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await economy.rpc("transfer_coins", {
      p_from_character_id: data.from_character_id,
      p_to_character_id: data.to_character_id,
      p_amount: data.amount,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível concluir a transferência.",
      };
    }

    const fromBalance = result.data.amount;
    const toWallet = await economy
      .from("character_wallets")
      .select("amount")
      .eq("character_id", data.to_character_id)
      .single();

    return {
      ok: true,
      kind: "transfer",
      message: `${data.amount} moedas transferidas de ${fromCharacter.data.name} para ${toCharacter.data.name}.`,
      fromBalance,
      toBalance: toWallet.data?.amount ?? 0,
    };
  });

export const addCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(addCoinsSchema)
  .handler(async ({ data, context }) => {
    const economy = economyClient(context.supabase);

    const character = await context.supabase
      .from("characters")
      .select("id,owner_id")
      .eq("id", data.character_id)
      .eq("owner_id", context.userId)
      .single();

    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }

    const authorized = authorizeAddCoins({ characterExists: true, amount: data.amount });
    if (!authorized.ok) {
      return { ok: false, kind: "error", reason: authorized.reason };
    }

    const result = await economy.rpc("add_coins", {
      p_character_id: data.character_id,
      p_amount: data.amount,
    });

    if (result.error) {
      return {
        ok: false,
        kind: "error",
        reason: result.error.message ?? "Não foi possível adicionar moeda.",
      };
    }

    return { ok: true, kind: "wallet", characterId: data.character_id, amount: result.data.amount };
  });
