import { describe, expect, it } from "vitest";

import { authorizeClaimReward, authorizePurchase } from "@/features/economy_expanded/rules";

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
});
