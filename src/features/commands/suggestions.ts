// Sugestões de autocompletar para comandos (Fase 04 — Interface de texto).
// Nada aqui toca o banco: apenas filtra verbos e locais com base no texto digitado.
import { normalize } from "./parser";
import type { WorldRoute } from "@/features/world/rules";

export type LocationSuggestion = {
  id: string;
  name: string;
  travel_minutes?: number;
  requires_level?: number;
};

const verbs = [
  { text: "viajar", hint: "Mova seu personagem para um local vizinho" },
  { text: "olhar", hint: "Descreve onde você está e lista os caminhos" },
  { text: "examinar", hint: "Descreve um local do mundo" },
  { text: "status", hint: "Mostra onde seu personagem está e seu nível" },
  { text: "ajuda", hint: "Mostra a lista de comandos disponíveis" },
];

/** Sugere verbos de comando que começam com o texto digitado. */
export function suggestVerbs(text: string): Array<{ text: string; hint: string }> {
  const normalized = text.toLowerCase().trim();
  if (!normalized) return verbs;
  return verbs.filter((verb) => verb.text.startsWith(normalized));
}

/**
 * Sugere locais para viajar/examinar.
 * Inclui o local atual e os locais adjacentes a ele, filtrados pelo nome.
 */
export function suggestTargets(
  text: string,
  routes: WorldRoute[],
  currentLocationId: string | null,
  locations: Array<{ id: string; name: string }>,
): LocationSuggestion[] {
  const normalized = normalize(text).toLowerCase().trim();
  if (!currentLocationId) return [];

  const adjacentIds = new Set<string>();
  for (const route of routes) {
    if (route.from_id === currentLocationId) adjacentIds.add(route.to_id);
    if (route.to_id === currentLocationId) adjacentIds.add(route.from_id);
  }

  return locations
    .filter((loc) => adjacentIds.has(loc.id) || loc.id === currentLocationId)
    .filter((loc) => !normalized || normalize(loc.name).toLowerCase().includes(normalized))
    .map((loc) => {
      const route = routes.find(
        (r) =>
          (r.from_id === currentLocationId && r.to_id === loc.id) ||
          (r.from_id === loc.id && r.to_id === currentLocationId),
      );
      const entry: LocationSuggestion = { id: loc.id, name: loc.name };
      if (route?.travel_minutes !== undefined) entry.travel_minutes = route.travel_minutes;
      if (route?.requires_level !== undefined) entry.requires_level = route.requires_level;
      return entry;
    });
}
