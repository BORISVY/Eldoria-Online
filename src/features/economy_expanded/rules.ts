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
};

export function authorizePurchase({
  characterExists,
  vendorItemExists,
  stockSufficient,
  balanceSufficient,
  quantity,
}: PurchaseAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!characterExists) {
    return { ok: false, reason: "Personagem não encontrado." };
  }
  if (!vendorItemExists) {
    return { ok: false, reason: "Item não encontrado neste vendedor." };
  }
  if (quantity <= 0) {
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
