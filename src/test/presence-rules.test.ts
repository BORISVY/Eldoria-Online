import { describe, expect, it } from "vitest";

import { authorizeSendMessage, authorizeUpdatePresence } from "@/features/presence/rules";

describe("regras de autorização de presença", () => {
  it("autoriza envio de mensagem para membro do canal", () => {
    expect(
      authorizeSendMessage({ isMember: true, characterOwnsMessage: true, contentLength: 10 }),
    ).toEqual({ ok: true });
  });

  it("bloqueia envio para não-membro", () => {
    expect(
      authorizeSendMessage({ isMember: false, characterOwnsMessage: true, contentLength: 10 }),
    ).toEqual({ ok: false, reason: "Você não é membro deste canal." });
  });

  it("bloqueia mensagem de outro personagem", () => {
    expect(
      authorizeSendMessage({ isMember: true, characterOwnsMessage: false, contentLength: 10 }),
    ).toEqual({ ok: false, reason: "Este personagem não está disponível na sua conta." });
  });

  it("bloqueia mensagem vazia", () => {
    expect(
      authorizeSendMessage({ isMember: true, characterOwnsMessage: true, contentLength: 0 }),
    ).toEqual({ ok: false, reason: "A mensagem deve ter entre 1 e 500 caracteres." });
  });

  it("bloqueia mensagem muito longa", () => {
    expect(
      authorizeSendMessage({ isMember: true, characterOwnsMessage: true, contentLength: 501 }),
    ).toEqual({ ok: false, reason: "A mensagem deve ter entre 1 e 500 caracteres." });
  });

  it("autoriza atualização de presença válida", () => {
    expect(authorizeUpdatePresence({ characterOwnsPresence: true, statusValid: true })).toEqual({
      ok: true,
    });
  });

  it("bloqueia presença de outro personagem", () => {
    expect(authorizeUpdatePresence({ characterOwnsPresence: false, statusValid: true })).toEqual({
      ok: false,
      reason: "Este personagem não está disponível na sua conta.",
    });
  });

  it("bloqueia status inválido", () => {
    expect(authorizeUpdatePresence({ characterOwnsPresence: true, statusValid: false })).toEqual({
      ok: false,
      reason: "Status inválido.",
    });
  });
});
