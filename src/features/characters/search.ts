// Deep-link de personagem (?character=<uuid>) compartilhado pelas telas da mesa
// de jogo: a ficha abre Mundo/Combate/Missões/etc. já no personagem certo,
// sem o jogador precisar re-selecionar em cada tela. Só frontend: o backend
// continua validando posse em cada RPC.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateCharacterSearch(search: Record<string, unknown>): { character?: string } {
  const value = search["character"];
  return typeof value === "string" && UUID_RE.test(value) ? { character: value } : {};
}

export function pickInitialCharacterId(
  characters: ReadonlyArray<{ id: string }>,
  requested: string | undefined,
): string | null {
  if (requested && characters.some((entry) => entry.id === requested)) {
    return requested;
  }
  return characters[0]?.id ?? null;
}
