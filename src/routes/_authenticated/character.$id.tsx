import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Coins,
  Map,
  MessagesSquare,
  ScrollText,
  Swords,
  Terminal,
} from "lucide-react";
import { charactersQuery } from "@/features/characters/queries";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { portraits, sceneUrl } from "@/components/game/art";
import { Button } from "@/components/ui/button";
import { classInfo } from "@/features/characters/schema";
import { pageHead } from "@/lib/metadata";
import {
  attributeLabels,
  attributeModifier,
  xpForNextLevel,
  xpRequiredForLevel,
  type Attributes,
} from "@/features/progression/rules";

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

/*
 * Ficha como centro da mesa (padrão D&D Beyond): identidade e vitais no topo,
 * atributos com modificador, XP visível e ações rápidas que abrem cada sistema
 * já neste personagem (?character=), sem caça ao tesouro entre telas.
 */
function Sheet() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(charactersQuery);
  const character = data.characters.find((entry) => entry.id === id);
  const attributes = data.attributes.find((entry) => entry.character_id === id);
  const nextLevelXp = character ? xpForNextLevel(character.level) : null;
  const xpProgress =
    character && attributes && nextLevelXp !== null
      ? Math.max(
          0,
          Math.min(
            100,
            ((attributes.experience - xpRequiredForLevel(character.level)) /
              Math.max(1, nextLevelXp - xpRequiredForLevel(character.level))) *
              100,
          ),
        )
      : null;

  const quickActions = character
    ? [
        { to: "/world", label: "Explorar o mundo", hint: "Mapa e viagens", icon: Map },
        { to: "/combat", label: "Combate", hint: "PvP e monstros", icon: Swords },
        { to: "/quests", label: "Missões", hint: "Objetivos e recompensas", icon: ScrollText },
        { to: "/economy", label: "Economia", hint: "Moedas, itens e loja", icon: Coins },
        { to: "/chat", label: "Chat local", hint: "Quem está no local", icon: MessagesSquare },
        { to: "/commands", label: "Comandos", hint: "Jogar por texto", icon: Terminal },
        { to: "/campaigns", label: "Campanhas", hint: "Histórias com mestre", icon: BookOpen },
      ]
    : [];

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Ficha do personagem</div>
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
              <div className="sheet-portrait">
                <img src={portraits[character.appearance]} alt={character.name} />
                <dl className="sheet-vitals">
                  <div>
                    <dt>Nível</dt>
                    <dd>{character.level}</dd>
                  </div>
                  <div>
                    <dt>Classe</dt>
                    <dd>{classInfo.find((entry) => entry.id === character.class_id)?.name}</dd>
                  </div>
                  <div>
                    <dt>Raça</dt>
                    <dd>{character.race}</dd>
                  </div>
                </dl>
              </div>
              <div className="sheet-main">
                <nav className="quick-actions" aria-label={`Ações de ${character.name}`}>
                  {quickActions.map((action) => {
                    const Icon = action.icon;
                    return (
                      <Link
                        key={action.to}
                        to={action.to}
                        search={{ character: character.id }}
                        className="quick-action"
                      >
                        <Icon aria-hidden="true" />
                        <span>
                          <strong>{action.label}</strong>
                          <small>{action.hint}</small>
                        </span>
                      </Link>
                    );
                  })}
                </nav>

                <h2 className="sheet-heading">Atributos e progressão</h2>
                {attributes ? (
                  <>
                    <div className="xp-block">
                      <div className="xp-labels">
                        <span>XP {attributes.experience}</span>
                        <span>
                          {nextLevelXp === null
                            ? "Nível máximo"
                            : `${nextLevelXp} para o nível ${character.level + 1}`}
                        </span>
                      </div>
                      <div
                        className="xp-bar"
                        role="progressbar"
                        aria-label="Progresso de experiência"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(xpProgress ?? 100)}
                      >
                        <div className="xp-bar-fill" style={{ width: `${xpProgress ?? 100}%` }} />
                      </div>
                    </div>
                    <dl className="attribute-grid">
                      {(Object.keys(attributeLabels) as Array<keyof Attributes>).map((key) => {
                        const modifier = attributeModifier(attributes[key]);
                        return (
                          <div key={key} className="attribute-tile">
                            <dt>{attributeLabels[key]}</dt>
                            <dd>
                              {attributes[key]}
                              <small>{modifier >= 0 ? `+${modifier}` : modifier}</small>
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </>
                ) : (
                  <p className="form-status">
                    Atributos ainda não inicializados para este personagem.
                  </p>
                )}

                <h2 className="sheet-heading">Sua história</h2>
                <p className="sheet-history">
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
