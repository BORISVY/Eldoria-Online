import { describe, expect, it } from "vitest";
import {
  attributeModifier,
  attributesForClass,
  damageWithAttributes,
  healWithAttributes,
  levelForExperience,
  pvpXpReward,
  xpForNextLevel,
  xpRequiredForLevel,
} from "@/features/progression/rules";
import { maxHpFor } from "@/features/combat/rules";

describe("atributos por classe", () => {
  it("inicializa classes com atributos coerentes", () => {
    expect(attributesForClass("warrior", 1).strength).toBe(16);
    expect(attributesForClass("mage", 1).intelligence).toBe(16);
    expect(attributesForClass("archer", 1).dexterity).toBe(16);
  });

  it("cresce deterministicamente por nível com teto", () => {
    expect(attributesForClass("warrior", 3)).toMatchObject({ strength: 20, constitution: 17 });
    expect(attributesForClass("mage", 60).intelligence).toBe(40);
    expect(attributesForClass("desconhecida", 1).strength).toBe(16);
  });
});

describe("progressão de XP", () => {
  it("usa limiares acumulados quadráticos", () => {
    expect(xpRequiredForLevel(1)).toBe(0);
    expect(xpRequiredForLevel(2)).toBe(100);
    expect(xpRequiredForLevel(3)).toBe(400);
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(60)).toBeNull();
  });

  it("deriva nível do XP acumulado", () => {
    expect(levelForExperience(0)).toBe(1);
    expect(levelForExperience(99)).toBe(1);
    expect(levelForExperience(100)).toBe(2);
    expect(levelForExperience(450)).toBe(3);
  });

  it("calcula XP PvP com bônus por oponente mais forte e teto", () => {
    expect(pvpXpReward(1, 1)).toBe(35);
    expect(pvpXpReward(1, 5)).toBe(95);
    expect(pvpXpReward(1, 60)).toBe(500);
  });
});

describe("dano, cura e HP por atributos", () => {
  it("limita o modificador de atributo", () => {
    expect(attributeModifier(1)).toBe(-2);
    expect(attributeModifier(10)).toBe(0);
    expect(attributeModifier(16)).toBe(3);
    expect(attributeModifier(40)).toBe(6);
  });

  it("usa atributo primário da classe e defesa de constituição", () => {
    const mage = attributesForClass("mage", 1);
    expect(damageWithAttributes(8, "mage", mage, 10)).toBe(11);
    expect(damageWithAttributes(8, "mage", mage, 18)).toBe(9);
    expect(damageWithAttributes(1, "warrior", attributesForClass("mage", 1), 40)).toBe(1);
  });

  it("cura com sabedoria e HP máximo com constituição", () => {
    expect(healWithAttributes(10, 14)).toBe(12);
    expect(maxHpFor("warrior", 1, 15)).toBe(47);
    expect(maxHpFor("warrior", 1)).toBe(42);
  });
});
