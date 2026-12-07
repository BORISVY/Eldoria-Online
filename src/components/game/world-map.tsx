import type { WorldRoute } from "@/features/world/rules";
import { locationKindLabels } from "@/features/world/schema";

export type MapLocation = {
  id: string;
  name: string;
  kind: string;
  region_id: string;
  map_x: number;
  map_y: number;
  safe: boolean;
};

type WorldMapProps = {
  locations: MapLocation[];
  connections: WorldRoute[];
  currentId: string | null;
  focusId: string | null;
  reachable: Set<string>;
  presence: Record<string, number>;
  own: Record<string, number>;
  onSelect: (locationId: string) => void;
};

export function WorldMap({
  locations,
  connections,
  currentId,
  focusId,
  reachable,
  presence,
  own,
  onSelect,
}: WorldMapProps) {
  const byId = new Map(locations.map((location) => [location.id, location] as const));

  return (
    <div className="world-map-wrap">
      <div className="world-map" role="group" aria-label="Mapa de Valtherion">
        <svg
          className="world-map-edges"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {connections.map((route) => {
            const from = byId.get(route.from_id);
            const to = byId.get(route.to_id);
            if (!from || !to) return null;
            const active = route.from_id === currentId || route.to_id === currentId;
            return (
              <line
                key={`${route.from_id}-${route.to_id}`}
                x1={from.map_x}
                y1={from.map_y}
                x2={to.map_x}
                y2={to.map_y}
                className="map-edge"
                data-active={active}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {locations.map((location) => {
          const state =
            location.id === currentId
              ? "current"
              : location.id === focusId
                ? "selected"
                : reachable.has(location.id)
                  ? "reachable"
                  : "distant";
          const people = presence[location.id] ?? 0;
          const mine = own[location.id] ?? 0;
          return (
            <button
              key={location.id}
              type="button"
              className="map-node"
              data-state={state}
              data-kind={location.kind}
              style={{ left: `${location.map_x}%`, top: `${location.map_y}%` }}
              onClick={() => onSelect(location.id)}
              aria-pressed={location.id === focusId}
              aria-label={`${location.name}, ${locationKindLabels[location.kind] ?? location.kind}${
                location.id === currentId ? ", você está aqui" : ""
              }`}
            >
              <span className="map-node-dot" aria-hidden="true" />
              <span className="map-node-label">
                {location.name}
                {location.safe ? "" : " ⚔"}
              </span>
              {mine > 0 && (
                <span className="map-node-own" aria-hidden="true">
                  {mine}
                </span>
              )}
              {people > mine && (
                <span className="map-node-people" aria-hidden="true">
                  {people}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <ul className="map-legend" aria-label="Legenda do mapa">
        <li data-legend="current">Seu personagem</li>
        <li data-legend="selected">Local em foco</li>
        <li data-legend="reachable">Caminho aberto</li>
        <li data-legend="distant">Sem rota direta</li>
        <li data-legend="danger">Território hostil</li>
      </ul>
    </div>
  );
}
