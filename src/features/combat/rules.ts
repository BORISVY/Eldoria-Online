// Regras puras de combate (Fase 06 — Combate).
// Nada aqui toca o banco: apenas calcula turno, dano, cura, iniciativa e estado do combate.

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

/** Calcula dano de ataque (base 5 + 1d6). */
export function attackDamage(): number {
  return 5 + Math.floor(Math.random() * 6) + 1;
}

/** Calcula cura (base 8 + 1d6). */
export function healAmount(): number {
  return 8 + Math.floor(Math.random() * 6) + 1;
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
): { current_character_id: string | null; round: number } {
  const active = activeParticipants(participants);
  if (active.length === 0) return { current_character_id: null, round: 0 };

  const sorted = sortByInitiative(active);
  if (!currentId) {
    return { current_character_id: sorted[0]!.character_id, round: 1 };
  }

  const currentIndex = sorted.findIndex((p) => p.character_id === currentId);
  if (currentIndex === -1 || currentIndex === sorted.length - 1) {
    return { current_character_id: sorted[0]!.character_id, round: 1 };
  }

  return { current_character_id: sorted[currentIndex + 1]!.character_id, round: 1 };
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
}: {
  isAlive: boolean;
  isFled: boolean;
  combatStatus: string;
}): boolean {
  return isAlive && !isFled && combatStatus === "active";
}
