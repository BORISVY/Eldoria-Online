// Regras puras de campanhas independentes. O backend (RPCs SECURITY
// DEFINER + RLS do SQL 0011) continua sendo a autoridade; estas funções
// espelham as permissões para UI e testes.

export type CampaignStatus = "open" | "active" | "paused" | "completed";
export type CampaignRole = "master" | "player";
export type CampaignMemberStatus =
  "invited" | "pending" | "active" | "left" | "declined" | "removed";
export type CampaignVisibility = "private" | "public";
export type CampaignJoinPolicy = "approval" | "open";
export type CampaignEventType = "system" | "narration" | "action";

export const MAX_CAMPAIGN_EVENT_LENGTH = 4000;

const statusTransitions: Record<CampaignStatus, CampaignStatus[]> = {
  open: ["active", "paused", "completed"],
  active: ["paused", "completed"],
  paused: ["active", "completed"],
  completed: [],
};

export function canTransitionCampaignStatus(from: CampaignStatus, to: CampaignStatus): boolean {
  return statusTransitions[from].includes(to);
}

export function nextCampaignStatuses(from: CampaignStatus): CampaignStatus[] {
  return [...statusTransitions[from]];
}

export function canViewCampaign(input: {
  visibility: CampaignVisibility;
  memberStatus: CampaignMemberStatus | null;
}): boolean {
  if (input.visibility === "public") return true;
  return (
    input.memberStatus === "invited" ||
    input.memberStatus === "pending" ||
    input.memberStatus === "active"
  );
}

export function canReadCampaignEvents(memberStatus: CampaignMemberStatus | null): boolean {
  return memberStatus === "active";
}

export function authorizeJoinCampaign(input: {
  visibility: CampaignVisibility;
  campaignStatus: CampaignStatus;
  joinPolicy: CampaignJoinPolicy;
  memberStatus: CampaignMemberStatus | null;
  activeMemberCount: number;
  maxPlayers: number;
}): { ok: true; nextStatus: "active" | "pending" } | { ok: false; reason: string } {
  if (input.visibility !== "public") {
    return { ok: false, reason: "Campanha não encontrada." };
  }
  if (input.campaignStatus !== "open" && input.campaignStatus !== "active") {
    return { ok: false, reason: "Esta campanha não está aceitando participantes." };
  }
  if (input.memberStatus === "active") {
    return { ok: false, reason: "Você já participa desta campanha." };
  }
  if (input.memberStatus === "pending") {
    return { ok: false, reason: "Seu pedido já aguarda aprovação." };
  }
  if (input.memberStatus === "invited") {
    return { ok: false, reason: "Você já tem um convite para esta campanha." };
  }
  if (input.memberStatus === "removed") {
    return { ok: false, reason: "O mestre precisa convidar você novamente." };
  }
  const nextStatus = input.joinPolicy === "open" ? "active" : "pending";
  if (nextStatus === "active" && input.activeMemberCount >= input.maxPlayers) {
    return { ok: false, reason: "Esta campanha já está cheia." };
  }
  return { ok: true, nextStatus };
}

export function authorizePublishCampaignEvent(input: {
  role: CampaignRole | null;
  memberStatus: CampaignMemberStatus | null;
  campaignStatus: CampaignStatus;
  eventType: Exclude<CampaignEventType, "system">;
  allowPlayerActions: boolean;
  contentLength: number;
}): { ok: true } | { ok: false; reason: string } {
  if (input.memberStatus !== "active" || !input.role) {
    return { ok: false, reason: "Somente participantes ativos podem publicar." };
  }
  if (input.eventType === "narration" && input.role !== "master") {
    return { ok: false, reason: "Somente o mestre pode publicar narração." };
  }
  if (input.eventType === "action" && !input.allowPlayerActions) {
    return {
      ok: false,
      reason: "As regras desta campanha não permitem ações de jogadores.",
    };
  }
  if (input.campaignStatus === "paused" || input.campaignStatus === "completed") {
    return { ok: false, reason: "Esta campanha não está aceitando publicações." };
  }
  if (input.eventType === "action" && input.campaignStatus !== "active") {
    return {
      ok: false,
      reason: "A campanha precisa estar ativa para ações de jogadores.",
    };
  }
  if (input.contentLength < 1 || input.contentLength > MAX_CAMPAIGN_EVENT_LENGTH) {
    return { ok: false, reason: "O texto deve ter entre 1 e 4000 caracteres." };
  }
  return { ok: true };
}

export function canManageCampaign(input: {
  role: CampaignRole | null;
  memberStatus: CampaignMemberStatus | null;
}): boolean {
  return input.role === "master" && input.memberStatus === "active";
}

export function hasCampaignCapacity(activeMemberCount: number, maxPlayers: number): boolean {
  return activeMemberCount < maxPlayers;
}
