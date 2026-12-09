import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Map, Plus, Swords } from "lucide-react";
import { charactersQuery } from "@/features/characters/queries";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { portraits, sceneUrl } from "@/components/game/art";
import { Button } from "@/components/ui/button";
import { classInfo } from "@/features/characters/schema";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/characters")({
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead("Meus personagens", "Os personagens e legados da sua conta de Eldoria.", sceneUrl),
  component: Characters,
});

function Characters() {
  const { data } = useSuspenseQuery(charactersQuery);
  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Salão dos aventureiros</div>
          <h1>Seus personagens</h1>
          <p>Bem-vindo, {data.profile.display_name}. Escolha quem entra na mesa.</p>
        </Scene>
        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Seus legados</span>
              <h2>A próxima história é sua</h2>
              <p>
                {data.characters.length} de {data.limit} personagens
              </p>
            </div>
            <Button asChild disabled={data.characters.length >= data.limit}>
              <Link to="/characters/new">
                <Plus />
                Criar personagem
              </Link>
            </Button>
          </div>
          {data.characters.length === 0 ? (
            <div className="empty-state">
              <Swords size={38} />
              <h2>Um nome ainda não escrito</h2>
              <p>As crônicas aguardam o seu primeiro personagem.</p>
              <Button asChild>
                <Link to="/characters/new">
                  Criar meu personagem
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {data.characters.map((character) => (
                <article key={character.id} className="class-tile h-[430px]">
                  <img src={portraits[character.appearance]} alt={character.name} />
                  <div className="class-copy">
                    <span className="section-label">
                      Nível {character.level} · {character.race}
                    </span>
                    <h3>{character.name}</h3>
                    <p>{classInfo.find((entry) => entry.id === character.class_id)?.name}</p>
                    <div className="character-card-actions">
                      <Button asChild className="flex-1">
                        <Link to="/world" search={{ character: character.id }}>
                          <Map />
                          Jogar
                        </Link>
                      </Button>
                      <Button asChild className="flex-1" variant="outline">
                        <Link to="/character/$id" params={{ id: character.id }}>
                          Abrir ficha
                          <ArrowRight />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
