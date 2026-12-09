// Regras puras do paper-doll de equipamentos.
// Slots e ícones são apresentação; posse/slot/unicidade são validados pela
// RPC equip_item/unequip_item (docs/sql/0014_eldoria_equipamentos_visuais.sql).
// Nenhum stat de combate é derivado de item nesta fase.

export const EQUIPMENT_SLOTS = [
  "head",
  "chest",
  "legs",
  "feet",
  "main_hand",
  "off_hand",
  "cape",
  "ring",
  "mount",
  "bag",
] as const;

export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export const SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: "Cabeça",
  chest: "Peito",
  legs: "Pernas",
  feet: "Botas",
  main_hand: "Arma principal",
  off_hand: "Mão secundária",
  cape: "Capa",
  ring: "Anel",
  mount: "Montaria",
  bag: "Bolsa",
};

/** Glifo estilizado por slot (sem assets externos). */
export const SLOT_GLYPHS: Record<EquipmentSlot, string> = {
  head: "⛑",
  chest: "🛡",
  legs: "👖",
  feet: "🥾",
  main_hand: "🗡",
  off_hand: "🛡",
  cape: "🧥",
  ring: "💍",
  mount: "🐎",
  bag: "🎒",
};

/** Glifo por tipo de item do catálogo (kind). */
export function itemGlyph(kind: string, slot?: string | null): string {
  if (slot && slot in SLOT_GLYPHS) return SLOT_GLYPHS[slot as EquipmentSlot];
  switch (kind) {
    case "arma":
      return "🗡";
    case "armadura":
      return "🛡";
    case "poção":
      return "🧪";
    case "comida":
      return "🍞";
    case "material":
      return "🪢";
    case "joia":
      return "💎";
    case "chave":
      return "🗝";
    case "livro":
      return "📖";
    default:
      return "✦";
  }
}

/**
 * Slot provável de itens legados (antes do SQL 0014 não há equipment_slot).
 * Só apresentação no HUD degradado; equipar de verdade exige o SQL 0014.
 */
export function legacySlotForItem(itemId: string, kind: string): EquipmentSlot | null {
  const known: Record<string, EquipmentSlot> = {
    "adaga-de-ferro": "main_hand",
    "gibao-de-couro": "chest",
    "elmo-de-ferro": "head",
    "calcas-de-couro": "legs",
    "botas-de-viagem": "feet",
    "escudo-de-madeira": "off_hand",
    "capa-do-viajante": "cape",
    "anel-de-bronze": "ring",
  };
  if (known[itemId]) return known[itemId];
  if (kind === "arma") return "main_hand";
  if (kind === "armadura") return "chest";
  return null;
}

export function isEquipmentSlot(value: string): value is EquipmentSlot {
  return (EQUIPMENT_SLOTS as readonly string[]).includes(value);
}

export function formatWeight(kg: number): string {
  return `${kg.toFixed(kg % 1 === 0 ? 0 : 2).replace(".", ",")} kg`;
}
