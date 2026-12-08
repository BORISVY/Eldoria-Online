// Fallback determinístico do próprio jogo. Não é IA e é rotulado como tal.
import { sanitizeNarrationOutput, truncateForPrompt } from "./sanitize";
import type { NarrationSuggestionInput } from "./types";

function stableHash(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function deterministicNarrationSuggestion(
  input: NarrationSuggestionInput,
  maxOutputChars: number,
): string {
  const title = truncateForPrompt(input.campaignTitle, 80) || "esta campanha";
  const direction = truncateForPrompt(input.masterDirection, 240);
  const lastEvent = input.recentEvents?.at(-1);
  const lastBeat = lastEvent ? truncateForPrompt(lastEvent.content, 220) : "";
  const templates = [
    `A cena se abre em ${title}, com um detalhe fora do lugar chamando a atenção do grupo. ${direction ? `Direção do mestre: ${direction}. ` : ""}Descreva o que muda no ambiente e termine com uma escolha clara para os jogadores, sem decidir o resultado por eles.`,
    `O silêncio depois do último acontecimento pesa sobre ${title}. ${lastBeat ? `Retome este fio: “${lastBeat}”. ` : ""}Apresente uma consequência visível, um sinal de perigo ou oportunidade e pergunte o que cada personagem faz.`,
    `Um novo elemento entra em cena em ${title}: uma pista, uma testemunha ou uma mudança no caminho. ${direction ? `Use esta direção: ${direction}. ` : ""}Mantenha o mistério, ofereça duas rotas possíveis e deixe a decisão com o grupo.`,
  ];
  const selected = templates[stableHash(`${title}:${direction}:${lastBeat}`) % templates.length];
  return sanitizeNarrationOutput(selected, maxOutputChars);
}
