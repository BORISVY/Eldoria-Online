import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Map as MapIcon, Swords } from "lucide-react";
import { z } from "zod";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { WorldMap } from "@/components/game/world-map";
import { ExplorationPanel } from "@/components/game/exploration-panel";
import { worldQuery } from "@/features/world/queries";
import { moveCharacter } from "@/features/world/world.functions";
import {
  directExit,
  exitsFrom,
  pickFocusCharacter,
  shortestDistances,
} from "@/features/world/rules";
import { dangerLabels } from "@/features/world/schema";
import { sceneUrl } from "@/components/game/art";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/world")({
  validateSearch: (search: Record<string, unknown>): { character?: string } => {
    const parsed = z.string().uuid().safeParse(search["character"]);
    return parsed.success ? { character: parsed.data } : {};
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(worldQuery),
  head: () =>
    pageHead(
      "Mapa de Valtherion",
      "Percorra as regiões, estradas e ruínas de Eldoria e acompanhe onde cada personagem está.",
      sceneUrl,
    ),
  component: World,
});

function World() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(worldQuery);
  const move = useServerFn(moveCharacter);
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const locationsById = useMemo(
    () => new Map(data.locations.map((location) => [location.id, location] as const)),
    [data.locations],
  );
  const positionsByCharacter = useMemo(
    () =>
      new Map(
        data.positions.map((position) => [position.character_id, position.location_id] as const),
      ),
    [data.positions],
  );
  const characterName = useMemo(
    () => new Map(data.characters.map((character) => [character.id, character.name] as const)),
    [data.characters],
  );
  const presence = useMemo(
    () =>
      Object.fromEntries(
        data.population.map((entry) => [entry.location_id, Number(entry.adventurers)] as const),
      ) as Record<string, number>,
    [data.population],
  );
  const own = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const position of data.positions) {
      counts[position.location_id] = (counts[position.location_id] ?? 0) + 1;
    }
    return counts;
  }, [data.positions]);

  const focus = pickFocusCharacter(data.characters, search.character);
  const currentId = focus ? (positionsByCharacter.get(focus.id) ?? null) : null;
  const focusId = selectedId ?? currentId ?? data.locations[0]?.id ?? null;
  const location = focusId ? locationsById.get(focusId) : undefined;
  const currentLocation = currentId ? locationsById.get(currentId) : undefined;
  const region = data.regions.find((item) => item.id === location?.region_id);
  const exits = focusId ? exitsFrom(data.connections, focusId) : [];
  const reachable = useMemo(
    () =>
      new Set(
        currentId ? exitsFrom(data.connections, currentId).map((exit) => exit.location_id) : [],
      ),
    [data.connections, currentId],
  );
  const distances = useMemo(
    () =>
      currentId && focus
        ? shortestDistances(data.connections, currentId, focus.level)
        : new Map<string, number>(),
    [data.connections, currentId, focus],
  );
  const ownHere = location
    ? data.characters.filter((character) => positionsByCharacter.get(character.id) === location.id)
    : [];
  const directRoute =
    currentId && focusId && focusId !== currentId
      ? (directExit(data.connections, currentId, focusId) ?? null)
      : null;

  async function travel(locationId: string) {
    if (!focus) return;
    setBusy(true);
    setMessage("");
    try {
      await move({ data: { character_id: focus.id, location_id: locationId } });
      await client.invalidateQueries({ queryKey: worldQuery.queryKey });
      setSelectedId(locationId);
      setMessage(
        `Viagem concluída. ${focus.name} chegou a ${locationsById.get(locationId)?.name ?? "destino"}.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível concluir a viagem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">As terras de Valtherion</div>
          <h1>O mundo depois da Ruptura</h1>
          <p>Estradas antigas, ruínas do Império e cada passo registrado nas crônicas.</p>
        </Scene>

        <section className="content-wrap">
          {data.characters.length === 0 ? (
            <div className="empty-state">
              <MapIcon size={38} />
              <h2>Nenhum nome no mapa</h2>
              <p>O mundo só se abre para quem tem um personagem para percorrê-lo.</p>
              <Button asChild>
                <Link to="/characters/new">
                  Criar meu personagem <Swords />
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="section-heading">
                <div>
                  <span className="section-label">World Engine · Fase 02</span>
                  <h2>Mapa de Valtherion</h2>
                  <p>
                    {data.locations.length} locais, {data.connections.length} caminhos e{" "}
                    {data.regions.length} regiões mapeadas.
                  </p>
                </div>
                <span className="text-xs text-muted-foreground flex items-center gap-2">
                  <MapIcon size={14} className="text-primary" />
                  {focus ? `${focus.name} · nível ${focus.level}` : "Selecione um personagem"}
                </span>
              </div>

              <div className="world-layout">
                <div className="world-main">
                  <WorldMap
                    locations={data.locations}
                    connections={data.connections}
                    currentId={currentId}
                    focusId={focusId}
                    reachable={reachable}
                    presence={presence}
                    own={own}
                    onSelect={(locationId) => {
                      setSelectedId(locationId);
                      setMessage("");
                    }}
                  />

                  <div className="world-regions">
                    {data.regions.map((item) => (
                      <article key={item.id}>
                        <span className="section-label">
                          {dangerLabels[item.danger_level] ?? "Perigo"} ·{" "}
                          {
                            data.locations.filter(
                              (locationItem) => locationItem.region_id === item.id,
                            ).length
                          }{" "}
                          locais
                        </span>
                        <h3>{item.name}</h3>
                        <p>{item.description}</p>
                      </article>
                    ))}
                  </div>
                </div>

                <aside className="world-side">
                  <div className="party-switch" aria-label="Personagens da sua conta">
                    <span className="section-label">Sua companhia</span>
                    {data.characters.map((character) => {
                      const at = locationsById.get(positionsByCharacter.get(character.id) ?? "");
                      return (
                        <Button
                          key={character.id}
                          type="button"
                          variant={character.id === focus?.id ? "default" : "outline"}
                          size="sm"
                          onClick={() => {
                            setSelectedId(null);
                            setMessage("");
                            void navigate({
                              to: "/world",
                              search: { character: character.id },
                              replace: true,
                            });
                          }}
                        >
                          {character.name}
                          {at ? ` · ${at.name}` : " · sem posição"}
                        </Button>
                      );
                    })}
                  </div>

                  <ExplorationPanel
                    location={location}
                    region={region}
                    currentLocation={currentLocation}
                    focusCharacter={focus}
                    exits={exits}
                    locationsById={locationsById}
                    population={location ? (presence[location.id] ?? 0) : 0}
                    ownHere={ownHere.map((character) => character.name)}
                    distanceMinutes={
                      location && currentId && location.id !== currentId
                        ? (distances.get(location.id) ?? null)
                        : null
                    }
                    directRoute={directRoute}
                    busy={busy}
                    message={message}
                    onTravel={travel}
                    onBackToCurrent={() => currentId && setSelectedId(currentId)}
                  />

                  <div className="travel-log">
                    <h3>Últimos deslocamentos</h3>
                    {data.travels.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Nenhuma viagem registrada ainda.
                      </p>
                    ) : (
                      <ul>
                        {data.travels.map((entry) => (
                          <li key={entry.id}>
                            <span>
                              <strong>
                                {characterName.get(entry.character_id) ?? "Personagem"}
                              </strong>{" "}
                              {locationsById.get(entry.from_location_id ?? "")?.name ?? "origem"} →{" "}
                              {locationsById.get(entry.to_location_id)?.name ?? "destino"}
                            </span>
                            <time dateTime={entry.travelled_at}>
                              {new Date(entry.travelled_at).toLocaleString("pt-BR", {
                                day: "2-digit",
                                month: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </aside>
              </div>
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
