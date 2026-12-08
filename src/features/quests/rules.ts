// Regras puras de missões determinísticas. O backend (RPCs SECURITY
// DEFINER + triggers do SQL 0012) continua sendo a autoridade; estas
// funções espelham progresso/permissões para UI e testes.

export type QuestObjectiveType = "defeat_monster" | "visit_location" | "deliver_item";
export type QuestStatus = "available" | "active" | "completed" | "claimed" | "abandoned";

export function clampQuestProgress(progress: number, objectiveQuantity: number): number {
  const quantity = Math.max(1, Math.trunc(objectiveQuantity) || 1);
  return Math.max(0, Math.min(quantity, Math.trunc(progress) || 0));
}

export function nextQuestProgress(input: {
  status: QuestStatus;
  progress: number;
  objectiveQuantity: number;
  increment?: number;
}): { progress: number; status: QuestStatus } {
  const quantity = Math.max(1, Math.trunc(input.objectiveQuantity) || 1);
  const current = clampQuestProgress(input.progress, quantity);
  if (input.status !== "active") return { progress: current, status: input.status };
  const progress = clampQuestProgress(current + (input.increment ?? 1), quantity);
  return { progress, status: progress >= quantity ? "completed" : "active" };
}

export function deliverQuestState(input: {
  status: QuestStatus;
  inventoryQuantity: number;
  objectiveQuantity: number;
}): { progress: number; status: QuestStatus } {
  const quantity = Math.max(1, Math.trunc(input.objectiveQuantity) || 1);
  const progress = clampQuestProgress(input.inventoryQuantity, quantity);
  if (input.status !== "active" && input.status !== "completed") {
    return { progress, status: input.status };
  }
  return { progress, status: progress >= quantity ? "completed" : "active" };
}

export function authorizeAcceptQuest(input: {
  status: QuestStatus;
  characterLevel: number;
  requiredLevel: number;
  characterLocationId: string;
  startLocationId: string;
}): { ok: true } | { ok: false; reason: string } {
  if (input.status === "active") return { ok: false, reason: "Esta missão já está ativa" };
  if (input.status === "completed") {
    return { ok: false, reason: "Esta missão já foi concluída; resgate a recompensa" };
  }
  if (input.status === "claimed") return { ok: false, reason: "Esta missão já foi resgatada" };
  if (input.characterLevel < input.requiredLevel) {
    return { ok: false, reason: `Nível ${input.requiredLevel} necessário para esta missão` };
  }
  if (input.characterLocationId !== input.startLocationId) {
    return { ok: false, reason: "Você precisa estar no local onde a missão é oferecida" };
  }
  return { ok: true };
}

export function authorizeAbandonQuest(
  status: QuestStatus,
): { ok: true } | { ok: false; reason: string } {
  if (status !== "active") {
    return { ok: false, reason: "Somente missões ativas podem ser abandonadas" };
  }
  return { ok: true };
}

export function authorizeClaimQuest(input: {
  status: QuestStatus;
  progress: number;
  objectiveQuantity: number;
}): { ok: true } | { ok: false; reason: string } {
  if (input.status === "claimed") {
    return { ok: false, reason: "Esta recompensa já foi resgatada" };
  }
  if (
    input.status !== "completed" ||
    clampQuestProgress(input.progress, input.objectiveQuantity) < input.objectiveQuantity
  ) {
    return { ok: false, reason: "Esta missão ainda não foi concluída" };
  }
  return { ok: true };
}

export function questObjectiveLabel(input: {
  objectiveType: QuestObjectiveType;
  objectiveQuantity: number;
  targetMonsterName: string | null;
  targetLocationName: string | null;
  targetItemName: string | null;
}): string {
  if (input.objectiveType === "defeat_monster") {
    return `Derrote ${input.objectiveQuantity}× ${input.targetMonsterName ?? "monstro"}`;
  }
  if (input.objectiveType === "visit_location") {
    return `Visite ${input.targetLocationName ?? "o destino"}`;
  }
  return `Entregue ${input.objectiveQuantity}× ${input.targetItemName ?? "item"}`;
}

export function questRewardLabel(input: {
  rewardCoins: number;
  rewardXp: number;
  rewardItemName: string | null;
  rewardItemQuantity: number;
}): string {
  const parts: string[] = [];
  if (input.rewardCoins > 0) parts.push(`${input.rewardCoins} moedas`);
  if (input.rewardXp > 0) parts.push(`${input.rewardXp} XP`);
  if (input.rewardItemName && input.rewardItemQuantity > 0) {
    parts.push(`${input.rewardItemQuantity}× ${input.rewardItemName}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "Sem recompensa material";
}
