import { describe, expect, it } from "vitest";

import { authorizeExamine, authorizeTravel } from "@/features/commands/rules";

describe("regras de autorização de comandos", () => {
  it("autoriza viagem adjacente e liberada por nível", () => {
    expect(
      authorizeTravel({ characterLevel: 3, targetLevel: 1, adjacent: true, sameLocation: false }),
    ).toEqual({
      ok: true,
    });
  });

  it("bloqueia mesmo local", () => {
    expect(
      authorizeTravel({ characterLevel: 5, targetLevel: 1, adjacent: true, sameLocation: true }),
    ).toEqual({
      ok: false,
      reason: "Você já está nesse local.",
    });
  });

  it("bloqueio rota não adjacente", () => {
    expect(
      authorizeTravel({ characterLevel: 5, targetLevel: 1, adjacent: false, sameLocation: false }),
    ).toEqual({
      ok: false,
      reason: "Não existe caminho direto até esse destino.",
    });
  });

  it("bloqueio nível insuficiente", () => {
    expect(
      authorizeTravel({ characterLevel: 1, targetLevel: 3, adjacent: true, sameLocation: false }),
    ).toEqual({
      ok: false,
      reason: "É preciso nível 3 para percorrer essa rota.",
    });
  });

  it("autoriza examine quando alvo existe", () => {
    expect(authorizeExamine({ targetExists: true })).toEqual({ ok: true });
  });

  it("bloqueia examine quando alvo não existe", () => {
    expect(authorizeExamine({ targetExists: false })).toEqual({
      ok: false,
      reason: "Não encontrei esse alvo em Eldoria.",
    });
  });
});
