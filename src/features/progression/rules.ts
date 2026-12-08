// Regras puras de atributos/progressão. Espelham docs/sql/0010_*.sql;
// o banco continua sendo a autoridade sobre XP, nível e atributos.

export type Attributes = {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
};

export const attributeLabels: Record<keyof Attributes, string> = {
  strength: "Força",
  dexterity: "Destreza",
  constitution: "Constituição",
  intelligence: "Inteligência",
  wisdom: "Sabedoria",
  charisma: "Carisma",
};

const baseAttributes: Record<string, Attributes> = {
  warrior: {
    strength: 16,
    dexterity: 12,
    constitution: 15,
    intelligence: 8,
    wisdom: 10,
    charisma: 10,
  },
  paladin: {
    strength: 14,
    dexterity: 10,
    constitution: 14,
    intelligence: 9,
    wisdom: 14,
    charisma: 14,
  },
  archer: {
    strength: 11,
    dexterity: 16,
    constitution: 12,
    intelligence: 10,
    wisdom: 13,
    charisma: 10,
  },
  rogue: {
    strength: 10,
    dexterity: 16,
    constitution: 11,
    intelligence: 13,
    wisdom: 10,
    charisma: 14,
  },
  mage: {
    strength: 8,
    dexterity: 11,
    constitution: 10,
    intelligence: 16,
    wisdom: 14,
    charisma: 10,
  },
};

const attributeGrowth: Record<string, Attributes> = {
  warrior: { strength: 2, dexterity: 0, constitution: 1, intelligence: 0, wisdom: 0, charisma: 0 },
  paladin: { strength: 1, dexterity: 0, constitution: 1, intelligence: 0, wisdom: 1, charisma: 0 },
  archer: { strength: 0, dexterity: 2, constitution: 0, intelligence: 0, wisdom: 1, charisma: 0 },
  rogue: { strength: 0, dexterity: 2, constitution: 0, intelligence: 1, wisdom: 0, charisma: 0 },
  mage: { strength: 0, dexterity: 0, constitution: 0, intelligence: 2, wisdom: 1, charisma: 0 },
};

function safeLevel(level: number): number {
  return Math.max(1, Math.min(60, Math.trunc(level) || 1));
}

export function attributesForClass(classId: string, level: number): Attributes {
  const key = classId.toLowerCase();
  const base = baseAttributes[key] ?? baseAttributes["warrior"]!;
  const growth = attributeGrowth[key] ?? attributeGrowth["warrior"]!;
  const steps = safeLevel(level) - 1;
  return {
    strength: Math.min(40, base.strength + growth.strength * steps),
    dexterity: Math.min(40, base.dexterity + growth.dexterity * steps),
    constitution: Math.min(40, base.constitution + growth.constitution * steps),
    intelligence: Math.min(40, base.intelligence + growth.intelligence * steps),
    wisdom: Math.min(40, base.wisdom + growth.wisdom * steps),
    charisma: Math.min(40, base.charisma + growth.charisma * steps),
  };
}

export function attributeModifier(value: number): number {
  const safe = Math.max(1, Math.min(40, Math.trunc(value) || 10));
  return Math.max(-2, Math.min(6, Math.floor((safe - 10) / 2)));
}

/** XP acumulado necessário para alcançar o nível informado. */
export function xpRequiredForLevel(level: number): number {
  const steps = safeLevel(level) - 1;
  return 100 * steps * steps;
}

export function xpForNextLevel(level: number): number | null {
  return safeLevel(level) >= 60 ? null : xpRequiredForLevel(safeLevel(level) + 1);
}

export function levelForExperience(experience: number): number {
  let level = 1;
  while (level < 60 && experience >= xpRequiredForLevel(level + 1)) level += 1;
  return level;
}

export function pvpXpReward(winnerLevel: number, loserLevel: number): number {
  const winner = safeLevel(winnerLevel);
  const loser = safeLevel(loserLevel);
  return Math.min(500, 25 + loser * 10 + Math.max(0, loser - winner) * 5);
}

export function primaryAttribute(classId: string, attributes: Attributes): number {
  switch (classId.toLowerCase()) {
    case "archer":
    case "rogue":
      return attributes.dexterity;
    case "mage":
      return attributes.intelligence;
    default:
      return attributes.strength;
  }
}

/** Dano determinístico a partir de uma rolagem já feita (6–11 jogador, 5–10 monstro). */
export function damageWithAttributes(
  roll: number,
  attackerClassId: string,
  attacker: Attributes,
  defenderConstitution: number,
): number {
  return Math.max(
    1,
    Math.trunc(roll) +
      attributeModifier(primaryAttribute(attackerClassId, attacker)) -
      Math.max(0, Math.floor(attributeModifier(defenderConstitution) / 2)),
  );
}

export function healWithAttributes(roll: number, wisdom: number): number {
  return Math.max(1, Math.trunc(roll) + attributeModifier(wisdom));
}
