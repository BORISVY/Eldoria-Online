import { useCallback, useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Music, Volume2, VolumeX } from "lucide-react";
import { ProceduralMusicEngine } from "@/features/music/engine";
import {
  clampVolume,
  DEFAULT_MUSIC_PREFERENCE,
  loadMusicPreference,
  saveMusicPreference,
} from "@/features/music/preferences";
import { themeForPath } from "@/features/music/themes";

/**
 * Controle da trilha sonora procedural.
 *
 * - Começa desligado para quem nunca ligou (sem preferência salva).
 * - Se a preferência salva for "ligado", a trilha ainda assim só começa
 *   após a primeira interação (pointerdown/keydown), respeitando a
 *   política de autoplay do navegador — e o status diz isso.
 * - O tema acompanha a rota atual, inclusive a tela de login.
 */
export function MusicPlayer({ className }: { className?: string }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const theme = themeForPath(pathname);

  const [enabled, setEnabled] = useState(DEFAULT_MUSIC_PREFERENCE.enabled);
  const [volume, setVolume] = useState(DEFAULT_MUSIC_PREFERENCE.volume);
  const [hydrated, setHydrated] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(false);

  const engineRef = useRef<ProceduralMusicEngine | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const startMusic = useCallback(
    async (volumeOverride?: number) => {
      engineRef.current ??= new ProceduralMusicEngine(volumeOverride ?? volume);
      const started = await engineRef.current.start(theme, volumeOverride ?? volume);
      setPlaying(started);
      setAwaitingGesture(!started);
    },
    [theme, volume],
  );

  // Lê a preferência salva só no cliente (evita divergência com o SSR).
  useEffect(() => {
    const preference = loadMusicPreference();
    setEnabled(preference.enabled);
    setVolume(preference.volume);
    setAwaitingGesture(preference.enabled);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveMusicPreference({ enabled, volume });
  }, [hydrated, enabled, volume]);

  // Preferência "ligado" salva: aguarda a primeira interação fora do
  // próprio controle (interações dentro dele já são tratadas aqui).
  useEffect(() => {
    if (!enabled || !awaitingGesture || playing) return;
    const onFirstInteraction = (event: Event) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      void startMusic();
    };
    window.addEventListener("pointerdown", onFirstInteraction);
    window.addEventListener("keydown", onFirstInteraction);
    return () => {
      window.removeEventListener("pointerdown", onFirstInteraction);
      window.removeEventListener("keydown", onFirstInteraction);
    };
  }, [enabled, awaitingGesture, playing, startMusic]);

  // Troca de rota com a trilha tocando: fade para o tema da nova tela.
  useEffect(() => {
    if (playing) engineRef.current?.setTheme(theme);
  }, [playing, theme]);

  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  const toggle = () => {
    if (enabled) {
      setEnabled(false);
      setPlaying(false);
      setAwaitingGesture(false);
      engineRef.current?.stop();
    } else {
      setEnabled(true);
      // O clique é o gesto que autoriza o AudioContext.
      void startMusic();
    }
  };

  const handleVolumeChange = (nextVolume: number) => {
    const clamped = clampVolume(nextVolume);
    setVolume(clamped);
    // Mexer no volume também é uma interação válida para começar.
    if (enabled && awaitingGesture && !playing) void startMusic(clamped);
  };

  const status = playing
    ? `Tocando · ${theme.mode}`
    : enabled
      ? "Ligada — toque na tela ou pressione uma tecla para começar"
      : "Desligada";

  return (
    <div
      ref={containerRef}
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200/30 bg-stone-950/85 px-3 py-2 text-amber-50 shadow-lg backdrop-blur ${className ?? ""}`}
      aria-label="Trilha sonora"
    >
      <span className="flex items-center gap-2">
        <Music size={18} aria-hidden="true" className="text-amber-300" />
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">{theme.label}</span>
          <span className="text-xs text-amber-100/70" aria-live="polite">
            {status}
          </span>
        </span>
      </span>

      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        aria-label={enabled ? "Desligar trilha sonora" : "Ligar trilha sonora"}
        className="flex items-center gap-1.5 rounded-full border border-amber-200/40 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-amber-200/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        {enabled ? (
          <Volume2 size={16} aria-hidden="true" />
        ) : (
          <VolumeX size={16} aria-hidden="true" />
        )}
        {enabled ? "Desligar" : "Ligar"}
      </button>

      <label className="flex items-center gap-2 text-xs text-amber-100/80">
        Volume
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(volume * 100)}
          onChange={(event) => handleVolumeChange(Number(event.target.value) / 100)}
          aria-label="Volume da trilha sonora"
          className="w-24 accent-amber-400"
        />
        <span className="w-9 tabular-nums">{Math.round(volume * 100)}%</span>
      </label>
    </div>
  );
}
