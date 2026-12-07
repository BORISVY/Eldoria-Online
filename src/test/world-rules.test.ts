import { describe, expect, it } from "vitest";

import {
  adjacency,
  canTravel,
  connects,
  directExit,
  exitsFrom,
  findRoute,
  pickFocusCharacter,
  shortestDistances,
  travelTimeLabel,
  type WorldRoute,
} from "@/features/world/rules";

const pracaFortaleza: WorldRoute = {
  from_id: "praca",
  to_id: "fortaleza",
  travel_minutes: 5,
  requires_level: 1,
};

const routes: WorldRoute[] = [
  pracaFortaleza,
  { from_id: "praca", to_id: "floresta", travel_minutes: 20, requires_level: 1 },
  { from_id: "floresta", to_id: "ruinas", travel_minutes: 25, requires_level: 1 },
  { from_id: "praca", to_id: "caverna", travel_minutes: 90, requires_level: 3 },
  { from_id: "ruinas", to_id: "caverna", travel_minutes: 35, requires_level: 4 },
];

describe("rotas do mundo", () => {
  it("reconhece o caminho nas duas direções", () => {
    expect(connects(pracaFortaleza, "praca", "fortaleza")).toBe(true);
    expect(connects(pracaFortaleza, "fortaleza", "praca")).toBe(true);
    expect(connects(pracaFortaleza, "praca", "ruinas")).toBe(false);
  });

  it("indexa cada aresta nos dois extremos, do caminho mais curto ao mais longo", () => {
    const graph = adjacency(routes);
    expect(graph.get("praca")?.map((exit) => exit.location_id)).toEqual([
      "fortaleza",
      "floresta",
      "caverna",
    ]);
    expect(graph.get("fortaleza")?.map((exit) => exit.location_id)).toEqual(["praca"]);
    expect(graph.get("desconhecido")).toBeUndefined();
  });

  it("lista saídas vazias para um local isolado", () => {
    expect(exitsFrom(routes, "ilha")).toEqual([]);
  });

  it("encontra a rota direta independentemente da ordem gravada", () => {
    expect(findRoute(routes, "fortaleza", "praca")?.travel_minutes).toBe(5);
    expect(findRoute(routes, "praca", "ruinas")).toBeUndefined();
  });

  it("descreve a saída direta no formato consumido pelo painel", () => {
    expect(directExit(routes, "praca", "floresta")).toEqual({
      location_id: "floresta",
      travel_minutes: 20,
      requires_level: 1,
    });
    expect(directExit(routes, "praca", "ruinas")).toBeUndefined();
  });

  it("bloqueia rotas acima do nível do personagem", () => {
    const direta = findRoute(routes, "praca", "caverna");
    expect(canTravel(direta, 2)).toBe(false);
    expect(canTravel(direta, 3)).toBe(true);
    expect(canTravel(undefined, 10)).toBe(false);
  });

  it("calcula a distância mínima ignorando caminhos bloqueados por nível", () => {
    const nivel1 = shortestDistances(routes, "praca", 1);
    expect(nivel1.get("praca")).toBe(0);
    expect(nivel1.get("floresta")).toBe(20);
    expect(nivel1.get("ruinas")).toBe(45);
    expect(nivel1.has("caverna")).toBe(false);

    const nivel3 = shortestDistances(routes, "praca", 3);
    expect(nivel3.get("caverna")).toBe(90);
    expect(nivel3.get("ruinas")).toBe(45);
  });

  it("formata o tempo de viagem em minutos, horas e dias", () => {
    expect(travelTimeLabel(5)).toBe("5 min");
    expect(travelTimeLabel(60)).toBe("1 h");
    expect(travelTimeLabel(90)).toBe("1 h e 30 min");
    expect(travelTimeLabel(1440)).toBe("1 dia");
    expect(travelTimeLabel(1500)).toBe("1 dia e 1 h");
  });
});

describe("personagem em foco", () => {
  const characters = [{ id: "a" }, { id: "b" }];

  it("usa o personagem pedido quando ele pertence à conta", () => {
    expect(pickFocusCharacter(characters, "b")).toEqual({ id: "b" });
  });

  it("cai no primeiro personagem quando o pedido é inválido", () => {
    expect(pickFocusCharacter(characters, "z")).toEqual({ id: "a" });
    expect(pickFocusCharacter(characters)).toEqual({ id: "a" });
  });

  it("devolve nulo sem personagens", () => {
    expect(pickFocusCharacter([], "a")).toBeNull();
  });
});
