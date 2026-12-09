/**
 * Preferência de trilha sonora (ligado/desligado e volume).
 *
 * A lógica de parse/clamp é pura e testável. A leitura/escrita em
 * `localStorage` é protegida para nunca quebrar no SSR nem quando o
 * navegador bloqueia o armazenamento. Só a preferência de música é
 * persistida — nada sensível.
 */

export interface MusicPreference {
  enabled: boolean;
  /** Volume de 0 a 1. */
  volume: number;
}

export const MUSIC_PREFERENCE_STORAGE_KEY = "eldoria:music-preference:v1";

export const DEFAULT_MUSIC_PREFERENCE: MusicPreference = {
  // Desligado por padrão: a trilha só toca se o jogador ligar.
  enabled: false,
  volume: 0.4,
};

/** Limita o volume ao intervalo [0, 1]; valores inválidos viram o padrão. */
export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_MUSIC_PREFERENCE.volume;
  return Math.min(1, Math.max(0, volume));
}

/** Interpreta o valor salvo; qualquer formato inesperado vira o padrão. */
export function parseMusicPreference(raw: string | null | undefined): MusicPreference {
  if (!raw) return { ...DEFAULT_MUSIC_PREFERENCE };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULT_MUSIC_PREFERENCE };
    }
    const candidate = parsed as { enabled?: unknown; volume?: unknown };
    return {
      enabled: candidate.enabled === true,
      volume:
        typeof candidate.volume === "number"
          ? clampVolume(candidate.volume)
          : DEFAULT_MUSIC_PREFERENCE.volume,
    };
  } catch {
    return { ...DEFAULT_MUSIC_PREFERENCE };
  }
}

export function serializeMusicPreference(preference: MusicPreference): string {
  return JSON.stringify({
    enabled: preference.enabled === true,
    volume: clampVolume(preference.volume),
  });
}

export function loadMusicPreference(): MusicPreference {
  if (typeof window === "undefined") return { ...DEFAULT_MUSIC_PREFERENCE };
  try {
    return parseMusicPreference(window.localStorage.getItem(MUSIC_PREFERENCE_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_MUSIC_PREFERENCE };
  }
}

export function saveMusicPreference(preference: MusicPreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUSIC_PREFERENCE_STORAGE_KEY, serializeMusicPreference(preference));
  } catch {
    // Armazenamento indisponível (modo privado, cota etc.): a trilha
    // continua funcionando, só não lembra a preferência.
  }
}
