import { describe, expect, it } from "vitest";

import {
  authorizeClaimReward,
  authorizePurchase,
  combatRewardCoins,
  combatRewardItemId,
  hasSufficientStock,
  purchaseTotal,
  shouldCreateCombatReward,
} from "@/features/economy_expanded/rules";

describe("regras de autorização da economia expandida", () => {
  it("autoriza reivindicação de recompensa válida", () => {
    expect(
      authorizeClaimReward({
        rewardClaimed: false,
        characterOwnsReward: true,
        characterExists: true,
      }),
    ).toEqual({ ok: true });
  });

  it("bloqueia recompensa já reclamada", () => {
    expect(
      authorizeClaimReward({
        rewardClaimed: true,
        characterOwnsReward: true,
        characterExists: true,
      }),
    ).toEqual({ ok: false, reason: "Esta recompensa já foi reclamada." });
  });

  it("bloqueia recompensa de outro personagem", () => {
    expect(
      authorizeClaimReward({
        rewardClaimed: false,
        characterOwnsReward: false,
        characterExists: true,
      }),
    ).toEqual({ ok: false, reason: "Esta recompensa não pertence ao seu personagem." });
  });

  it("bloqueia personagem inexistente", () => {
    expect(
      authorizeClaimReward({
        rewardClaimed: false,
        characterOwnsReward: true,
        characterExists: false,
      }),
    ).toEqual({ ok: false, reason: "Personagem não encontrado." });
  });

  it("autoriza compra válida", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: true,
        stockSufficient: true,
        balanceSufficient: true,
        quantity: 2,
      }),
    ).toEqual({ ok: true });
  });

  it("bloqueia personagem inexistente na compra", () => {
    expect(
      authorizePurchase({
        characterExists: false,
        vendorItemExists: true,
        stockSufficient: true,
        balanceSufficient: true,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "Personagem não encontrado." });
  });

  it("bloqueia item inexistente no vendedor", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: false,
        stockSufficient: true,
        balanceSufficient: true,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "Item não encontrado neste vendedor." });
  });

  it("bloqueia quantidade não positiva", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: true,
        stockSufficient: true,
        balanceSufficient: true,
        quantity: 0,
      }),
    ).toEqual({ ok: false, reason: "A quantidade deve ser maior que zero." });
  });

  it("bloqueia estoque insuficiente", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: true,
        stockSufficient: false,
        balanceSufficient: true,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "Estoque insuficiente." });
  });

  it("bloqueia saldo insuficiente", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: true,
        stockSufficient: true,
        balanceSufficient: false,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "Saldo insuficiente para concluir a compra." });
  });

  it("bloqueia compra de vendedor em outro local", () => {
    expect(
      authorizePurchase({
        characterExists: true,
        vendorItemExists: true,
        stockSufficient: true,
        balanceSufficient: true,
        quantity: 1,
        sameLocation: false,
      }),
    ).toEqual({ ok: false, reason: "Este vendedor não está no seu local atual." });
  });

  it("calcula total e estoque, incluindo estoque ilimitado", () => {
    expect(purchaseTotal(12, 3)).toBe(36);
    expect(purchaseTotal(12, 0)).toBe(0);
    expect(hasSufficientStock(-1, 100)).toBe(true);
    expect(hasSufficientStock(2, 3)).toBe(false);
  });

  it("calcula recompensa determinística por nível", () => {
    expect(combatRewardCoins(1, 1)).toBe(15);
    expect(combatRewardCoins(1, 5)).toBe(43);
    expect(combatRewardCoins(10, 5)).toBe(35);
    expect(combatRewardCoins(1, 60)).toBe(250);
    expect(combatRewardItemId(4)).toBeNull();
    expect(combatRewardItemId(5)).toBe("pocao-de-cura-menor");
  });

  it("só cria recompensa na transição para vitória por morte, sem duplicar", () => {
    const base = {
      previousStatus: "active",
      status: "completed",
      winnerCharacterId: "winner",
      rewardAlreadyExists: false,
    };
    expect(shouldCreateCombatReward(base)).toBe(true);
    expect(shouldCreateCombatReward({ ...base, status: "fled" })).toBe(false);
    expect(shouldCreateCombatReward({ ...base, previousStatus: "completed" })).toBe(false);
    expect(shouldCreateCombatReward({ ...base, rewardAlreadyExists: true })).toBe(false);
    expect(shouldCreateCombatReward({ ...base, winnerCharacterId: null })).toBe(false);
  });
});
