// Sanitização e limites da saída narrativa. A IA sugere texto; nunca estado.

export const DEFAULT_MAX_OUTPUT_CHARS = 1800;

export function sanitizeNarrationOutput(raw: unknown, maxChars = DEFAULT_MAX_OUTPUT_CHARS): string {
  if (typeof raw !== "string") return "";
  const limit = Math.max(200, Math.min(4000, Math.trunc(maxChars) || DEFAULT_MAX_OUTPUT_CHARS));
  let text = raw
    .replace(/```(?:\w+)?/g, "")
    .replace(/<[^>]*>/g, " ")
    // Remove caracteres de controle, preservando quebras de linha e tabulações.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (text.length > limit) {
    const sliced = text.slice(0, limit);
    const lastBreak = Math.max(sliced.lastIndexOf("\n"), sliced.lastIndexOf(". "));
    text = (lastBreak > limit * 0.6 ? sliced.slice(0, lastBreak + 1) : sliced).trim();
  }
  return text;
}

export function isUsableNarration(text: string): boolean {
  return text.trim().length >= 20;
}

export function truncateForPrompt(value: string | undefined | null, maxChars: number): string {
  const clean = sanitizeNarrationOutput(value ?? "", Math.max(200, maxChars));
  return clean.length <= maxChars ? clean : clean.slice(0, maxChars).trim();
}
