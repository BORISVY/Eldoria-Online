import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { charactersQuery } from "@/features/characters/queries";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { portraits, sceneUrl } from "@/components/game/art";
import { Button } from "@/components/ui/button";
import { classInfo } from "@/features/characters/schema";
import { pageHead } from "@/lib/metadata";
import { attributeLabels, xpForNextLevel, type Attributes } from "@/features/progression/rules";

export const Route = createFileRoute("/_authenticated/character/$id")({
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Ficha do personagem",
      "Seu personagem, sua origem e seu legado em Eldoria.",
      sceneUrl,
    ),
  component: Sheet,
});

function Sheet() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(charactersQuery);
  const character = data.characters.find((entry) => entry.id === id);
  const attributes = data.attributes.find((entry) => entry.character_id === id);
  const nextLevelXp = character ? xpForNextLevel(character.level) : null;

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Seu legado em Eldoria</div>
          <h1>{character?.name ?? "Personagem não encontrado"}</h1>
          {character && (
            <p>
              {character.race} · {classInfo.find((entry) => entry.id === character.class_id)?.name}{" "}
              · Nível {character.level}
            </p>
          )}
        </Scene>
        <section className="content-wrap">
          <Button asChild variant="link" className="px-0 text-muted-foreground">
            <Link to="/characters">
              <ArrowLeft />
              Meus personagens
            </Link>
          </Button>
          {character ? (
            <div className="character-sheet">
              <img src={portraits[character.appearance]} alt={character.name} />
              <div>
                <span className="section-label">Identidade</span>
                <h2 className="text-3xl mt-2 mb-7">{character.name}</h2>
                <dl className="grid grid-cols-3 gap-6 border-y border-border py-6 text-sm">
                  <div>
                    <dt className="text-muted-foreground mb-2">Raça</dt>
                    <dd>{character.race}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground mb-2">Classe</dt>
                    <dd>{classInfo.find((entry) => entry.id === character.class_id)?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground mb-2">Nível</dt>
                    <dd>{character.level}</dd>
                  </div>
                </dl>

                <h3 className="text-xl mt-7 mb-3">Atributos e progressão</h3>
                {attributes ? (
                  <>
                    <p className="text-sm text-muted-foreground mb-4">
                      XP {attributes.experience}
                      {nextLevelXp === null
                        ? " · nível máximo"
                        : ` / ${nextLevelXp} para o nível ${character.level + 1}`}
                    </p>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                      {(Object.keys(attributeLabels) as Array<keyof Attributes>).map((key) => (
                        <div key={key} className="border border-border rounded p-3">
                          <dt className="text-muted-foreground">{attributeLabels[key]}</dt>
                          <dd className="text-lg font-semibold">{attributes[key]}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                ) : (
                  <p className="form-status">
                    Atributos ainda não aplicados no banco. Aplique o SQL 0010 para inicializar a
                    progressão deste personagem.
                  </p>
                )}

                <h3 className="text-xl mt-7 mb-3">Sua história</h3>
                <p className="text-sm text-muted-foreground leading-7 whitespace-pre-wrap break-words">
                  {character.history || "Um passado ainda envolto em mistério."}
                </p>
              </div>
            </div>
          ) : (
            <p className="form-status mt-8">Este personagem não está disponível na sua conta.</p>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
