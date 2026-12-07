// Histórico de comandos de texto (Fase 04 — Interface de texto).
// Armazenado no localStorage do navegador; nunca toca o banco.
export type CommandHistoryEntry = {
  id: string;
  characterId: string;
  command: string;
  kind: "travel" | "look" | "examine" | "status" | "help" | "unknown";
  summary: string;
  timestamp: string;
};

const STORAGE_KEY = "eldoria:command-history";
const MAX_ENTRIES = 50;

function nextId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getCommandHistory(characterId?: string): CommandHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as CommandHistoryEntry[];
    const filtered = characterId ? list.filter((entry) => entry.characterId === characterId) : list;
    return [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}

export function saveCommandEntry(
  entry: Omit<CommandHistoryEntry, "id" | "timestamp"> & {
    timestamp?: string;
  },
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as CommandHistoryEntry[]) : [];
    const newEntry: CommandHistoryEntry = {
      id: nextId(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    const updated = [newEntry, ...list].slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Storage indisponível: ignora silenciosamente.
  }
}

export function clearCommandHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignora.
  }
}
