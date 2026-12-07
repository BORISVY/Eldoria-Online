import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { CommandPanel } from "@/components/game/command-panel";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/commands")({
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Comandos de Eldoria",
      "Interaja com o mundo por texto: viaje, examine locais e consulte o status do seu personagem.",
      sceneUrl,
    ),
  component: Commands,
});

function Commands() {
  const { data } = useSuspenseQuery(charactersQuery);
  const [characterId, setCharacterId] = useState<string | null>(data.characters[0]?.id ?? null);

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
              <span className="section-label">World Engine · Fase 03</span>
              <h2>Seu legado por palavras</h2>
              <p>Viaje, examine e consulte seu status usando comandos em português.</p>
            </div>
          </div>

          {data.characters.length === 0 ? (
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
                {data.characters.map((character) => (
                  <Button
                    key={character.id}
                    type="button"
                    variant={character.id === characterId ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCharacterId(character.id)}
                  >
                    {character.name} (nível {character.level})
                  </Button>
                ))}
              </div>

              {characterId && <CommandPanel characterId={characterId} />}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
