import { describe, expect, it } from "vitest";

import { parseCommand, type Command } from "@/features/commands/parser";

describe("parser de comandos", () => {
  it("reconhece viajar com destino", () => {
    const c = parseCommand("viajar Portão Leste");
    expect(c.kind).toBe("travel");
    expect((c as Command & { kind: "travel" }).target).toBe("Portão Leste");
  });

  it("reconhece viajar sem acento e com verbos variados", () => {
    expect(parseCommand("ir fortaleza").kind).toBe("travel");
    expect(parseCommand("caminhar floresta sussurrante").kind).toBe("travel");
    expect(parseCommand("va praca do juramento").kind).toBe("travel");
  });

  it("rejeita viajar sem destino", () => {
    const c = parseCommand("viajar");
    expect(c.kind).toBe("unknown");
    expect((c as Command & { kind: "unknown" }).reason).toContain("para onde viajar");
  });

  it("reconhece olhar", () => {
    expect(parseCommand("olhar").kind).toBe("look");
    expect(parseCommand("olhe").kind).toBe("look");
    expect(parseCommand("observar").kind).toBe("look");
  });

  it("reconhece examinar com alvo", () => {
    const c = parseCommand("examinar Caverna dos Ecos");
    expect(c.kind).toBe("examine");
    expect((c as Command & { kind: "examine" }).target).toBe("Caverna dos Ecos");
  });

  it("rejeita examinar sem alvo", () => {
    const c = parseCommand("examinar");
    expect(c.kind).toBe("unknown");
  });

  it("reconhece status e ajuda", () => {
    expect(parseCommand("status").kind).toBe("status");
    expect(parseCommand("posicao").kind).toBe("status");
    expect(parseCommand("onde").kind).toBe("status");
    expect(parseCommand("ajuda").kind).toBe("help");
    expect(parseCommand("comandos").kind).toBe("help");
  });

  it("marca comando desconhecido com motivo", () => {
    const c = parseCommand("atacar orc");
    expect(c.kind).toBe("unknown");
    expect((c as Command & { kind: "unknown" }).reason).toContain("Não reconheço");
  });

  it("ignora acentos e caixa", () => {
    expect(parseCommand("VIAJAR  PORtÃO  Leste").kind).toBe("travel");
    expect(parseCommand("  Olhar  ").kind).toBe("look");
    expect(parseCommand("Ajuda").kind).toBe("help");
  });

  it("comando vazio é unknown", () => {
    const c = parseCommand("");
    expect(c.kind).toBe("unknown");
    const c2 = parseCommand("   ");
    expect(c2.kind).toBe("unknown");
  });
});
