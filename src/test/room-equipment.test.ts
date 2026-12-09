import { describe, expect, it } from "vitest";
import {
  EQUIPMENT_SLOTS,
  formatWeight,
  isEquipmentSlot,
  itemGlyph,
  legacySlotForItem,
} from "@/features/equipment/rules";
import {
  clampTokenPosition,
  defaultTokenPosition,
  locationSeed,
  mapThemeForKind,
  moveTokenBy,
  seededRandom,
} from "@/features/room/rules";

describe("sala unificada: posições de token", () => {
  it("limita a posição dentro do mapa", () => {
    expect(clampTokenPosition({ x: -10, y: 140 })).toEqual({ x: 3, y: 97 });
    expect(clampTokenPosition({ x: 50.126, y: 40 })).toEqual({ x: 50.13, y: 40 });
    expect(clampTokenPosition({ x: Number.NaN, y: Number.POSITIVE_INFINITY })).toEqual({
      x: 50,
      y: 50,
    });
  });

  it("posição inicial é determinística por personagem", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(defaultTokenPosition(id)).toEqual(defaultTokenPosition(id));
    const position = defaultTokenPosition(id);
    expect(position.x).toBeGreaterThanOrEqual(20);
    expect(position.x).toBeLessThanOrEqual(80);
    expect(position.y).toBeGreaterThanOrEqual(28);
    expect(position.y).toBeLessThanOrEqual(72);
  });

  it("mover por teclado respeita os limites", () => {
    expect(moveTokenBy({ x: 96, y: 4 }, 6, -6)).toEqual({ x: 97, y: 3 });
  });
});

describe("sala unificada: mapa determinístico", () => {
  it("seed e aleatório são estáveis para o mesmo local", () => {
    const seed = locationSeed("praca-do-juramento", "Praça do Juramento");
    expect(seed).toBe(locationSeed("praca-do-juramento", "Praça do Juramento"));
    const first = seededRandom(seed);
    const second = seededRandom(seed);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("tema visual segue o tipo real do local", () => {
    expect(mapThemeForKind("floresta").decoration).toBe("trees");
    expect(mapThemeForKind("caverna").decoration).toBe("crystals");
    expect(mapThemeForKind(null).decoration).toBe("stones");
    expect(mapThemeForKind("desconhecido").label).toBe("praça");
  });
});

describe("equipamentos: slots e itens legados", () => {
  it("expõe os 10 slots do paper-doll", () => {
    expect(EQUIPMENT_SLOTS).toHaveLength(10);
    expect(isEquipmentSlot("main_hand")).toBe(true);
    expect(isEquipmentSlot("weapon")).toBe(false);
  });

  it("mapeia itens conhecidos e tipos legados", () => {
    expect(legacySlotForItem("adaga-de-ferro", "arma")).toBe("main_hand");
    expect(legacySlotForItem("gibao-de-couro", "armadura")).toBe("chest");
    expect(legacySlotForItem("escudo-de-madeira", "armadura")).toBe("off_hand");
    expect(legacySlotForItem("pocao-de-cura-menor", "poção")).toBeNull();
  });

  it("glifo e peso são apresentáveis", () => {
    expect(itemGlyph("poção")).toBe("🧪");
    expect(itemGlyph("armadura", "head")).toBe("⛑");
    expect(formatWeight(2.5)).toBe("2,50 kg");
    expect(formatWeight(40)).toBe("40 kg");
  });
});
