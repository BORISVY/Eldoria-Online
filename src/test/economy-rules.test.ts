import { describe, expect, it } from "vitest";

import { authorizeTransfer, authorizeAddCoins } from "@/features/economy/rules";

describe("regras de autorização da economia", () => {
  it("autoriza transferência válida", () => {
    expect(
      authorizeTransfer({
        senderBalance: 100,
        recipientExists: true,
        sameCharacter: false,
        amount: 50,
      }),
    ).toEqual({ ok: true });
  });

  it("bloqueia transferência para o mesmo personagem", () => {
    expect(
      authorizeTransfer({
        senderBalance: 100,
        recipientExists: true,
        sameCharacter: true,
        amount: 50,
      }),
    ).toEqual({ ok: false, reason: "Não é possível transferir moeda para o próprio personagem." });
  });

  it("bloqueia destinatário inexistente", () => {
    expect(
      authorizeTransfer({
        senderBalance: 100,
        recipientExists: false,
        sameCharacter: false,
        amount: 50,
      }),
    ).toEqual({ ok: false, reason: "O personagem de destino não existe." });
  });

  it("bloqueia quantia não positiva", () => {
    expect(
      authorizeTransfer({
        senderBalance: 100,
        recipientExists: true,
        sameCharacter: false,
        amount: 0,
      }),
    ).toEqual({ ok: false, reason: "A quantia deve ser maior que zero." });
    expect(
      authorizeTransfer({
        senderBalance: 100,
        recipientExists: true,
        sameCharacter: false,
        amount: -10,
      }),
    ).toEqual({ ok: false, reason: "A quantia deve ser maior que zero." });
  });

  it("bloqueia saldo insuficiente", () => {
    expect(
      authorizeTransfer({
        senderBalance: 10,
        recipientExists: true,
        sameCharacter: false,
        amount: 50,
      }),
    ).toEqual({ ok: false, reason: "Saldo insuficiente para concluir a transferência." });
  });

  it("autoriza adição de moeda válida", () => {
    expect(authorizeAddCoins({ characterExists: true, amount: 50 })).toEqual({ ok: true });
  });

  it("bloqueia personagem inexistente na adição", () => {
    expect(authorizeAddCoins({ characterExists: false, amount: 50 })).toEqual({
      ok: false,
      reason: "Personagem não encontrado.",
    });
  });

  it("bloqueia quantia não positiva na adição", () => {
    expect(authorizeAddCoins({ characterExists: true, amount: 0 })).toEqual({
      ok: false,
      reason: "A quantia deve ser maior que zero.",
    });
  });
});
