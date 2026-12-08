// Regras de autorização para economia expandida (Fase 07 — Economia e recursos expandidos).
// Nada aqui toca o banco: apenas valida se uma ação é permitida dado o estado atual.

export type ClaimRewardAuthorization = {
  rewardClaimed: boolean;
  characterOwnsReward: boolean;
  characterExists: boolean;
  coins?: number;
  hasItem?: boolean;
};

export function authorizeClaimReward({
  rewardClaimed,
  characterOwnsReward,
  characterExists,
}: ClaimRewardAuthorization): { ok: true } | { ok: false; reason: string } {
  if (rewardClaimed) {
    return { ok: false, reason: "Esta recompensa já foi reclamada." };
  }
  if (!characterOwnsReward) {
    return { ok: false, reason: "Esta recompensa não pertence ao seu personagem." };
  }
  if (!characterExists) {
    return { ok: false, reason: "Personagem não encontrado." };
  }
  return { ok: true };
}

export type PurchaseAuthorization = {
  characterExists: boolean;
  vendorItemExists: boolean;
  stockSufficient: boolean;
  balanceSufficient: boolean;
  quantity: number;
  sameLocation?: boolean;
};

export function authorizePurchase({
  characterExists,
  vendorItemExists,
  stockSufficient,
  balanceSufficient,
  quantity,
  sameLocation = true,
}: PurchaseAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!characterExists) {
    return { ok: false, reason: "Personagem não encontrado." };
  }
  if (!vendorItemExists) {
    return { ok: false, reason: "Item não encontrado neste vendedor." };
  }
  if (!sameLocation) {
    return { ok: false, reason: "Este vendedor não está no seu local atual." };
  }
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100) {
    return { ok: false, reason: "A quantidade deve ser maior que zero." };
  }
  if (!stockSufficient) {
    return { ok: false, reason: "Estoque insuficiente." };
  }
  if (!balanceSufficient) {
    return { ok: false, reason: "Saldo insuficiente para concluir a compra." };
  }
  return { ok: true };
}

export function purchaseTotal(price: number, quantity: number): number {
  if (!Number.isFinite(price) || !Number.isInteger(quantity) || price < 0 || quantity <= 0) {
    return 0;
  }
  return price * quantity;
}

export function hasSufficientStock(stock: number, quantity: number): boolean {
  return stock === -1 || stock >= quantity;
}

/** Espelho de eldoria_combat_reward_coins no SQL 0009; o banco é a autoridade. */
export function combatRewardCoins(winnerLevel: number, loserLevel: number): number {
  const winner = Math.max(1, Math.min(60, Math.trunc(winnerLevel) || 1));
  const loser = Math.max(1, Math.min(60, Math.trunc(loserLevel) || 1));
  return Math.min(250, 10 + loser * 5 + Math.max(0, loser - winner) * 2);
}

export function combatRewardItemId(loserLevel: number): string | null {
  return loserLevel >= 5 ? "pocao-de-cura-menor" : null;
}

/** Fuga não gera recompensa; retry de combate já encerrado também não. */
export function shouldCreateCombatReward(input: {
  previousStatus: string;
  status: string;
  winnerCharacterId: string | null;
  rewardAlreadyExists: boolean;
}): boolean {
  return (
    input.previousStatus === "active" &&
    input.status === "completed" &&
    input.winnerCharacterId !== null &&
    !input.rewardAlreadyExists
  );
}
