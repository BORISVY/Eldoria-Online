// Regras puras do combate 1v1 consolidado.
// Nada aqui toca o banco: apenas calcula turno, dano, cura, iniciativa e estado do combate.
import {
  damageWithAttributes,
  healWithAttributes,
  type Attributes,
} from "@/features/progression/rules";

export type CombatParticipantSummary = {
  character_id: string;
  current_hp: number;
  max_hp: number;
  initiative: number;
  is_alive: boolean;
  is_fled: boolean;
};

export type CombatTurn = {
  current_character_id: string | null;
  participants_sorted: CombatParticipantSummary[];
  round: number;
};

export type ActionResult = {
  damage: number;
  healed: number;
  targetDefeated: boolean;
  combatEnded: boolean;
  combatWonBy: string | null;
  message: string;
};

/**
 * HP máximo derivado de classe + nível.
 * Espelha public.eldoria_combat_max_hp (SQL 0007); o banco é a autoridade.
 */
export function maxHpFor(classId: string, level: number, constitution = 10): number {
  const safeLevel = Math.max(1, Math.min(60, Math.trunc(level) || 1));
  const table: Record<string, { base: number; perLevel: number }> = {
    warrior: { base: 42, perLevel: 6 },
    paladin: { base: 40, perLevel: 6 },
    archer: { base: 34, perLevel: 5 },
    rogue: { base: 32, perLevel: 5 },
    mage: { base: 28, perLevel: 4 },
  };
  const entry = table[classId.toLowerCase()] ?? { base: 32, perLevel: 5 };
  return entry.base + (safeLevel - 1) * entry.perLevel + Math.max(0, constitution - 10);
}

/** Validação pura do alvo conforme a ação; o banco repete a validação. */
export function validateActionTarget({
  actionType,
  characterId,
  opponentId,
  targetId,
}: {
  actionType: string;
  characterId: string;
  opponentId: string | null;
  targetId: string | null | undefined;
}): { ok: true; targetId: string | null } | { ok: false; reason: string } {
  if (actionType === "attack") {
    if (!opponentId) return { ok: false, reason: "Oponente não encontrado." };
    if (targetId && targetId !== opponentId) {
      return { ok: false, reason: "Ataque só pode mirar o oponente." };
    }
    return { ok: true, targetId: opponentId };
  }
  if (actionType === "heal") {
    if (targetId && targetId !== characterId) {
      return { ok: false, reason: "Cura só pode mirar o próprio personagem." };
    }
    return { ok: true, targetId: characterId };
  }
  if (actionType === "flee") {
    if (targetId && targetId !== characterId) {
      return { ok: false, reason: "Fuga não aceita alvo." };
    }
    return { ok: true, targetId: null };
  }
  return { ok: false, reason: "Tipo de ação inválido." };
}

/** Vencedor imediato de fuga/morte em 1v1; null se o combate continua. */
export function winnerAfterAction({
  actionType,
  actorId,
  opponentId,
  opponentHpAfter,
}: {
  actionType: string;
  actorId: string;
  opponentId: string;
  opponentHpAfter: number;
}): string | null {
  if (actionType === "flee") return opponentId;
  if (actionType === "attack" && opponentHpAfter <= 0) return actorId;
  return null;
}

/** Dano de ataque: rolagem 6–11 + atributo primário − defesa de constituição. */
export function attackDamage(
  attackerClassId = "warrior",
  attacker?: Attributes,
  defenderConstitution = 10,
): number {
  const roll = 6 + Math.floor(Math.random() * 6);
  if (!attacker) return roll;
  return damageWithAttributes(roll, attackerClassId, attacker, defenderConstitution);
}

/** Cura bruta: rolagem 9–14 + modificador de sabedoria; banco limita ao HP máximo. */
export function healAmount(wisdom = 10): number {
  return healWithAttributes(9 + Math.floor(Math.random() * 6), wisdom);
}

/** Iniciativa aleatória (1 a 20). */
export function rollInitiative(): number {
  return 1 + Math.floor(Math.random() * 20);
}

/** Ordena participantes por iniciativa (maior primeiro) e depois por ID para desempate. */
export function sortByInitiative(
  participants: CombatParticipantSummary[],
): CombatParticipantSummary[] {
  return [...participants].sort(
    (a, b) => b.initiative - a.initiative || a.character_id.localeCompare(b.character_id),
  );
}

/** Participantes vivos e que não fugiram, ordenados por iniciativa. */
export function activeParticipants(
  participants: CombatParticipantSummary[],
): CombatParticipantSummary[] {
  return participants.filter((p) => p.is_alive && !p.is_fled);
}

/** Verifica se o combate terminou (restou 0 ou 1 participante ativo). */
export function combatEnded(participants: CombatParticipantSummary[]): boolean {
  return activeParticipants(participants).length <= 1;
}

/** Vencedor do combate (o único participante ativo, ou null se não há vencedor claro). */
export function combatWinner(participants: CombatParticipantSummary[]): string | null {
  const alive = activeParticipants(participants);
  return alive.length === 1 ? alive[0]!.character_id : null;
}

/** Aplica dano a um participante, respeitando o HP máximo e mínimo zero. */
export function applyDamage(
  participants: CombatParticipantSummary[],
  targetId: string,
  damage: number,
): { participants: CombatParticipantSummary[]; defeated: boolean } {
  const updated = participants.map((p) => {
    if (p.character_id !== targetId) return p;
    const newHp = Math.max(0, p.current_hp - damage);
    return { ...p, current_hp: newHp, is_alive: newHp > 0 };
  });
  const target = updated.find((p) => p.character_id === targetId);
  return { participants: updated, defeated: target ? target.current_hp === 0 : false };
}

/** Aplica cura a um participante, respeitando o HP máximo. */
export function applyHeal(
  participants: CombatParticipantSummary[],
  targetId: string,
  amount: number,
): CombatParticipantSummary[] {
  return participants.map((p) => {
    if (p.character_id !== targetId) return p;
    const newHp = Math.min(p.max_hp, p.current_hp + amount);
    return { ...p, current_hp: newHp };
  });
}

/** Avança para o próximo turno: o próximo participante ativo na ordem de iniciativa. */
export function nextTurn(
  participants: CombatParticipantSummary[],
  currentId: string | null,
  currentRound = 1,
): { current_character_id: string | null; round: number } {
  const active = activeParticipants(participants);
  const safeRound = Math.max(1, Math.trunc(currentRound) || 1);
  if (active.length === 0) return { current_character_id: null, round: safeRound };

  const sorted = sortByInitiative(active);
  if (!currentId) {
    return { current_character_id: sorted[0]!.character_id, round: safeRound };
  }

  const currentIndex = sorted.findIndex((p) => p.character_id === currentId);
  if (currentIndex === -1) {
    return { current_character_id: sorted[0]!.character_id, round: safeRound };
  }
  if (currentIndex === sorted.length - 1) {
    return { current_character_id: sorted[0]!.character_id, round: safeRound + 1 };
  }

  return { current_character_id: sorted[currentIndex + 1]!.character_id, round: safeRound };
}

/** Gera a mensagem de resultado de uma ação de combate. */
export function actionMessage({
  actionType,
  attackerName,
  targetName,
  damage,
  healed,
  defeated,
}: {
  actionType: string;
  attackerName: string;
  targetName?: string;
  damage: number;
  healed: number;
  defeated: boolean;
}): string {
  if (actionType === "attack") {
    if (defeated) {
      return `${attackerName} derrotou ${targetName ?? "o oponente"}!`;
    }
    return `${attackerName} atacou ${targetName ?? "o oponente"} causando ${damage} de dano.`;
  }
  if (actionType === "heal") {
    return `${attackerName} curou ${healed} de vida.`;
  }
  if (actionType === "flee") {
    return `${attackerName} fugiu do combate.`;
  }
  return `${attackerName} realizou uma ação.`;
}

/** Determina se um personagem pode agir no combate (está vivo, não fugiu, combate ativo). */
export function canAct({
  isAlive,
  isFled,
  combatStatus,
  characterId,
  currentTurnCharacterId,
}: {
  isAlive: boolean;
  isFled: boolean;
  combatStatus: string;
  characterId?: string;
  currentTurnCharacterId?: string | null;
}): boolean {
  if (!isAlive || isFled || combatStatus !== "active") return false;
  if (characterId !== undefined && currentTurnCharacterId !== undefined) {
    return currentTurnCharacterId === characterId;
  }
  return true;
}
