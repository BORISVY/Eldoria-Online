import { Compass, Footprints, MapPin, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Region, WorldLocation } from "@/features/world/database";
import { dangerLabels, locationKindLabels } from "@/features/world/schema";
import { travelTimeLabel, type Exit } from "@/features/world/rules";

type ExplorationPanelProps = {
  location: WorldLocation | undefined;
  region: Region | undefined;
  currentLocation: WorldLocation | undefined;
  focusCharacter: { id: string; name: string; level: number } | null;
  exits: Exit[];
  locationsById: Map<string, WorldLocation>;
  population: number;
  ownHere: string[];
  distanceMinutes: number | null;
  directRoute: Exit | null;
  busy: boolean;
  message: string;
  onTravel: (locationId: string) => void;
  onBackToCurrent: () => void;
};

export function ExplorationPanel({
  location,
  region,
  currentLocation,
  focusCharacter,
  exits,
  locationsById,
  population,
  ownHere,
  distanceMinutes,
  directRoute,
  busy,
  message,
  onTravel,
  onBackToCurrent,
}: ExplorationPanelProps) {
  if (!location) {
    return (
      <section className="exploration-panel">
        <p className="form-status">Nenhum local selecionado neste mapa.</p>
      </section>
    );
  }

  const here = focusCharacter ? currentLocation?.id === location.id : false;
  const danger = dangerLabels[region?.danger_level ?? 1] ?? dangerLabels[1];

  return (
    <section className="exploration-panel" aria-live="polite">
      <header>
        <span className="section-label">
          {region?.name ?? "Terras de Valtherion"} ·{" "}
          {locationKindLabels[location.kind] ?? location.kind}
        </span>
        <h2>{location.name}</h2>
        <p className="exploration-tags">
          <span data-tone={location.safe ? "safe" : "risk"}>
            {location.safe ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
            {location.safe ? "Território seguro" : `Perigo: ${danger}`}
          </span>
          <span>
            <Users size={14} />
            {population === 1 ? "1 aventureiro" : `${population} aventureiros`}
          </span>
        </p>
      </header>

      <p className="exploration-description">{location.description}</p>
      {location.hint && <p className="exploration-hint">{location.hint}</p>}

      {ownHere.length > 0 && (
        <p className="exploration-presence">
          <MapPin size={14} />
          Seus personagens aqui: <strong>{ownHere.join(", ")}</strong>
        </p>
      )}

      {focusCharacter && !here && currentLocation && (
        <div className="exploration-route">
          <p>
            <Compass size={14} />
            {focusCharacter.name} está em <strong>{currentLocation.name}</strong>.
            {distanceMinutes !== null && distanceMinutes !== undefined && (
              <span> Rota mais curta: {travelTimeLabel(distanceMinutes)}.</span>
            )}
          </p>
          <div className="exploration-route-actions">
            {directRoute ? (
              <Button
                type="button"
                size="sm"
                disabled={busy || focusCharacter.level < directRoute.requires_level}
                onClick={() => onTravel(location.id)}
              >
                <Footprints size={14} />
                {focusCharacter.level < directRoute.requires_level
                  ? `Requer nível ${directRoute.requires_level}`
                  : `Viajar daqui · ${travelTimeLabel(directRoute.travel_minutes)}`}
              </Button>
            ) : (
              <span className="exploration-no-route">
                Não há caminho direto daqui — escolha um local vizinho do seu personagem.
              </span>
            )}
            <Button type="button" variant="link" className="px-1" onClick={onBackToCurrent}>
              Ver meu local
            </Button>
          </div>
        </div>
      )}

      {focusCharacter ? (
        <div className="exploration-exits">
          <h3>Saídas deste local</h3>
          {exits.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum caminho conhecido parte daqui.</p>
          ) : (
            <ul>
              {exits.map((exit) => {
                const target = locationsById.get(exit.location_id);
                const locked = focusCharacter.level < exit.requires_level;
                const adjacent = here;
                return (
                  <li key={exit.location_id}>
                    <div>
                      <span className="exit-name">{target?.name ?? exit.location_id}</span>
                      <span className="exit-meta">
                        <Footprints size={12} />
                        {travelTimeLabel(exit.travel_minutes)}
                        {locked ? ` · nível ${exit.requires_level}` : ""}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={adjacent ? "default" : "outline"}
                      disabled={busy || !adjacent || locked}
                      onClick={() => onTravel(exit.location_id)}
                    >
                      {adjacent ? (locked ? "Bloqueado" : "Viajar") : "Rota indireta"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {!here && (
            <p className="text-xs text-muted-foreground mt-3">
              Para percorrer estas rotas, posicione o personagem no local de partida.
            </p>
          )}
        </div>
      ) : (
        <p className="form-status">
          Crie ou selecione um personagem para explorar o mundo de Eldoria.
        </p>
      )}

      {message && (
        <p className="form-status" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
