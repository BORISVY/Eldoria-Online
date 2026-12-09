/**
 * Temas da trilha sonora procedural do Eldoria.
 *
 * Tudo aqui é puro e determinístico: nenhum arquivo de áudio, nenhuma
 * música de terceiros e nenhuma aleatoriedade. Cada tema descreve uma
 * escala/modo, um andamento, timbres (formas de onda de osciladores
 * WebAudio) e padrões fixos de notas em graus da escala, que o motor
 * em `engine.ts` agenda em loop.
 */

export type MusicThemeId =
  "auth" | "room" | "combat" | "campaigns" | "economy" | "characters" | "quests" | "home";

export type MusicWaveform = "sine" | "triangle" | "sawtooth" | "square";

export interface MusicTheme {
  id: MusicThemeId;
  /** Nome exibido ao jogador (pt-BR). */
  label: string;
  /** Escala/modo, para exibição e documentação. */
  mode: string;
  /** Nota fundamental em MIDI (ex.: 50 = Ré3). */
  rootMidi: number;
  /** Semitons da escala a partir da fundamental. */
  scaleSemitones: readonly number[];
  tempoBpm: number;
  melodyWaveform: MusicWaveform;
  padWaveform: MusicWaveform;
  bassWaveform: MusicWaveform;
  /**
   * Melodia em colcheias: 32 passos = 4 compassos de 4/4.
   * Cada valor é um grau da escala (pode passar de uma oitava);
   * `null` é silêncio.
   */
  melodyPattern: readonly (number | null)[];
  /** Grau fundamental de cada compasso (progressão de acordes), 4 compassos. */
  chordRoots: readonly number[];
  /** Intensidade da percussão sintetizada, de 0 (nenhuma) a 1. */
  percussion: number;
}

export const MUSIC_THEMES: Record<MusicThemeId, MusicTheme> = {
  auth: {
    id: "auth",
    label: "Portal do Juramento",
    mode: "Ré menor natural (eólio)",
    rootMidi: 50,
    scaleSemitones: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 72,
    melodyWaveform: "triangle",
    padWaveform: "sine",
    bassWaveform: "sine",
    melodyPattern: [
      7,
      null,
      null,
      6,
      null,
      5,
      null,
      null,
      4,
      null,
      null,
      5,
      null,
      6,
      null,
      null,
      7,
      null,
      null,
      9,
      null,
      8,
      null,
      7,
      6,
      null,
      5,
      null,
      4,
      null,
      null,
      null,
    ],
    chordRoots: [0, 5, 3, 6],
    percussion: 0,
  },
  room: {
    id: "room",
    label: "Sala do Reino",
    mode: "Ré dórico",
    rootMidi: 50,
    scaleSemitones: [0, 2, 3, 5, 7, 9, 10],
    tempoBpm: 84,
    melodyWaveform: "triangle",
    padWaveform: "sine",
    bassWaveform: "triangle",
    melodyPattern: [
      7,
      null,
      9,
      null,
      8,
      null,
      7,
      null,
      5,
      null,
      7,
      null,
      4,
      null,
      null,
      null,
      7,
      null,
      9,
      null,
      11,
      null,
      9,
      null,
      8,
      null,
      7,
      null,
      5,
      null,
      null,
      null,
    ],
    chordRoots: [0, 3, 5, 4],
    percussion: 0.15,
  },
  combat: {
    id: "combat",
    label: "Tambores de Batalha",
    mode: "Mi menor harmônico",
    rootMidi: 52,
    scaleSemitones: [0, 2, 3, 5, 7, 8, 11],
    tempoBpm: 132,
    melodyWaveform: "sawtooth",
    padWaveform: "sawtooth",
    bassWaveform: "square",
    melodyPattern: [
      7,
      7,
      null,
      7,
      8,
      null,
      7,
      null,
      6,
      6,
      null,
      6,
      7,
      null,
      5,
      null,
      7,
      7,
      null,
      7,
      10,
      null,
      9,
      8,
      7,
      null,
      6,
      null,
      5,
      null,
      4,
      null,
    ],
    chordRoots: [0, 0, 5, 4],
    percussion: 1,
  },
  campaigns: {
    id: "campaigns",
    label: "Crônica da Campanha",
    mode: "Sol mixolídio",
    rootMidi: 55,
    scaleSemitones: [0, 2, 4, 5, 7, 9, 10],
    tempoBpm: 92,
    melodyWaveform: "triangle",
    padWaveform: "triangle",
    bassWaveform: "sine",
    melodyPattern: [
      4,
      null,
      7,
      null,
      9,
      null,
      7,
      null,
      5,
      null,
      4,
      null,
      2,
      null,
      null,
      null,
      4,
      null,
      7,
      null,
      11,
      null,
      9,
      null,
      7,
      null,
      5,
      null,
      4,
      null,
      null,
      null,
    ],
    chordRoots: [0, 4, 3, 5],
    percussion: 0.25,
  },
  economy: {
    id: "economy",
    label: "Mercado da Praça",
    mode: "Dó lídio",
    rootMidi: 48,
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    tempoBpm: 100,
    melodyWaveform: "triangle",
    padWaveform: "sine",
    bassWaveform: "triangle",
    melodyPattern: [
      7,
      null,
      9,
      11,
      null,
      9,
      7,
      null,
      5,
      null,
      7,
      9,
      null,
      7,
      null,
      null,
      7,
      null,
      9,
      11,
      12,
      null,
      11,
      9,
      7,
      null,
      5,
      null,
      4,
      null,
      null,
      null,
    ],
    chordRoots: [0, 3, 4, 1],
    percussion: 0.3,
  },
  characters: {
    id: "characters",
    label: "Ficha do Herói",
    mode: "Lá menor natural (eólio)",
    rootMidi: 57,
    scaleSemitones: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 80,
    melodyWaveform: "sine",
    padWaveform: "triangle",
    bassWaveform: "sine",
    melodyPattern: [
      0,
      null,
      null,
      2,
      null,
      4,
      null,
      null,
      7,
      null,
      null,
      6,
      null,
      4,
      null,
      null,
      5,
      null,
      null,
      4,
      null,
      2,
      null,
      null,
      4,
      null,
      2,
      null,
      0,
      null,
      null,
      null,
    ],
    chordRoots: [0, 3, 5, 4],
    percussion: 0,
  },
  quests: {
    id: "quests",
    label: "Chamado da Missão",
    mode: "Sol dórico",
    rootMidi: 55,
    scaleSemitones: [0, 2, 3, 5, 7, 9, 10],
    tempoBpm: 108,
    melodyWaveform: "triangle",
    padWaveform: "sine",
    bassWaveform: "triangle",
    melodyPattern: [
      7,
      null,
      7,
      9,
      null,
      11,
      null,
      9,
      7,
      null,
      5,
      null,
      7,
      null,
      null,
      null,
      7,
      null,
      7,
      9,
      null,
      12,
      null,
      11,
      9,
      null,
      8,
      null,
      7,
      null,
      null,
      null,
    ],
    chordRoots: [0, 5, 3, 4],
    percussion: 0.45,
  },
  home: {
    id: "home",
    label: "Tema de Eldoria",
    mode: "Ré dórico",
    rootMidi: 50,
    scaleSemitones: [0, 2, 3, 5, 7, 9, 10],
    tempoBpm: 88,
    melodyWaveform: "triangle",
    padWaveform: "sine",
    bassWaveform: "sine",
    melodyPattern: [
      7,
      null,
      null,
      9,
      null,
      11,
      null,
      9,
      8,
      null,
      7,
      null,
      5,
      null,
      null,
      null,
      7,
      null,
      null,
      9,
      null,
      8,
      null,
      7,
      5,
      null,
      4,
      null,
      2,
      null,
      null,
      null,
    ],
    chordRoots: [0, 3, 5, 4],
    percussion: 0.1,
  },
};

const ROUTE_THEMES: readonly { prefixes: readonly string[]; themeId: MusicThemeId }[] = [
  { prefixes: ["/auth", "/reset-password"], themeId: "auth" },
  { prefixes: ["/room", "/world", "/commands", "/chat"], themeId: "room" },
  { prefixes: ["/combat"], themeId: "combat" },
  { prefixes: ["/campaigns"], themeId: "campaigns" },
  { prefixes: ["/economy"], themeId: "economy" },
  { prefixes: ["/characters", "/character"], themeId: "characters" },
  { prefixes: ["/quests"], themeId: "quests" },
];

function normalizePathname(pathname: string): string {
  const withoutQueryOrHash = pathname.split(/[?#]/, 1)[0] ?? "";
  const lowered = withoutQueryOrHash.trim().toLowerCase();
  if (lowered === "" || lowered === "/") return "/";
  const withLeadingSlash = lowered.startsWith("/") ? lowered : `/${lowered}`;
  return withLeadingSlash.replace(/\/+$/, "");
}

/**
 * Tema da trilha para uma rota. Função pura: a mesma entrada sempre
 * retorna o mesmo tema. Prefixos só casam em fronteira de segmento,
 * então `/combatants` não vira tema de combate.
 */
export function themeForPath(pathname: string): MusicTheme {
  const path = normalizePathname(pathname);
  for (const route of ROUTE_THEMES) {
    if (route.prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
      return MUSIC_THEMES[route.themeId];
    }
  }
  return MUSIC_THEMES.home;
}

/** Converte um grau da escala do tema para frequência em Hz. */
export function degreeToFrequency(theme: MusicTheme, degree: number, octaveOffset = 0): number {
  const scaleLength = theme.scaleSemitones.length;
  const octave = Math.floor(degree / scaleLength);
  const semitone = theme.scaleSemitones[degree - octave * scaleLength] ?? 0;
  const midi = theme.rootMidi + octaveOffset * 12 + octave * 12 + semitone;
  return 440 * 2 ** ((midi - 69) / 12);
}
