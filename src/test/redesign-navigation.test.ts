import { describe, expect, it } from "vitest";

import { isNavActive, NAV_GROUPS } from "@/components/game/nav";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";

const characterA = "11111111-1111-4111-8111-111111111111";
const characterB = "22222222-2222-4222-8222-222222222222";

describe("redesign: navegação da mesa", () => {
  it("agrupa todas as rotas reais sem duplicar destinos", () => {
    const destinations = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.to));
    expect(destinations).toEqual([
      "/room",
      "/world",
      "/commands",
      "/chat",
      "/combat",
      "/characters",
      "/quests",
      "/economy",
      "/campaigns",
      "/ai-settings",
    ]);
    expect(new Set(destinations).size).toBe(destinations.length);
  });

  it("marca a ficha ativa também na rota do personagem", () => {
    expect(isNavActive("/character/abc", "/characters")).toBe(true);
    expect(isNavActive("/characters/new", "/characters")).toBe(true);
    expect(isNavActive("/world", "/characters")).toBe(false);
    expect(isNavActive("/combat", "/combat")).toBe(true);
  });
});

describe("redesign: deep-link de personagem", () => {
  it("aceita somente uuid no parâmetro character", () => {
    expect(validateCharacterSearch({ character: characterA })).toEqual({
      character: characterA,
    });
    expect(validateCharacterSearch({ character: "não-é-uuid" })).toEqual({});
    expect(validateCharacterSearch({})).toEqual({});
  });

  it("abre no personagem pedido quando ele é da conta", () => {
    const characters = [{ id: characterA }, { id: characterB }];
    expect(pickInitialCharacterId(characters, characterB)).toBe(characterB);
    expect(pickInitialCharacterId(characters, "33333333-3333-4333-8333-333333333333")).toBe(
      characterA,
    );
    expect(pickInitialCharacterId([], characterA)).toBeNull();
  });
});
