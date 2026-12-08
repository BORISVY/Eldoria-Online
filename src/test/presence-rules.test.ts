import { describe, expect, it } from "vitest";

import {
  authorizeSendMessage,
  authorizeUpdatePresence,
  derivePresenceStatus,
  isPresenceOnline,
  normalizeChatContent,
} from "@/features/presence/rules";

const baseSend = {
  isMember: true,
  characterOwnsMessage: true,
  sameLocation: true,
  contentLength: 10,
};

describe("regras de autorização do chat local", () => {
  it("autoriza membro no mesmo local com mensagem válida", () => {
    expect(authorizeSendMessage(baseSend)).toEqual({ ok: true });
  });

  it("bloqueia não-membro", () => {
    expect(authorizeSendMessage({ ...baseSend, isMember: false })).toEqual({
      ok: false,
      reason: "Você não é membro deste canal.",
    });
  });

  it("bloqueia impersonação de personagem de outra conta", () => {
    expect(authorizeSendMessage({ ...baseSend, characterOwnsMessage: false })).toEqual({
      ok: false,
      reason: "Este personagem não está disponível na sua conta.",
    });
  });

  it("bloqueia canal local após sair da localização", () => {
    expect(authorizeSendMessage({ ...baseSend, sameLocation: false })).toEqual({
      ok: false,
      reason: "Você não está mais neste local.",
    });
  });

  it("bloqueia mensagem vazia ou longa demais após trim", () => {
    expect(normalizeChatContent("  olá  ")).toBe("olá");
    expect(authorizeSendMessage({ ...baseSend, contentLength: 0 }).ok).toBe(false);
    expect(authorizeSendMessage({ ...baseSend, contentLength: 501 }).ok).toBe(false);
    expect(authorizeSendMessage({ ...baseSend, contentLength: 500 }).ok).toBe(true);
  });
});

describe("regras de presença", () => {
  it("autoriza atualização válida e bloqueia personagem/status inválidos", () => {
    expect(authorizeUpdatePresence({ characterOwnsPresence: true, statusValid: true })).toEqual({
      ok: true,
    });
    expect(authorizeUpdatePresence({ characterOwnsPresence: false, statusValid: true }).ok).toBe(
      false,
    );
    expect(authorizeUpdatePresence({ characterOwnsPresence: true, statusValid: false })).toEqual({
      ok: false,
      reason: "Status inválido.",
    });
  });

  it("deriva online/idle/in_combat de heartbeat recente", () => {
    const now = new Date("2026-12-08T12:00:30.000Z");
    const recent = "2026-12-08T12:00:00.000Z";
    expect(derivePresenceStatus("online", recent, now)).toBe("online");
    expect(derivePresenceStatus("idle", recent, now)).toBe("idle");
    expect(derivePresenceStatus("in_combat", recent, now)).toBe("in_combat");
    expect(isPresenceOnline("online", recent, now)).toBe(true);
  });

  it("deriva offline sem heartbeat recente, sem last_seen ou offline explícito", () => {
    const now = new Date("2026-12-08T12:02:00.000Z");
    expect(derivePresenceStatus("online", "2026-12-08T12:00:00.000Z", now)).toBe("offline");
    expect(derivePresenceStatus("online", null, now)).toBe("offline");
    expect(derivePresenceStatus("offline", "2026-12-08T12:01:59.000Z", now)).toBe("offline");
    expect(derivePresenceStatus("online", "data-invalida", now)).toBe("offline");
  });
});
