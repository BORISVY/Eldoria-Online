import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { worldQuery } from "@/features/world/queries";
import { CommandPanel } from "@/components/game/command-panel";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/commands")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(charactersQuery),
      context.queryClient.ensureQueryData(worldQuery),
    ]),
  head: () =>
    pageHead(
      "Comandos de Eldoria",
      "Interaja com o mundo por texto: viaje, examine locais e consulte o status do seu personagem.",
      sceneUrl,
    ),
  component: Commands,
});

function Commands() {
  const characters = useSuspenseQuery(charactersQuery);
  const world = useSuspenseQuery(worldQuery);
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(characters.data.characters, search.character),
  );

  const character = characters.data.characters.find((c) => c.id === characterId);
  const position = world.data.positions.find((p) => p.character_id === characterId);

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Crônicas de Valtherion</div>
          <h1>Comandos de texto</h1>
          <p>Escreva o que deseja fazer e Eldoria responderá.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">A mesa por palavras</span>
              <h2>Seu legado por palavras</h2>
              <p>Viaje, examine e consulte seu status usando comandos em português.</p>
            </div>
          </div>

          {characters.data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para começar a usar os comandos.</p>
              <Button asChild>
                <Link to="/characters/new">Criar meu personagem</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="command-picker">
                <span className="section-label">Personagem</span>
                {characters.data.characters.map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    variant={c.id === characterId ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCharacterId(c.id)}
                  >
                    {c.name} (nível {c.level})
                  </Button>
                ))}
              </div>

              {characterId && character && position ? (
                <CommandPanel
                  characterId={characterId}
                  locations={world.data.locations.map((l) => ({ id: l.id, name: l.name }))}
                  routes={world.data.connections}
                  positions={world.data.positions}
                />
              ) : (
                <p className="form-status">
                  Esse personagem não tem posição registrada no mundo ainda.
                </p>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
