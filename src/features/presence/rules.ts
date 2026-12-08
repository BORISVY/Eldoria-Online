// Regras puras de chat local e presença. Nada aqui toca o banco: o backend
// (RPCs SECURITY DEFINER + RLS do SQL 0008) continua sendo a autoridade.
import type { PresenceStatus } from "./database";

export const MAX_CHAT_MESSAGE_LENGTH = 500;
export const PRESENCE_ONLINE_WINDOW_MS = 45_000;

export function normalizeChatContent(content: string): string {
  return content.trim();
}

export type SendMessageAuthorization = {
  isMember: boolean;
  characterOwnsMessage: boolean;
  /** Canal local exige personagem ainda na localização do canal. */
  sameLocation: boolean;
  contentLength: number;
};

export function authorizeSendMessage({
  isMember,
  characterOwnsMessage,
  sameLocation,
  contentLength,
}: SendMessageAuthorization): { ok: true } | { ok: false; reason: string } {
  if (!characterOwnsMessage) {
    return { ok: false, reason: "Este personagem não está disponível na sua conta." };
  }
  if (!isMember) {
    return { ok: false, reason: "Você não é membro deste canal." };
  }
  if (!sameLocation) {
    return { ok: false, reason: "Você não está mais neste local." };
  }
  if (contentLength < 1 || contentLength > MAX_CHAT_MESSAGE_LENGTH) {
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

/**
 * Status exibido é derivado do heartbeat: sem last_seen recente (ou offline
 * explícito), o personagem está offline mesmo que o status gravado diga online.
 */
export function derivePresenceStatus(
  storedStatus: PresenceStatus | string | null | undefined,
  lastSeenAt: string | null | undefined,
  now: Date = new Date(),
): PresenceStatus {
  if (!lastSeenAt || storedStatus === "offline") return "offline";
  const lastSeenMs = Date.parse(lastSeenAt);
  if (Number.isNaN(lastSeenMs) || now.getTime() - lastSeenMs > PRESENCE_ONLINE_WINDOW_MS) {
    return "offline";
  }
  if (storedStatus === "in_combat") return "in_combat";
  if (storedStatus === "idle") return "idle";
  return "online";
}

export function isPresenceOnline(
  storedStatus: PresenceStatus | string | null | undefined,
  lastSeenAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  return derivePresenceStatus(storedStatus, lastSeenAt, now) !== "offline";
}
