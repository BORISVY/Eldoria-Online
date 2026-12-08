// Regras de autorização para economia (Fase 05 — Economia e recursos).
// Nada aqui toca o banco: apenas valida se uma ação é permitida dado o estado atual.

export type TransferAuthorization = {
  senderBalance: number;
  recipientExists: boolean;
  sameCharacter: boolean;
  amount: number;
};

export function authorizeTransfer({
  senderBalance,
  recipientExists,
  sameCharacter,
  amount,
}: TransferAuthorization): { ok: true } | { ok: false; reason: string } {
  if (sameCharacter) {
    return { ok: false, reason: "Não é possível transferir moeda para o próprio personagem." };
  }
  if (!recipientExists) {
    return { ok: false, reason: "O personagem de destino não existe." };
  }
  if (amount <= 0) {
    return { ok: false, reason: "A quantia deve ser maior que zero." };
  }
  if (senderBalance < amount) {
    return { ok: false, reason: "Saldo insuficiente para concluir a transferência." };
  }
  return { ok: true };
}

export type AddCoinsAuthorization = { characterExists: boolean; amount: number };

export function authorizeAddCoins({
  characterExists,
  amount,
}: AddCoinsAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!characterExists) {
    return { ok: false, reason: "Personagem não encontrado." };
  }
  if (amount <= 0) {
    return { ok: false, reason: "A quantia deve ser maior que zero." };
  }
  return { ok: true };
}
