// Regras de autorização para presença (Fase 08 — Presença em tempo real).
// Nada aqui toca o banco: apenas valida se uma ação é permitida dado o estado atual.

export type SendMessageAuthorization = {
  isMember: boolean;
  characterOwnsMessage: boolean;
  contentLength: number;
};

export function authorizeSendMessage({
  isMember,
  characterOwnsMessage,
  contentLength,
}: SendMessageAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!isMember) {
    return { ok: false, reason: "Você não é membro deste canal." };
  }
  if (!characterOwnsMessage) {
    return { ok: false, reason: "Este personagem não está disponível na sua conta." };
  }
  if (contentLength < 1 || contentLength > 500) {
    return { ok: false, reason: "A mensagem deve ter entre 1 e 500 caracteres." };
  }
  return { ok: true };
}

export type UpdatePresenceAuthorization = {
  characterOwnsPresence: boolean;
  statusValid: boolean;
};

export function authorizeUpdatePresence({
  characterOwnsPresence,
  statusValid,
}: UpdatePresenceAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!characterOwnsPresence) {
    return { ok: false, reason: "Este personagem não está disponível na sua conta." };
  }
  if (!statusValid) {
    return { ok: false, reason: "Status inválido." };
  }
  return { ok: true };
}
