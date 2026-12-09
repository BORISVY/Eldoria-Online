import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ScrollText } from "lucide-react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import type { QuestView } from "@/features/quests/database";
import { questsQuery } from "@/features/quests/queries";
import { abandonQuest, acceptQuest, claimQuest } from "@/features/quests/quests.functions";
import {
  questObjectiveLabel,
  questRewardLabel,
  type QuestObjectiveType,
  type QuestStatus,
} from "@/features/quests/rules";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/quests")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Missões de Eldoria",
      "Missões determinísticas ligadas a locais, monstros e entregas reais.",
      sceneUrl,
    ),
  component: Quests,
});

const statusLabels: Record<QuestStatus, string> = {
  available: "Disponível",
  active: "Ativa",
  completed: "Concluída — resgate a recompensa",
  claimed: "Resgatada",
  abandoned: "Abandonada",
};

function QuestCard({
  quest,
  busy,
  onAccept,
  onAbandon,
  onClaim,
}: {
  quest: QuestView;
  busy: boolean;
  onAccept: (quest: QuestView) => void;
  onAbandon: (quest: QuestView) => void;
  onClaim: (quest: QuestView) => void;
}) {
  const status = quest.status as QuestStatus;
  return (
    <li className="campaign-card quest-card">
      <div>
        <strong>{quest.title}</strong>
        <small>
          {statusLabels[status] ?? quest.status} · nível {quest.required_level}+ · oferecida em{" "}
          {quest.start_location_name ?? quest.start_location_id}
          {quest.giver_name ? ` por ${quest.giver_name}` : ""}
        </small>
        <p>{quest.description}</p>
        <small>
          Objetivo:{" "}
          {questObjectiveLabel({
            objectiveType: quest.objective_type as QuestObjectiveType,
            objectiveQuantity: quest.objective_quantity,
            targetMonsterName: quest.target_monster_name,
            targetLocationName: quest.target_location_name,
            targetItemName: quest.target_item_name,
          })}{" "}
          — progresso {quest.progress}/{quest.objective_quantity}
        </small>
        <small>
          Recompensa:{" "}
          {questRewardLabel({
            rewardCoins: quest.reward_coins,
            rewardXp: quest.reward_xp,
            rewardItemName: quest.reward_item_name,
            rewardItemQuantity: quest.reward_item_quantity,
          })}
        </small>
        {quest.accept_block_reason ? <small>{quest.accept_block_reason}</small> : null}
      </div>
      <div className="campaign-actions">
        {(status === "available" || status === "abandoned") && (
          <Button
            type="button"
            size="sm"
            disabled={busy || !quest.can_accept}
            onClick={() => onAccept(quest)}
          >
            Aceitar
          </Button>
        )}
        {status === "active" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onAbandon(quest)}
          >
            Abandonar
          </Button>
        )}
        {status === "completed" && (
          <Button type="button" size="sm" disabled={busy} onClick={() => onClaim(quest)}>
            Resgatar
          </Button>
        )}
      </div>
    </li>
  );
}

function Quests() {
  const { data } = useSuspenseQuery(charactersQuery);
  const queryClient = useQueryClient();
  const accept = useServerFn(acceptQuest);
  const abandon = useServerFn(abandonQuest);
  const claim = useServerFn(claimQuest);
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const listQuery = useQuery({
    ...questsQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const list = listQuery.data?.ok ? listQuery.data.list : null;
  const listError =
    listQuery.data && !listQuery.data.ok
      ? listQuery.data.reason
      : listQuery.isError
        ? "Não foi possível carregar as missões."
        : "";

  async function run(action: () => Promise<{ ok: boolean; reason?: string }>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.reason ?? "Não foi possível concluir a ação.");
        return;
      }
      setNotice(success);
      await queryClient.invalidateQueries({ queryKey: ["quests", characterId] });
    } catch {
      setError("Não foi possível concluir a ação.");
    } finally {
      setBusy(false);
    }
  }

  const sections: Array<{ title: string; quests: QuestView[]; empty: string }> = list
    ? [
        {
          title: "Disponíveis",
          quests: list.quests.filter((q) => q.status === "available" || q.status === "abandoned"),
          empty: "Nenhuma missão disponível para este personagem.",
        },
        {
          title: "Ativas",
          quests: list.quests.filter((q) => q.status === "active"),
          empty:
            "Nenhuma missão ativa. Aceite uma missão disponível no local onde ela é oferecida.",
        },
        {
          title: "Concluídas",
          quests: list.quests.filter((q) => q.status === "completed" || q.status === "claimed"),
          empty: "Nenhuma missão concluída ainda.",
        },
      ]
    : [];

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Crônicas de Valtherion</div>
          <h1>Missões</h1>
          <p>Caçadas, viagens e entregas com progresso e recompensa validados pelo mundo.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Objetivos e recompensas</span>
              <h2>Quadro de missões</h2>
              <p>
                {list
                  ? `${list.character.name} está em ${list.location.name ?? list.location.id}.`
                  : "Aceite missões no local onde são oferecidas e cumpra o objetivo no mundo."}
              </p>
            </div>
          </div>

          {data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para aceitar missões.</p>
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

              {error || listError ? (
                <p className="form-status" role="alert">
                  {error || listError}
                </p>
              ) : null}
              {notice ? <p className="form-status">{notice}</p> : null}
              {listQuery.isLoading ? <p className="form-status">Carregando missões…</p> : null}

              {list ? (
                <div className="quest-sections">
                  {sections.map((section) => (
                    <section key={section.title} className="campaign-panel">
                      <div className="campaign-panel-header">
                        <ScrollText />
                        <h3>{section.title}</h3>
                      </div>
                      {section.quests.length === 0 ? (
                        <p className="campaign-empty">{section.empty}</p>
                      ) : (
                        <ul className="campaign-list">
                          {section.quests.map((quest) => (
                            <QuestCard
                              key={quest.id}
                              quest={quest}
                              busy={busy}
                              onAccept={(q) =>
                                void run(
                                  () =>
                                    accept({
                                      data: { character_id: characterId ?? "", quest_id: q.id },
                                    }),
                                  `Missão aceita: ${q.title}.`,
                                )
                              }
                              onAbandon={(q) =>
                                void run(
                                  () =>
                                    abandon({
                                      data: { character_id: characterId ?? "", quest_id: q.id },
                                    }),
                                  `Missão abandonada: ${q.title}.`,
                                )
                              }
                              onClaim={(q) =>
                                void run(
                                  () =>
                                    claim({
                                      data: { character_id: characterId ?? "", quest_id: q.id },
                                    }),
                                  `Recompensa resgatada: ${q.title}.`,
                                )
                              }
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
