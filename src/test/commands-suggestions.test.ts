import { describe, expect, it } from "vitest";

import { suggestVerbs, suggestTargets } from "@/features/commands/suggestions";
import type { WorldRoute } from "@/features/world/rules";

const routes: WorldRoute[] = [
  { from_id: "praca", to_id: "fortaleza", travel_minutes: 5, requires_level: 1 },
  { from_id: "praca", to_id: "floresta", travel_minutes: 20, requires_level: 1 },
  { from_id: "floresta", to_id: "ruinas", travel_minutes: 25, requires_level: 1 },
];

const locations = [
  { id: "praca", name: "Praça do Juramento" },
  { id: "fortaleza", name: "Fortaleza de Valtherion" },
  { id: "floresta", name: "Floresta Sussurrante" },
  { id: "ruinas", name: "Ruínas de Aether" },
];

describe("sugestões de comandos", () => {
  it("lista todos os verbos quando o texto está vazio", () => {
    expect(suggestVerbs("")).toHaveLength(5);
    expect(suggestVerbs("  ")).toHaveLength(5);
  });

  it("filtra verbos pelo prefixo digitado", () => {
    expect(suggestVerbs("via").map((v) => v.text)).toEqual(["viajar"]);
    expect(suggestVerbs("ol").map((v) => v.text)).toEqual(["olhar"]);
    expect(suggestVerbs("ex").map((v) => v.text)).toEqual(["examinar"]);
    expect(suggestVerbs("xyz")).toEqual([]);
  });

  it("lista locais adjacentes e o local atual quando o texto está vazio", () => {
    const sugestoes = suggestTargets("", routes, "praca", locations);
    const nomes = sugestoes.map((s) => s.name);
    expect(nomes).toContain("Praça do Juramento");
    expect(nomes).toContain("Fortaleza de Valtherion");
    expect(nomes).toContain("Floresta Sussurrante");
    expect(nomes).not.toContain("Ruínas de Aether");
  });

  it("filtra locais pelo nome digitado (sem acento)", () => {
    const sugestoes = suggestTargets("valtherion", routes, "praca", locations);
    expect(sugestoes.map((s) => s.name)).toEqual(["Fortaleza de Valtherion"]);
  });

  it("inclui tempo de viagem e nível da rota", () => {
    const sugestoes = suggestTargets("fortaleza", routes, "praca", locations);
    expect(sugestoes).toHaveLength(1);
    expect(sugestoes[0]!.travel_minutes).toBe(5);
    expect(sugestoes[0]!.requires_level).toBe(1);
  });

  it("não sugere quando não há local atual", () => {
    expect(suggestTargets("fortaleza", routes, null, locations)).toEqual([]);
  });
});
