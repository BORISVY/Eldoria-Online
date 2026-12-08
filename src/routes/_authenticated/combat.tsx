import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { classInfo } from "@/features/characters/schema";
import { CombatPanel } from "@/components/game/combat-panel";
import { startCombat } from "@/features/combat/combat.functions";
import type { CombatOpponent, CombatStatePayload } from "@/features/combat/database";
import { combatLobbyQuery, combatStateQuery } from "@/features/combat/queries";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/combat")({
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
  const [characterId, setCharacterId] = useState<string | null>(data.characters[0]?.id ?? null);
  const [combatId, setCombatId] = useState<string | null>(null);
  const [startingOpponentId, setStartingOpponentId] = useState<string | null>(null);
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

  const showArena = !combatId;

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Arena de Eldoria</div>
          <h1>Combate</h1>
          <p>Desafie outro aventureiro no mesmo local, em turnos validados pelo servidor.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Combate 1v1</span>
              <h2>Arena de combate</h2>
              <p>Atacar, curar ou fugir — somente no seu turno.</p>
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
                  {!lobby.character.location_id ? (
                    <p>
                      Este personagem ainda não está posicionado no mundo.{" "}
                      <Link to="/world">Ir para o mapa</Link>
                    </p>
                  ) : lobby.opponents.length === 0 ? (
                    <p className="combatant-empty">
                      Nenhum oponente elegível neste local agora. Outro aventureiro precisa estar
                      aqui e fora de combate.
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
