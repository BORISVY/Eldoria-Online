import { describe, expect, it } from "vitest";
import { degreeToFrequency, MUSIC_THEMES, themeForPath } from "@/features/music/themes";
import {
  clampVolume,
  DEFAULT_MUSIC_PREFERENCE,
  parseMusicPreference,
  serializeMusicPreference,
} from "@/features/music/preferences";

describe("themeForPath", () => {
  it("maps login/auth routes to the auth theme", () => {
    expect(themeForPath("/auth").id).toBe("auth");
    expect(themeForPath("/auth/").id).toBe("auth");
    expect(themeForPath("/reset-password").id).toBe("auth");
    expect(themeForPath("/reset-password?token=abc").id).toBe("auth");
  });

  it("maps room/world routes to the room theme", () => {
    expect(themeForPath("/room").id).toBe("room");
    expect(themeForPath("/world").id).toBe("room");
    expect(themeForPath("/commands").id).toBe("room");
    expect(themeForPath("/chat").id).toBe("room");
    expect(themeForPath("/room/praca-do-juramento").id).toBe("room");
  });

  it("maps each remaining context to its theme", () => {
    expect(themeForPath("/combat").id).toBe("combat");
    expect(themeForPath("/campaigns").id).toBe("campaigns");
    expect(themeForPath("/campaigns/123").id).toBe("campaigns");
    expect(themeForPath("/economy").id).toBe("economy");
    expect(themeForPath("/characters").id).toBe("characters");
    expect(themeForPath("/character/abc").id).toBe("characters");
    expect(themeForPath("/quests").id).toBe("quests");
  });

  it("falls back to the home theme for home and unknown routes", () => {
    expect(themeForPath("/").id).toBe("home");
    expect(themeForPath("").id).toBe("home");
    expect(themeForPath("/alguma-outra-tela").id).toBe("home");
  });

  it("only matches prefixes on segment boundaries", () => {
    expect(themeForPath("/combatants").id).toBe("home");
    expect(themeForPath("/author").id).toBe("home");
    expect(themeForPath("/chatbot").id).toBe("home");
  });

  it("is deterministic and every theme has a complete fixed pattern", () => {
    expect(themeForPath("/combat")).toBe(themeForPath("/combat"));
    for (const theme of Object.values(MUSIC_THEMES)) {
      expect(theme.label.length).toBeGreaterThan(0);
      expect(theme.tempoBpm).toBeGreaterThan(0);
      expect(theme.scaleSemitones.length).toBeGreaterThan(0);
      expect(theme.melodyPattern).toHaveLength(32);
      expect(theme.chordRoots).toHaveLength(4);
      expect(theme.percussion).toBeGreaterThanOrEqual(0);
      expect(theme.percussion).toBeLessThanOrEqual(1);
    }
  });

  it("converts scale degrees to frequencies deterministically", () => {
    const home = MUSIC_THEMES.home;
    // Fundamental do tema (Ré3) e a mesma nota uma oitava acima.
    expect(degreeToFrequency(home, 0)).toBeCloseTo(146.83, 1);
    expect(degreeToFrequency(home, 7)).toBeCloseTo(degreeToFrequency(home, 0) * 2, 5);
    expect(degreeToFrequency(home, 0, 1)).toBeCloseTo(degreeToFrequency(home, 0) * 2, 5);
  });
});

describe("music preference", () => {
  it("defaults to disabled when nothing was saved", () => {
    expect(DEFAULT_MUSIC_PREFERENCE.enabled).toBe(false);
    expect(parseMusicPreference(null)).toEqual(DEFAULT_MUSIC_PREFERENCE);
    expect(parseMusicPreference(undefined)).toEqual(DEFAULT_MUSIC_PREFERENCE);
    expect(parseMusicPreference("")).toEqual(DEFAULT_MUSIC_PREFERENCE);
  });

  it("clamps volume to [0, 1] and rejects non-finite values", () => {
    expect(clampVolume(0.5)).toBe(0.5);
    expect(clampVolume(0)).toBe(0);
    expect(clampVolume(1)).toBe(1);
    expect(clampVolume(-0.5)).toBe(0);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_MUSIC_PREFERENCE.volume);
    expect(clampVolume(Number.POSITIVE_INFINITY)).toBe(DEFAULT_MUSIC_PREFERENCE.volume);
  });

  it("round-trips a saved preference", () => {
    const preference = { enabled: true, volume: 0.75 };
    expect(parseMusicPreference(serializeMusicPreference(preference))).toEqual(preference);
  });

  it("sanitizes malformed saved values instead of trusting them", () => {
    expect(parseMusicPreference("not json")).toEqual(DEFAULT_MUSIC_PREFERENCE);
    expect(parseMusicPreference('"ligado"')).toEqual(DEFAULT_MUSIC_PREFERENCE);
    expect(parseMusicPreference('{"enabled":"sim","volume":"alto"}')).toEqual(
      DEFAULT_MUSIC_PREFERENCE,
    );
    expect(parseMusicPreference('{"enabled":true,"volume":5}')).toEqual({
      enabled: true,
      volume: 1,
    });
    expect(parseMusicPreference('{"enabled":true,"volume":-1}')).toEqual({
      enabled: true,
      volume: 0,
    });
  });
});
