import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { CombatPanel } from "@/components/game/combat-panel";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/combat")({
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Combate de Eldoria",
      "Enfrente oponentes em turnos baseados em sua posição no mundo.",
      sceneUrl,
    ),
  component: Combat,
});

function Combat() {
  const { data } = useSuspenseQuery(charactersQuery);
  const [characterId, setCharacterId] = useState<string | null>(data.characters[0]?.id ?? null);

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Cofre do reino</div>
          <h1>Combate</h1>
          <p>Enfrente oponentes em turnos baseados em sua posição no mundo.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">World Engine · Fase 06</span>
              <h2>Arena de combate</h2>
              <p>Sistema de turnos: ataque, cura, fuga e registro de ações.</p>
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
                {data.characters.map((c) => (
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
              {characterId ? (
                <p className="form-status">
                  Selecione um oponente no mapa para iniciar um combate.
                </p>
              ) : null}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
