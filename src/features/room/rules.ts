// Regras puras da sala unificada: posições de token e mapa determinístico.
// Nenhuma autoridade aqui — posição oficial é validada/persistida pela RPC
// move_room_token (docs/sql/0013_eldoria_sala_unificada.sql).

export type TokenPosition = { x: number; y: number };

export function clampTokenPosition(position: TokenPosition): TokenPosition {
  const clamp = (value: number) =>
    Math.round(Math.min(97, Math.max(3, Number.isFinite(value) ? value : 50)) * 100) / 100;
  return { x: clamp(position.x), y: clamp(position.y) };
}

/** Posição inicial estável por personagem (mesma ideia do SQL 0013). */
export function defaultTokenPosition(characterId: string): TokenPosition {
  let hashX = 0;
  let hashY = 0;
  for (let i = 0; i < characterId.length; i += 1) {
    const code = characterId.charCodeAt(i);
    hashX = (hashX * 31 + code) >>> 0;
    hashY = (hashY * 37 + code * (i + 1)) >>> 0;
  }
  return { x: 20 + (hashX % 61), y: 28 + (hashY % 45) };
}

export function moveTokenBy(position: TokenPosition, dx: number, dy: number): TokenPosition {
  return clampTokenPosition({ x: position.x + dx, y: position.y + dy });
}

/** Seed estável para o mapa SVG determinístico a partir do local real. */
export function locationSeed(locationId: string, locationName: string): number {
  let hash = 2166136261;
  const text = `${locationId}:${locationName}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Gerador pseudoaleatório determinístico (mulberry32) para o cenário. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type MapTheme = {
  ground: string;
  groundAlt: string;
  accent: string;
  decoration: "stones" | "trees" | "waves" | "ruins" | "torches" | "crystals";
  label: string;
};

/** Tema visual do mapa por tipo de local real (kind do banco). */
export function mapThemeForKind(kind: string | null | undefined): MapTheme {
  switch ((kind ?? "").toLowerCase()) {
    case "floresta":
    case "mata":
      return {
        ground: "#1d2b1a",
        groundAlt: "#26381f",
        accent: "#7fae5a",
        decoration: "trees",
        label: "mata",
      };
    case "praia":
    case "porto":
    case "lago":
    case "rio":
      return {
        ground: "#20303a",
        groundAlt: "#2a3f47",
        accent: "#6fb7c9",
        decoration: "waves",
        label: "águas",
      };
    case "ruina":
    case "ruína":
    case "ruinas":
    case "ruínas":
      return {
        ground: "#2b2620",
        groundAlt: "#38302a",
        accent: "#b09a72",
        decoration: "ruins",
        label: "ruínas",
      };
    case "caverna":
    case "mina":
      return {
        ground: "#1c1a24",
        groundAlt: "#262233",
        accent: "#9a7fd4",
        decoration: "crystals",
        label: "profundezas",
      };
    case "farol":
    case "torre":
      return {
        ground: "#26242c",
        groundAlt: "#322f3a",
        accent: "#e0b45c",
        decoration: "torches",
        label: "vigia",
      };
    default:
      return {
        ground: "#2a241c",
        groundAlt: "#362e24",
        accent: "#c9a45c",
        decoration: "stones",
        label: "praça",
      };
  }
}
