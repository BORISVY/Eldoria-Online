import { describe, expect, it } from "vitest";

import {
  attackDamage,
  healAmount,
  rollInitiative,
  sortByInitiative,
  activeParticipants,
  combatEnded,
  combatWinner,
  applyDamage,
  applyHeal,
  nextTurn,
  actionMessage,
  canAct,
  maxHpFor,
  validateActionTarget,
  winnerAfterAction,
  type CombatParticipantSummary,
} from "@/features/combat/rules";

const p1: CombatParticipantSummary = {
  character_id: "hero",
  current_hp: 30,
  max_hp: 30,
  initiative: 15,
  is_alive: true,
  is_fled: false,
};
const p2: CombatParticipantSummary = {
  character_id: "goblin",
  current_hp: 20,
  max_hp: 20,
  initiative: 10,
  is_alive: true,
  is_fled: false,
};

describe("regras de combate", () => {
  it("calcula dano de ataque entre 6 e 11", () => {
    for (let i = 0; i < 100; i++) {
      const dmg = attackDamage();
      expect(dmg).toBeGreaterThanOrEqual(6);
      expect(dmg).toBeLessThanOrEqual(11);
    }
  });

  it("calcula cura entre 9 e 14", () => {
    for (let i = 0; i < 100; i++) {
      const heal = healAmount();
      expect(heal).toBeGreaterThanOrEqual(9);
      expect(heal).toBeLessThanOrEqual(14);
    }
  });

  it("calcula iniciativa entre 1 e 20", () => {
    for (let i = 0; i < 100; i++) {
      const init = rollInitiative();
      expect(init).toBeGreaterThanOrEqual(1);
      expect(init).toBeLessThanOrEqual(20);
    }
  });

  it("ordena participantes por iniciativa (maior primeiro)", () => {
    const sorted = sortByInitiative([p2, p1]);
    expect(sorted.map((p) => p.character_id)).toEqual(["hero", "goblin"]);
  });

  it("desempate por ID quando iniciativa é igual", () => {
    const tied = sortByInitiative([
      { ...p2, initiative: 15 },
      { ...p1, initiative: 15 },
    ]);
    expect(tied.map((p) => p.character_id)).toEqual(["goblin", "hero"]);
  });

  it("lista participantes ativos (vivos e não fugidos)", () => {
    const participants = [
      p1,
      { ...p2, is_alive: false },
      { ...p2, character_id: "fugiu", is_fled: true },
    ];
    expect(activeParticipants(participants).map((p) => p.character_id)).toEqual(["hero"]);
  });

  it("detecta fim de combate quando não há participantes ativos", () => {
    expect(combatEnded([{ ...p1, is_alive: false }])).toBe(true);
    expect(
      combatEnded([
        { ...p1, is_alive: false },
        { ...p2, is_alive: false },
      ]),
    ).toBe(true);
  });

  it("detecta fim de combate quando resta apenas um ativo", () => {
    expect(combatEnded([p1, { ...p2, is_alive: false }])).toBe(true);
  });

  it("determina o vencedor quando resta um ativo", () => {
    expect(combatWinner([p1, { ...p2, is_alive: false }])).toBe("hero");
    expect(combatWinner([p1, p2])).toBeNull();
  });

  it("aplica dano respeitando zero mínimo", () => {
    const { participants, defeated } = applyDamage([p1, p2], "goblin", 25);
    const goblin = participants.find((p) => p.character_id === "goblin");
    expect(goblin?.current_hp).toBe(0);
    expect(goblin?.is_alive).toBe(false);
    expect(defeated).toBe(true);
  });

  it("aplica cura respeitando o máximo de HP", () => {
    const wounded = { ...p1, current_hp: 25 };
    const participants = applyHeal([wounded, p2], "hero", 10);
    const hero = participants.find((p) => p.character_id === "hero");
    expect(hero?.current_hp).toBe(30);
  });

  it("avança para o próximo turno na ordem de iniciativa", () => {
    const first = nextTurn([p1, p2], null);
    expect(first.current_character_id).toBe("hero");
    expect(first.round).toBe(1);

    const second = nextTurn([p1, p2], "hero");
    expect(second.current_character_id).toBe("goblin");
    expect(second.round).toBe(1);
  });

  it("volta ao primeiro participante após o último e avança a rodada", () => {
    const wrapped = nextTurn([p1, p2], "goblin", 3);
    expect(wrapped.current_character_id).toBe("hero");
    expect(wrapped.round).toBe(4);
  });

  it("deriva HP máximo de classe e nível como o SQL 0007", () => {
    expect(maxHpFor("warrior", 1)).toBe(42);
    expect(maxHpFor("mage", 1)).toBe(28);
    expect(maxHpFor("paladin", 5)).toBe(64);
    expect(maxHpFor("classe-desconhecida", 2)).toBe(37);
    expect(maxHpFor("rogue", 999)).toBe(32 + 59 * 5);
  });

  it("valida alvo de ataque, cura e fuga", () => {
    expect(
      validateActionTarget({
        actionType: "attack",
        characterId: "hero",
        opponentId: "goblin",
        targetId: null,
      }),
    ).toEqual({ ok: true, targetId: "goblin" });
    expect(
      validateActionTarget({
        actionType: "attack",
        characterId: "hero",
        opponentId: "goblin",
        targetId: "hero",
      }).ok,
    ).toBe(false);
    expect(
      validateActionTarget({
        actionType: "heal",
        characterId: "hero",
        opponentId: "goblin",
        targetId: null,
      }),
    ).toEqual({ ok: true, targetId: "hero" });
    expect(
      validateActionTarget({
        actionType: "heal",
        characterId: "hero",
        opponentId: "goblin",
        targetId: "goblin",
      }).ok,
    ).toBe(false);
    expect(
      validateActionTarget({
        actionType: "flee",
        characterId: "hero",
        opponentId: "goblin",
        targetId: null,
      }),
    ).toEqual({ ok: true, targetId: null });
  });

  it("define vencedor por morte ou fuga em 1v1", () => {
    expect(
      winnerAfterAction({
        actionType: "attack",
        actorId: "hero",
        opponentId: "goblin",
        opponentHpAfter: 0,
      }),
    ).toBe("hero");
    expect(
      winnerAfterAction({
        actionType: "flee",
        actorId: "hero",
        opponentId: "goblin",
        opponentHpAfter: 20,
      }),
    ).toBe("goblin");
    expect(
      winnerAfterAction({
        actionType: "heal",
        actorId: "hero",
        opponentId: "goblin",
        opponentHpAfter: 20,
      }),
    ).toBeNull();
  });

  it("gera mensagens de ação", () => {
    expect(
      actionMessage({
        actionType: "attack",
        attackerName: "Herói",
        targetName: "Goblin",
        damage: 7,
        healed: 0,
        defeated: false,
      }),
    ).toBe("Herói atacou Goblin causando 7 de dano.");
    expect(
      actionMessage({
        actionType: "attack",
        attackerName: "Herói",
        targetName: "Goblin",
        damage: 10,
        healed: 0,
        defeated: true,
      }),
    ).toBe("Herói derrotou Goblin!");
    expect(
      actionMessage({
        actionType: "heal",
        attackerName: "Herói",
        damage: 0,
        healed: 12,
        defeated: false,
      }),
    ).toBe("Herói curou 12 de vida.");
    expect(
      actionMessage({
        actionType: "flee",
        attackerName: "Herói",
        damage: 0,
        healed: 0,
        defeated: false,
      }),
    ).toBe("Herói fugiu do combate.");
  });

  it("verifica se personagem pode agir", () => {
    expect(canAct({ isAlive: true, isFled: false, combatStatus: "active" })).toBe(true);
    expect(canAct({ isAlive: false, isFled: false, combatStatus: "active" })).toBe(false);
    expect(canAct({ isAlive: true, isFled: true, combatStatus: "active" })).toBe(false);
    expect(canAct({ isAlive: true, isFled: false, combatStatus: "completed" })).toBe(false);
    expect(
      canAct({
        isAlive: true,
        isFled: false,
        combatStatus: "active",
        characterId: "hero",
        currentTurnCharacterId: "goblin",
      }),
    ).toBe(false);
    expect(
      canAct({
        isAlive: true,
        isFled: false,
        combatStatus: "active",
        characterId: "hero",
        currentTurnCharacterId: "hero",
      }),
    ).toBe(true);
  });
});
