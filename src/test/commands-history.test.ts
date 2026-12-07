import { describe, expect, it, beforeEach, afterEach } from "vitest";

import {
  getCommandHistory,
  saveCommandEntry,
  clearCommandHistory,
  type CommandHistoryEntry,
} from "@/features/commands/history";

const baseEntry: Omit<CommandHistoryEntry, "id" | "timestamp"> = {
  characterId: "char-1",
  command: "viajar Portão Leste",
  kind: "travel",
  summary: "Viagem concluída.",
};

beforeEach(() => {
  clearCommandHistory();
});

afterEach(() => {
  clearCommandHistory();
});

describe("histórico de comandos", () => {
  it("devolve lista vazia quando não há entradas", () => {
    expect(getCommandHistory("char-1")).toEqual([]);
  });

  it("salva e recupera entradas ordenadas pela mais recente", () => {
    saveCommandEntry({ ...baseEntry, timestamp: "2026-12-07T10:00:00Z" });
    saveCommandEntry({
      ...baseEntry,
      command: "olhar",
      kind: "look",
      timestamp: "2026-12-07T11:00:00Z",
    });

    const history = getCommandHistory("char-1");
    expect(history).toHaveLength(2);
    expect(history[0]!.command).toBe("olhar");
    expect(history[1]!.command).toBe("viajar Portão Leste");
    expect(history[0]!.id).toBeDefined();
    expect(history[0]!.timestamp).toBeDefined();
  });

  it("filtra por personagem", () => {
    saveCommandEntry({ ...baseEntry, characterId: "char-1", timestamp: "2026-12-07T10:00:00Z" });
    saveCommandEntry({ ...baseEntry, characterId: "char-2", timestamp: "2026-12-07T10:00:00Z" });

    expect(getCommandHistory("char-1")).toHaveLength(1);
    expect(getCommandHistory("char-2")).toHaveLength(1);
    expect(getCommandHistory("char-3")).toHaveLength(0);
  });

  it("limita a quantidade de entradas mantendo as mais recentes", () => {
    for (let i = 0; i < 55; i++) {
      saveCommandEntry({
        ...baseEntry,
        command: `comando ${i}`,
        timestamp: `2026-12-07T10:${i < 10 ? "0" : ""}${i}:00Z`,
      });
    }

    const history = getCommandHistory("char-1");
    expect(history).toHaveLength(50);
    expect(history[0]!.command).toBe("comando 54");
  });

  it("limpa todo o histórico", () => {
    saveCommandEntry({ ...baseEntry, timestamp: "2026-12-07T10:00:00Z" });
    expect(getCommandHistory("char-1")).toHaveLength(1);

    clearCommandHistory();
    expect(getCommandHistory("char-1")).toEqual([]);
  });
});
