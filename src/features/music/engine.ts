import { clampVolume } from "./preferences";
import { degreeToFrequency, type MusicTheme, type MusicWaveform } from "./themes";

/**
 * Motor WebAudio da trilha procedural.
 *
 * - Client-only: nenhum acesso a `window`/`AudioContext` na importação,
 *   então o SSR não quebra.
 * - O `AudioContext` só é criado/retomado em `start()`, que o componente
 *   só chama depois de um gesto do usuário (autoplay respeitado).
 * - Agendamento com lookahead simples: um intervalo curto agenda as
 *   notas dos próximos ~0,35 s.
 * - Cada tema toca num barramento (gain) próprio ligado ao gain master;
 *   trocar de tema faz fade-out do barramento antigo e fade-in do novo.
 * - `stop()` limpa o intervalo, faz fade e suspende o contexto;
 *   `dispose()` também fecha o contexto. Nós de nota se desconectam
 *   ao terminar (`onended`), sem vazamento.
 */

const SCHEDULER_INTERVAL_MS = 100;
const SCHEDULE_AHEAD_SECONDS = 0.35;
const FADE_SECONDS = 0.4;
const STEPS_PER_BAR = 8; // colcheias em 4/4

type AudioContextConstructor = typeof AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const candidate =
    window.AudioContext ??
    (window as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  return candidate ?? null;
}

export class ProceduralMusicEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private themeBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private theme: MusicTheme | null = null;
  private step = 0;
  private nextStepTime = 0;
  private volume: number;
  private playing = false;

  constructor(volume: number) {
    this.volume = clampVolume(volume);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get currentThemeId(): MusicTheme["id"] | null {
    return this.theme?.id ?? null;
  }

  /**
   * Começa (ou retoma) a trilha. Deve ser chamado a partir de um gesto
   * do usuário. Retorna `false` se WebAudio não estiver disponível.
   */
  async start(theme: MusicTheme, volume?: number): Promise<boolean> {
    if (volume !== undefined) this.volume = clampVolume(volume);
    const Constructor = audioContextConstructor();
    if (!Constructor) return false;

    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (!this.context) {
      this.context = new Constructor();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.context);
    }
    if (this.context.state === "suspended") {
      await this.context.resume();
    }
    if (this.context.state !== "running" || !this.masterGain) return false;

    this.masterGain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.05);

    if (this.playing) {
      if (this.theme?.id !== theme.id) this.setTheme(theme);
      return true;
    }

    this.theme = theme;
    this.themeBus = this.createThemeBus();
    this.step = 0;
    this.nextStepTime = this.context.currentTime + 0.06;
    this.playing = true;
    this.scheduleAhead();
    this.schedulerTimer = setInterval(() => this.scheduleAhead(), SCHEDULER_INTERVAL_MS);
    return true;
  }

  /** Troca de tema com fade, sem interromper o agendamento. */
  setTheme(theme: MusicTheme): void {
    if (!this.playing || !this.context || !this.masterGain) {
      this.theme = theme;
      return;
    }
    if (this.theme?.id === theme.id) return;

    const now = this.context.currentTime;
    const oldBus = this.themeBus;
    if (oldBus) {
      oldBus.gain.cancelScheduledValues(now);
      oldBus.gain.setValueAtTime(oldBus.gain.value, now);
      oldBus.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
      setTimeout(() => oldBus.disconnect(), (FADE_SECONDS + 0.1) * 1000);
    }

    this.theme = theme;
    this.themeBus = this.createThemeBus();
    this.step = 0;
    this.nextStepTime = now + 0.06;
    this.scheduleAhead();
  }

  setVolume(volume: number): void {
    this.volume = clampVolume(volume);
    if (this.context && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.03);
    }
  }

  /** Para a trilha com fade, limpa o intervalo e suspende o contexto. */
  stop(): void {
    this.playing = false;
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (!this.context || !this.themeBus) return;

    const context = this.context;
    const bus = this.themeBus;
    this.themeBus = null;
    const now = context.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);

    if (this.stopTimer !== null) clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(
      () => {
        this.stopTimer = null;
        bus.disconnect();
        // Só suspende se ninguém religou a trilha nesse meio-tempo.
        if (!this.playing && context.state === "running") {
          void context.suspend();
        }
      },
      (FADE_SECONDS + 0.1) * 1000,
    );
  }

  /** Para tudo e fecha o contexto (desmontagem do componente). */
  dispose(): void {
    this.stop();
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    const context = this.context;
    this.context = null;
    this.masterGain = null;
    this.themeBus = null;
    this.noiseBuffer = null;
    this.theme = null;
    if (context && context.state !== "closed") {
      void context.close();
    }
  }

  private createThemeBus(): GainNode {
    const context = this.context as AudioContext;
    const bus = context.createGain();
    const now = context.currentTime;
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(1, now + FADE_SECONDS);
    bus.connect(this.masterGain as GainNode);
    return bus;
  }

  /** Ruído determinístico (LCG com semente fixa) para a percussão. */
  private createNoiseBuffer(context: AudioContext): AudioBuffer {
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2f6e2b1;
    for (let index = 0; index < length; index += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[index] = seed / 0x3fffffff - 1;
    }
    return buffer;
  }

  private scheduleAhead(): void {
    if (!this.playing || !this.context || !this.theme || !this.themeBus) return;
    const stepDuration = 60 / this.theme.tempoBpm / 2;
    while (this.nextStepTime < this.context.currentTime + SCHEDULE_AHEAD_SECONDS) {
      this.scheduleStep(this.step, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.step = (this.step + 1) % this.theme.melodyPattern.length;
    }
  }

  private scheduleStep(step: number, time: number, stepDuration: number): void {
    const theme = this.theme as MusicTheme;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const stepInBar = step % STEPS_PER_BAR;
    const chordRoot = theme.chordRoots[bar % theme.chordRoots.length] ?? 0;
    const barDuration = stepDuration * STEPS_PER_BAR;

    // Pad: tríade do acorde do compasso, suave e longa.
    if (stepInBar === 0) {
      for (const degree of [chordRoot, chordRoot + 2, chordRoot + 4]) {
        this.scheduleTone({
          frequency: degreeToFrequency(theme, degree, 0),
          waveform: theme.padWaveform,
          time,
          duration: barDuration * 1.05,
          peakGain: 0.045,
          attack: Math.min(0.6, barDuration / 3),
        });
      }
    }

    // Baixo: fundamental no tempo 1, quinta no tempo 3.
    if (stepInBar === 0 || stepInBar === 4) {
      this.scheduleTone({
        frequency: degreeToFrequency(theme, stepInBar === 0 ? chordRoot : chordRoot + 4, -1),
        waveform: theme.bassWaveform,
        time,
        duration: stepDuration * 3.5,
        peakGain: 0.16,
        attack: 0.01,
      });
    }

    // Melodia: padrão determinístico do tema, uma oitava acima do pad.
    const melodyDegree = theme.melodyPattern[step];
    if (melodyDegree !== null && melodyDegree !== undefined) {
      this.scheduleTone({
        frequency: degreeToFrequency(theme, melodyDegree, 1),
        waveform: theme.melodyWaveform,
        time,
        duration: stepDuration * 1.9,
        peakGain: theme.melodyWaveform === "sawtooth" ? 0.05 : 0.11,
        attack: 0.02,
      });
    }

    if (theme.percussion > 0) {
      this.schedulePercussion(theme, stepInBar, time);
    }
  }

  private schedulePercussion(theme: MusicTheme, stepInBar: number, time: number): void {
    const context = this.context as AudioContext;
    const bus = this.themeBus as GainNode;

    // Tambor grave nos tempos 1 e 3 (sine com queda de frequência).
    if (stepInBar === 0 || stepInBar === 4) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(110, time);
      oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.18);
      gain.gain.setValueAtTime(0.22 * theme.percussion, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      oscillator.connect(gain).connect(bus);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(time);
      oscillator.stop(time + 0.25);
    }

    // Ruído filtrado nos contratempos (tempos 2 e 4).
    if ((stepInBar === 2 || stepInBar === 6) && this.noiseBuffer) {
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.08 * theme.percussion, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      source.connect(filter).connect(gain).connect(bus);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      source.start(time);
      source.stop(time + 0.15);
    }
  }

  private scheduleTone(options: {
    frequency: number;
    waveform: MusicWaveform;
    time: number;
    duration: number;
    peakGain: number;
    attack: number;
  }): void {
    const context = this.context as AudioContext;
    const bus = this.themeBus as GainNode;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = options.waveform;
    oscillator.frequency.value = options.frequency;
    gain.gain.setValueAtTime(0.0001, options.time);
    gain.gain.exponentialRampToValueAtTime(options.peakGain, options.time + options.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, options.time + options.duration);
    oscillator.connect(gain).connect(bus);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(options.time);
    oscillator.stop(options.time + options.duration + 0.05);
  }
}
