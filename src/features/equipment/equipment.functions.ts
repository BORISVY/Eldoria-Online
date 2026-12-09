// Server functions do paper-doll de equipamentos.
// Autoridade no banco: get_equipment / equip_item / unequip_item
// (docs/sql/0014_eldoria_equipamentos_visuais.sql). Antes do SQL 0014, o
// HUD é montado do inventário legado real (degraded=true) e equipar
// informa a dependência em vez de fingir persistência.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { EquipmentState } from "./database";
import { legacySlotForItem } from "./rules";
import { equipItemSchema, getEquipmentSchema, unequipItemSchema } from "./schema";

export type EquipmentError = { ok: false; kind: "error"; reason: string };
export type EquipmentResult =
  { ok: true; kind: "equipment"; state: EquipmentState } | EquipmentError;
export type EquipActionResult =
  | { ok: true; kind: "equipped" | "unequipped"; item_id: string | null; slot: string | null }
  | EquipmentError;

type RpcError = { message?: string; code?: string } | null;

const DEGRADED_REASON =
  "Equipar/desequipar com persistência depende do SQL 0014. " +
  "O HUD abaixo mostra seu inventário real; os slots são a prévia visual.";

function isMissingEquipmentSchema(error: RpcError): boolean {
  const message = error?.message ?? "";
  return (
    error?.code === "PGRST202" ||
    message.includes("Could not find the function") ||
    message.includes("get_equipment") ||
    message.includes("equip_item") ||
    message.includes("unequip_item") ||
    message.includes("equipment_slot") ||
    message.includes("equipped_slot") ||
    message.includes("schema cache")
  );
}

function knownReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  const known = [
    "Sessão necessária",
    "Este personagem não está disponível na sua conta",
    "Item desconhecido",
    "Este item não pode ser equipado",
    "Você não possui este item",
    "Slot inválido",
  ];
  if (message && known.some((item) => message.startsWith(item))) return message;
  if (error) console.error("Erro de RPC de equipamentos", error);
  return fallback;
}

export const getEquipment = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getEquipmentSchema)
  .handler(async ({ data, context }): Promise<EquipmentResult> => {
    const supabase = context.supabase;
    const result = await supabase.rpc("get_equipment", {
      p_character_id: data.character_id,
    });
    if (!result.error && result.data) {
      const state = result.data as unknown as Omit<EquipmentState, "degraded">;
      return { ok: true, kind: "equipment", state: { ...state, degraded: false } };
    }
    if (!isMissingEquipmentSchema(result.error)) {
      return {
        ok: false,
        kind: "error",
        reason: knownReason(result.error, "Não foi possível carregar os equipamentos."),
      };
    }

    // Fallback legado: personagem + carteira + inventário reais.
    const [character, wallet, inventory, attributes] = await Promise.all([
      supabase
        .from("characters")
        .select("id,name,level,class_id,race,appearance")
        .eq("id", data.character_id)
        .eq("owner_id", context.userId)
        .single(),
      supabase
        .from("character_wallets")
        .select("amount")
        .eq("character_id", data.character_id)
        .maybeSingle(),
      supabase
        .from("character_inventory")
        .select("id,quantity,equipped,items(id,name,description,kind,value,weight)")
        .eq("character_id", data.character_id),
      supabase
        .from("character_attributes")
        .select("strength")
        .eq("character_id", data.character_id)
        .maybeSingle(),
    ]);
    if (character.error || !character.data) {
      return {
        ok: false,
        kind: "error",
        reason: "Este personagem não está disponível na sua conta.",
      };
    }
    const items = (inventory.data ?? [])
      .filter((row) => row.items)
      .map((row) => {
        const item = row.items as unknown as {
          id: string;
          name: string;
          description: string;
          kind: string;
          value: number;
          weight: number;
        };
        const slot = legacySlotForItem(item.id, item.kind);
        return {
          inventory_id: row.id,
          item_id: item.id,
          name: item.name,
          description: item.description,
          kind: item.kind,
          value: item.value,
          weight: Number(item.weight),
          equipment_slot: slot,
          quantity: row.quantity,
          equipped: row.equipped,
          equipped_slot: row.equipped ? slot : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const totalWeight =
      Math.round(items.reduce((sum, item) => sum + item.quantity * item.weight, 0) * 100) / 100;
    const state: EquipmentState = {
      character: character.data,
      coins: wallet.data?.amount ?? 0,
      capacity_kg: 20 + (attributes.data?.strength ?? 10) * 2,
      total_weight_kg: totalWeight,
      items,
      degraded: true,
      degraded_reason: DEGRADED_REASON,
    };
    return { ok: true, kind: "equipment", state };
  });

export const equipItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(equipItemSchema)
  .handler(async ({ data, context }): Promise<EquipActionResult> => {
    const result = await context.supabase.rpc("equip_item", {
      p_character_id: data.character_id,
      p_item_id: data.item_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: isMissingEquipmentSchema(result.error)
          ? DEGRADED_REASON
          : knownReason(result.error, "Não foi possível equipar o item."),
      };
    }
    const payload = result.data as unknown as {
      item_id: string;
      equipped_slot: string | null;
    };
    return {
      ok: true,
      kind: "equipped",
      item_id: payload.item_id,
      slot: payload.equipped_slot,
    };
  });

export const unequipItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(unequipItemSchema)
  .handler(async ({ data, context }): Promise<EquipActionResult> => {
    const result = await context.supabase.rpc("unequip_item", {
      p_character_id: data.character_id,
      p_slot: data.slot,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: isMissingEquipmentSchema(result.error)
          ? DEGRADED_REASON
          : knownReason(result.error, "Não foi possível desequipar o item."),
      };
    }
    const payload = result.data as unknown as { item_id: string | null };
    return { ok: true, kind: "unequipped", item_id: payload.item_id, slot: data.slot };
  });
