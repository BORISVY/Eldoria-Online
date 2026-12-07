// Parser puro de comandos de texto (Fase 03 — Comandos).
// Nenhuma entrada aqui toca o banco: apenas transforma texto livre em intenção estruturada.
import { z } from "zod";

export type Command =
  | { kind: "travel"; target: string }
  | { kind: "look" }
  | { kind: "examine"; target: string }
  | { kind: "status" }
  | { kind: "help" }
  | { kind: "unknown"; raw: string; reason: string };

export const commandSchema = z.object({
  character_id: z.string().uuid("Personagem inválido."),
  command: z.string().trim().min(1, "Comando vazio.").max(200, "Comando muito longo."),
});

export type CommandInput = z.infer<typeof commandSchema>;

const travelVerbs = new Set(["viajar", "ir", "va", "vamos", "caminhar", "percorrer"]);
const lookVerbs = new Set(["olhar", "olhe", "observar", "veja"]);
const examineVerbs = new Set(["examinar", "examine", "inspecionar"]);
const statusVerbs = new Set(["status", "posicao", "onde"]);
const helpVerbs = new Set(["ajuda", "help", "comandos", "lista"]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[áàãâä]/g, "a")
    .replace(/[éèêë]/g, "e")
    .replace(/[íìîï]/g, "i")
    .replace(/[óòõôö]/g, "o")
    .replace(/[úùûü]/g, "u")
    .replace(/[ç]/g, "c")
    .trim();
}

function words(text: string): string[] {
  return normalize(text)
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** Converte texto livre em um `Command`. Comandos inválidos viram `unknown` com um motivo legível — nunca alteram estado. */
export function parseCommand(raw: string): Command {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      kind: "unknown",
      raw,
      reason: "Comando vazio. Digite 'ajuda' para ver os comandos disponíveis.",
    };
  }

  const normalized = normalize(trimmed);
  const verb = words(normalized)[0];
  if (!verb) {
    return {
      kind: "unknown",
      raw,
      reason: "Comando vazio. Digite 'ajuda' para ver os comandos disponíveis.",
    };
  }

  // O alvo vem do texto original (preserva acentos e caixa), para bater com os nomes do banco.
  const firstSpace = trimmed.indexOf(" ");
  const rest = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  if (travelVerbs.has(verb)) {
    if (!rest) {
      return {
        kind: "unknown",
        raw,
        reason: "Diga para onde viajar, por exemplo: viajar Portão Leste.",
      };
    }
    return { kind: "travel", target: rest };
  }

  if (lookVerbs.has(verb)) {
    if (!rest) return { kind: "look" };
    return {
      kind: "unknown",
      raw,
      reason: "Não entendi esse alvo para olhar. Tente apenas 'olhar'.",
    };
  }

  if (examineVerbs.has(verb)) {
    if (!rest) {
      return {
        kind: "unknown",
        raw,
        reason: "Diga o que examinar, por exemplo: examinar Caverna dos Ecos.",
      };
    }
    return { kind: "examine", target: rest };
  }

  if (statusVerbs.has(verb)) return { kind: "status" };

  if (helpVerbs.has(verb)) return { kind: "help" };

  return {
    kind: "unknown",
    raw,
    reason: `Não reconheço o comando "${verb}". Digite 'ajuda' para ver os comandos disponíveis.`,
  };
}
