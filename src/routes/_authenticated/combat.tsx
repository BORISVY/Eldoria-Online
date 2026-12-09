import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { classInfo } from "@/features/characters/schema";
import { CombatPanel } from "@/components/game/combat-panel";
import { startCombat, startMonsterCombat } from "@/features/combat/combat.functions";
import type { CombatMonster, CombatOpponent, CombatStatePayload } from "@/features/combat/database";
import { combatLobbyQuery, combatStateQuery } from "@/features/combat/queries";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/combat")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Combate de Eldoria",
      "Desafie outro aventureiro no mesmo local em combate 1v1 por turnos.",
      sceneUrl,
    ),
  component: Combat,
});

function className(classId: string): string {
  return classInfo.find((entry) => entry.id === classId)?.name ?? classId;
}

function Combat() {
  const { data } = useSuspenseQuery(charactersQuery);
  const queryClient = useQueryClient();
  const start = useServerFn(startCombat);
  const startMonster = useServerFn(startMonsterCombat);
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [combatId, setCombatId] = useState<string | null>(null);
  const [startingOpponentId, setStartingOpponentId] = useState<string | null>(null);
  const [startingMonsterId, setStartingMonsterId] = useState<string | null>(null);
  const [startError, setStartError] = useState("");

  const lobbyQuery = useQuery({
    ...combatLobbyQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const lobby = lobbyQuery.data?.ok ? lobbyQuery.data.lobby : null;
  const lobbyError =
    lobbyQuery.data && !lobbyQuery.data.ok
      ? lobbyQuery.data.reason
      : lobbyQuery.isError
        ? "Não foi possível carregar a arena de combate."
        : "";

  // Retoma automaticamente um combate ativo após reload/troca de página.
  useEffect(() => {
    if (lobby?.active_combat_id) setCombatId(lobby.active_combat_id);
  }, [lobby?.active_combat_id]);

  const stateQuery = useQuery({
    ...combatStateQuery(combatId ?? ""),
    enabled: Boolean(combatId),
  });
  const state = stateQuery.data?.ok ? stateQuery.data.state : null;
  const stateError =
    stateQuery.data && !stateQuery.data.ok
      ? stateQuery.data.reason
      : stateQuery.isError
        ? "Não foi possível carregar o estado do combate."
        : "";

  function selectCharacter(nextCharacterId: string) {
    setCharacterId(nextCharacterId);
    setCombatId(null);
    setStartError("");
  }

  async function refreshCombat(nextState: CombatStatePayload | null) {
    if (nextState) {
      queryClient.setQueryData(["combat-state", nextState.combat.id], {
        ok: true,
        kind: "combat_state",
        state: nextState,
      });
    }
    await Promise.all([
      combatId
        ? queryClient.invalidateQueries({ queryKey: ["combat-state", combatId] })
        : Promise.resolve(),
      characterId
        ? queryClient.invalidateQueries({ queryKey: ["combat-lobby", characterId] })
        : Promise.resolve(),
    ]);
  }

  async function challenge(opponent: CombatOpponent) {
    if (!characterId || !lobby) return;
    setStartError("");
    setStartingOpponentId(opponent.id);
    try {
      const result = await start({
        data: {
          character_id: characterId,
          opponent_character_id: opponent.id,
          location_id: lobby.character.location_id,
        },
      });
      if (!result.ok) {
        setStartError(result.reason);
        await lobbyQuery.refetch();
        return;
      }
      setCombatId(result.combat.id);
      if (result.state) {
        queryClient.setQueryData(["combat-state", result.combat.id], {
          ok: true,
          kind: "combat_state",
          state: result.state,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["combat-lobby", characterId] });
    } catch {
      setStartError("Não foi possível iniciar o combate.");
    } finally {
      setStartingOpponentId(null);
    }
  }

  async function hunt(monster: CombatMonster) {
    if (!characterId) return;
    setStartError("");
    setStartingMonsterId(monster.id);
    try {
      const result = await startMonster({
        data: { character_id: characterId, monster_id: monster.id },
      });
      if (!result.ok) {
        setStartError(result.reason);
        await lobbyQuery.refetch();
        return;
      }
      setCombatId(result.combat.id);
      if (result.state) {
        queryClient.setQueryData(["combat-state", result.combat.id], {
          ok: true,
          kind: "combat_state",
          state: result.state,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["combat-lobby", characterId] });
    } catch {
      setStartError("Não foi possível iniciar o combate PvE.");
    } finally {
      setStartingMonsterId(null);
    }
  }

  const showArena = !combatId;

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Arena de Eldoria</div>
          <h1>Combate</h1>
          <p>
            Desafie outro aventureiro ou cace monstros do local, em turnos validados pelo servidor.
          </p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Combate 1v1</span>
              <h2>Arena de combate</h2>
              <p>
                Atacar, curar ou fugir. Vitória por morte concede XP e recompensa uma única vez.
              </p>
            </div>
          </div>

          {data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para iniciar combates.</p>
              <Button asChild>
                <Link to="/characters/new">Criar meu personagem</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="character-picker">
                <span className="section-label">Personagem</span>
                {data.characters.map((character) => (
                  <Button
                    key={character.id}
                    type="button"
                    variant={character.id === characterId ? "default" : "outline"}
                    size="sm"
                    onClick={() => selectCharacter(character.id)}
                  >
                    {character.name} (nível {character.level})
                  </Button>
                ))}
              </div>

              {lobbyQuery.isLoading && <p className="form-status">Carregando arena…</p>}
              {lobbyError && (
                <p className="form-status" role="alert">
                  {lobbyError}
                </p>
              )}
              {startError && (
                <p className="form-status" role="alert">
                  {startError}
                </p>
              )}

              {lobby && showArena && (
                <div className="combat-lobby">
                  <h3>
                    {lobby.character.name} em{" "}
                    {lobby.character.location_name ?? "local desconhecido"}
                  </h3>
                  {"attributes" in lobby.character && lobby.character.attributes && (
                    <p className="combat-progression">
                      Nível {lobby.character.level} · XP {lobby.character.experience}
                      {lobby.character.xp_for_next_level === null
                        ? " · nível máximo"
                        : ` / ${lobby.character.xp_for_next_level}`}{" "}
                      · FOR {lobby.character.attributes.strength} · DES{" "}
                      {lobby.character.attributes.dexterity} · CON{" "}
                      {lobby.character.attributes.constitution} · INT{" "}
                      {lobby.character.attributes.intelligence} · SAB{" "}
                      {lobby.character.attributes.wisdom} · CAR{" "}
                      {lobby.character.attributes.charisma}
                    </p>
                  )}
                  {!lobby.character.location_id ? (
                    <p>
                      Este personagem ainda não está posicionado no mundo.{" "}
                      <Link to="/world">Ir para o mapa</Link>
                    </p>
                  ) : lobby.opponents.length === 0 ? (
                    <p className="combatant-empty">
                      Nenhum aventureiro elegível neste local agora.
                    </p>
                  ) : (
                    <ul className="combat-opponent-list">
                      {lobby.opponents.map((opponent) => (
                        <li key={opponent.id} className="combat-opponent-item">
                          <span>
                            <strong>{opponent.name}</strong>
                            <small>
                              {className(opponent.class_id)} · nível {opponent.level}
                            </small>
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={startingOpponentId !== null}
                            onClick={() => void challenge(opponent)}
                          >
                            {startingOpponentId === opponent.id ? "Iniciando…" : "Desafiar"}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {lobby.character.location_id && (
                    <>
                      <h3 className="combat-monsters-title">Monstros neste local</h3>
                      {!("monsters" in lobby) || !lobby.monsters || lobby.monsters.length === 0 ? (
                        <p className="combatant-empty">
                          Nenhum monstro conhecido aqui. Viaje para locais selvagens para caçar.
                        </p>
                      ) : (
                        <ul className="combat-opponent-list">
                          {lobby.monsters.map((monster) => (
                            <li key={monster.id} className="combat-opponent-item">
                              <span>
                                <strong>{monster.name}</strong>
                                <small>
                                  Nível {monster.level} · {monster.max_hp} PV · {monster.xp_reward}{" "}
                                  XP · {monster.coins_reward} moedas
                                </small>
                                <small>{monster.description}</small>
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                disabled={startingMonsterId !== null}
                                onClick={() => void hunt(monster)}
                              >
                                {startingMonsterId === monster.id ? "Iniciando…" : "Caçar"}
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}

              {combatId && stateQuery.isLoading && (
                <p className="form-status">Carregando combate…</p>
              )}
              {combatId && stateError && (
                <p className="form-status" role="alert">
                  {stateError}
                </p>
              )}
              {characterId && state && (
                <>
                  <CombatPanel
                    characterId={characterId}
                    state={state}
                    onActionResult={(nextState) => void refreshCombat(nextState)}
                  />
                  {state.combat.status !== "active" && (
                    <Button
                      type="button"
                      variant="outline"
                      className="combat-back-button"
                      onClick={() => {
                        setCombatId(null);
                        void lobbyQuery.refetch();
                      }}
                    >
                      Voltar à arena
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
