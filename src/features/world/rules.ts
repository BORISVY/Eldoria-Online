// Regras puras do World Engine. Nada aqui toca o banco: o mesmo código alimenta a interface,
// as validações de apresentação e os testes unitários.
export type WorldRoute = {
  from_id: string;
  to_id: string;
  travel_minutes: number;
  requires_level: number;
};

export type Exit = {
  location_id: string;
  travel_minutes: number;
  requires_level: number;
};

/** Caminhos são armazenados uma vez por par e valem nas duas direções. */
export function oppositeEnd(route: WorldRoute, locationId: string): string {
  return route.from_id === locationId ? route.to_id : route.from_id;
}

export function connects(route: WorldRoute, a: string, b: string): boolean {
  return (route.from_id === a && route.to_id === b) || (route.from_id === b && route.to_id === a);
}

/** Índice de adjacência simétrico: cada aresta aparece nos dois extremos. */
export function adjacency(routes: WorldRoute[]): Map<string, Exit[]> {
  const map = new Map<string, Exit[]>();
  const push = (from: string, exit: Exit) => {
    const list = map.get(from);
    if (list) list.push(exit);
    else map.set(from, [exit]);
  };
  for (const route of routes) {
    push(route.from_id, {
      location_id: route.to_id,
      travel_minutes: route.travel_minutes,
      requires_level: route.requires_level,
    });
    push(route.to_id, {
      location_id: route.from_id,
      travel_minutes: route.travel_minutes,
      requires_level: route.requires_level,
    });
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) => a.travel_minutes - b.travel_minutes || a.location_id.localeCompare(b.location_id),
    );
  }
  return map;
}

export function exitsFrom(routes: WorldRoute[], locationId: string): Exit[] {
  return adjacency(routes).get(locationId) ?? [];
}

export function findRoute(routes: WorldRoute[], from: string, to: string): WorldRoute | undefined {
  return routes.find((route) => connects(route, from, to));
}

/** Saída direta de `from` para `to`, no formato usado pelo painel de exploração. */
export function directExit(routes: WorldRoute[], from: string, to: string): Exit | undefined {
  const route = findRoute(routes, from, to);
  if (!route) return undefined;
  return {
    location_id: to,
    travel_minutes: route.travel_minutes,
    requires_level: route.requires_level,
  };
}

export function canTravel(route: WorldRoute | undefined, level: number): boolean {
  return Boolean(route) && level >= (route as WorldRoute).requires_level;
}

/** Distância mínima em minutos; rotas com nível insuficiente ficam de fora. */
export function shortestDistances(
  routes: WorldRoute[],
  origin: string,
  level: number,
): Map<string, number> {
  const graph = adjacency(routes);
  const distances = new Map<string, number>([[origin, 0]]);
  const queue = new Set<string>([origin]);

  while (queue.size > 0) {
    let current: string | undefined;
    let best = Number.POSITIVE_INFINITY;
    for (const id of queue) {
      const distance = distances.get(id) ?? Number.POSITIVE_INFINITY;
      if (distance < best) {
        best = distance;
        current = id;
      }
    }
    if (current === undefined) break;
    queue.delete(current);

    for (const exit of graph.get(current) ?? []) {
      if (exit.requires_level > level) continue;
      const candidate = best + exit.travel_minutes;
      if (candidate < (distances.get(exit.location_id) ?? Number.POSITIVE_INFINITY)) {
        distances.set(exit.location_id, candidate);
        queue.add(exit.location_id);
      }
    }
  }
  return distances;
}

export function travelTimeLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(days === 1 ? "1 dia" : `${days} dias`);
  if (hours > 0) parts.push(`${hours} h`);
  if (rest > 0 && days === 0) parts.push(`${rest} min`);
  return parts.join(" e ");
}

/**
 * Escolhe qual personagem a interface acompanha: o pedido explicitamente, senão o primeiro
 * personagem da conta. Retorna `null` quando a conta ainda não tem personagens.
 */
export function pickFocusCharacter<T extends { id: string }>(
  characters: T[],
  requestedId?: string,
): T | null {
  if (requestedId) {
    const requested = characters.find((character) => character.id === requestedId);
    if (requested) return requested;
  }
  return characters[0] ?? null;
}
