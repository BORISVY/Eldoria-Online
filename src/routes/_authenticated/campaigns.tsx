import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { BookOpen, ScrollText, Send, Sparkles, UserPlus, Users } from "lucide-react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { classInfo } from "@/features/characters/schema";
import type { CampaignDetailResult } from "@/features/campaigns/campaigns.functions";
import {
  createCampaign,
  inviteCampaignMember,
  leaveCampaign,
  publishCampaignEvent,
  removeCampaignMember,
  requestJoinCampaign,
  respondCampaignInvite,
  reviewCampaignMember,
  searchCampaignInviteCandidates,
  setCampaignStatus,
} from "@/features/campaigns/campaigns.functions";
import type { CampaignInviteCandidate, CampaignSummary } from "@/features/campaigns/database";
import { campaignDetailQuery, campaignsQuery } from "@/features/campaigns/queries";
import { suggestCampaignNarration } from "@/features/ai_engine/ai.functions";
import { nextCampaignStatuses, type CampaignStatus } from "@/features/campaigns/rules";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/campaigns")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Campanhas de Eldoria",
      "Campanhas independentes com mestre humano, cenas e ações auditáveis.",
      sceneUrl,
    ),
  component: Campaigns,
});

const statusLabels: Record<string, string> = {
  open: "Aberta",
  active: "Ativa",
  paused: "Pausada",
  completed: "Concluída",
  invited: "Convidado",
  pending: "Aguardando aprovação",
  left: "Saiu",
  declined: "Recusado",
  removed: "Removido",
};

function className(classId: string): string {
  return classInfo.find((entry) => entry.id === classId)?.name ?? classId;
}

function Campaigns() {
  const { data } = useSuspenseQuery(charactersQuery);
  const queryClient = useQueryClient();
  const create = useServerFn(createCampaign);
  const join = useServerFn(requestJoinCampaign);
  const respondInvite = useServerFn(respondCampaignInvite);
  const reviewMember = useServerFn(reviewCampaignMember);
  const removeMember = useServerFn(removeCampaignMember);
  const leave = useServerFn(leaveCampaign);
  const changeStatus = useServerFn(setCampaignStatus);
  const publish = useServerFn(publishCampaignEvent);
  const searchCandidates = useServerFn(searchCampaignInviteCandidates);
  const inviteMember = useServerFn(inviteCampaignMember);
  const suggestNarration = useServerFn(suggestCampaignNarration);

  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [joinPolicy, setJoinPolicy] = useState<"approval" | "open">("approval");
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [allowPlayerActions, setAllowPlayerActions] = useState(true);
  const [tone, setTone] = useState("");

  const [eventType, setEventType] = useState<"narration" | "action">("action");
  const [eventTitle, setEventTitle] = useState("");
  const [eventContent, setEventContent] = useState("");
  const [inviteQuery, setInviteQuery] = useState("");
  const [aiDirection, setAiDirection] = useState("");
  const [aiNotice, setAiNotice] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [candidates, setCandidates] = useState<CampaignInviteCandidate[]>([]);

  const listQuery = useQuery({
    ...campaignsQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const list = listQuery.data?.ok ? listQuery.data.list : null;
  const listError =
    listQuery.data && !listQuery.data.ok
      ? listQuery.data.reason
      : listQuery.isError
        ? "Não foi possível carregar as campanhas."
        : "";

  const detailQuery = useQuery({
    ...campaignDetailQuery(selectedCampaignId ?? "", characterId ?? ""),
    enabled: Boolean(selectedCampaignId && characterId),
  });
  const detail = detailQuery.data?.ok ? detailQuery.data.detail : null;
  const detailError =
    detailQuery.data && !detailQuery.data.ok
      ? detailQuery.data.reason
      : detailQuery.isError
        ? "Não foi possível carregar a campanha."
        : "";
  const summary = detail?.campaign;
  const isMaster = summary?.my_role === "master" && summary.my_status === "active";
  const isActiveMember = summary?.my_status === "active";

  useEffect(() => {
    if (isMaster) setEventType("narration");
    else setEventType("action");
  }, [isMaster, selectedCampaignId]);

  async function refresh(campaignId = selectedCampaignId) {
    await Promise.all([
      characterId
        ? queryClient.invalidateQueries({ queryKey: ["campaigns", characterId] })
        : Promise.resolve(),
      campaignId && characterId
        ? queryClient.invalidateQueries({
            queryKey: ["campaign-detail", campaignId, characterId],
          })
        : Promise.resolve(),
    ]);
  }

  async function runDetail(
    action: () => Promise<CampaignDetailResult>,
    success: string,
  ): Promise<boolean> {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.reason);
        await refresh();
        return false;
      }
      const campaignId = result.detail.campaign.id;
      setSelectedCampaignId(campaignId);
      if (characterId) {
        queryClient.setQueryData(["campaign-detail", campaignId, characterId], result);
      }
      setNotice(success);
      await refresh(campaignId);
      return true;
    } catch {
      setError("Não foi possível concluir a ação.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function selectCharacter(nextCharacterId: string) {
    setCharacterId(nextCharacterId);
    setSelectedCampaignId(null);
    setCandidates([]);
    setAiNotice("");
    setError("");
    setNotice("");
  }

  async function submitCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!characterId) return;
    const ok = await runDetail(
      () =>
        create({
          data: {
            character_id: characterId,
            title,
            description,
            visibility,
            join_policy: visibility === "private" ? "approval" : joinPolicy,
            max_players: maxPlayers,
            rules: {
              version: 1,
              allow_player_actions: allowPlayerActions,
              ...(tone.trim() ? { tone: tone.trim() } : {}),
            },
          },
        }),
      "Campanha criada. Você é o mestre humano.",
    );
    if (ok) {
      setTitle("");
      setDescription("");
      setTone("");
    }
  }

  async function submitPublish(event: React.FormEvent) {
    event.preventDefault();
    if (!characterId || !selectedCampaignId) return;
    const ok = await runDetail(
      () =>
        publish({
          data: {
            campaign_id: selectedCampaignId,
            character_id: characterId,
            event_type: eventType,
            title: eventTitle.trim() || null,
            content: eventContent,
          },
        }),
      eventType === "narration" ? "Narração publicada." : "Ação publicada.",
    );
    if (ok) {
      setEventTitle("");
      setEventContent("");
      setAiNotice("");
    }
  }

  async function requestNarrationSuggestion() {
    if (!characterId || !selectedCampaignId || !isMaster) return;
    setAiBusy(true);
    setError("");
    setAiNotice("");
    try {
      const result = await suggestNarration({
        data: {
          campaign_id: selectedCampaignId,
          character_id: characterId,
          direction: aiDirection.trim() || undefined,
        },
      });
      if (!result.ok) {
        setError(result.reason);
        return;
      }
      // A sugestão só preenche o rascunho: publicar continua sendo uma
      // ação explícita do mestre humano pelo fluxo existente.
      setEventType("narration");
      setEventContent(result.suggestion.text);
      setAiNotice(`${result.suggestion.providerLabel}: ${result.suggestion.notice}`);
    } catch {
      setError("Não foi possível pedir uma sugestão de narração.");
    } finally {
      setAiBusy(false);
    }
  }

  async function submitInviteSearch(event: React.FormEvent) {
    event.preventDefault();
    if (!characterId || !selectedCampaignId) return;
    setBusy(true);
    setError("");
    try {
      const result = await searchCandidates({
        data: {
          campaign_id: selectedCampaignId,
          master_character_id: characterId,
          query: inviteQuery,
        },
      });
      if (!result.ok) {
        setError(result.reason);
        setCandidates([]);
      } else {
        setCandidates(result.candidates);
      }
    } catch {
      setError("Não foi possível buscar personagens.");
    } finally {
      setBusy(false);
    }
  }

  function campaignCard(campaign: CampaignSummary, publicOpen = false) {
    return (
      <li key={campaign.id} className="campaign-card">
        <div>
          <strong>{campaign.title}</strong>
          <small>
            Mestre: {campaign.master_name} · {statusLabels[campaign.status] ?? campaign.status} ·{" "}
            {campaign.active_member_count}/{campaign.max_players} participantes
            {campaign.pending_member_count > 0
              ? ` · ${campaign.pending_member_count} pedido(s)`
              : ""}
          </small>
          {campaign.description && <p>{campaign.description}</p>}
          {campaign.my_status && (
            <small>
              Seu papel: {campaign.my_role === "master" ? "mestre" : "jogador"} ·{" "}
              {statusLabels[campaign.my_status] ?? campaign.my_status}
            </small>
          )}
        </div>
        <div className="campaign-actions">
          <Button
            type="button"
            size="sm"
            variant={selectedCampaignId === campaign.id ? "default" : "outline"}
            onClick={() => setSelectedCampaignId(campaign.id)}
          >
            Abrir
          </Button>
          {publicOpen && characterId && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void runDetail(
                  () =>
                    join({
                      data: { campaign_id: campaign.id, character_id: characterId },
                    }),
                  campaign.join_policy === "open"
                    ? "Você entrou na campanha."
                    : "Pedido enviado ao mestre.",
                )
              }
            >
              {campaign.join_policy === "open" ? "Entrar" : "Pedir entrada"}
            </Button>
          )}
          {campaign.my_status === "invited" && characterId && (
            <>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void runDetail(
                    () =>
                      respondInvite({
                        data: {
                          campaign_id: campaign.id,
                          character_id: characterId,
                          accept: true,
                        },
                      }),
                    "Convite aceito.",
                  )
                }
              >
                Aceitar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void runDetail(
                    () =>
                      respondInvite({
                        data: {
                          campaign_id: campaign.id,
                          character_id: characterId,
                          accept: false,
                        },
                      }),
                    "Convite recusado.",
                  )
                }
              >
                Recusar
              </Button>
            </>
          )}
        </div>
      </li>
    );
  }

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Crônicas de Valtherion</div>
          <h1>Campanhas</h1>
          <p>
            Histórias independentes conduzidas por um mestre humano, sem alterar o mundo oficial.
          </p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Histórias com mestre humano</span>
              <h2>Campanhas independentes</h2>
              <p>
                Cenas e ações ficam registradas em uma linha do tempo auditável. Nada aqui muda
                personagens, economia, combate ou o mundo.
              </p>
            </div>
          </div>

          {data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para mestrar ou jogar uma campanha.</p>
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

              {(error || listError) && (
                <p className="form-status" role="alert">
                  {error || listError}
                </p>
              )}
              {notice && <p className="form-status">{notice}</p>}
              {listQuery.isLoading && <p className="form-status">Carregando campanhas…</p>}

              <div className="campaign-layout">
                <div className="campaign-side">
                  <section className="campaign-panel" aria-label="Criar campanha">
                    <div className="campaign-panel-header">
                      <BookOpen size={18} aria-hidden="true" />
                      <h3>Nova campanha</h3>
                    </div>
                    <form className="campaign-form" onSubmit={submitCreate}>
                      <label>
                        Título
                        <Input
                          value={title}
                          minLength={3}
                          maxLength={80}
                          required
                          onChange={(event) => setTitle(event.target.value)}
                          placeholder="A queda da torre cinzenta"
                        />
                      </label>
                      <label>
                        Descrição
                        <textarea
                          value={description}
                          maxLength={1000}
                          onChange={(event) => setDescription(event.target.value)}
                          placeholder="Premissa, tom e o que os jogadores podem esperar…"
                        />
                      </label>
                      <div className="campaign-form-row">
                        <label>
                          Visibilidade
                          <select
                            value={visibility}
                            onChange={(event) => {
                              const next = event.target.value as "private" | "public";
                              setVisibility(next);
                              if (next === "private") setJoinPolicy("approval");
                            }}
                          >
                            <option value="private">Privada (convite)</option>
                            <option value="public">Pública</option>
                          </select>
                        </label>
                        <label>
                          Entrada
                          <select
                            value={joinPolicy}
                            disabled={visibility === "private"}
                            onChange={(event) =>
                              setJoinPolicy(event.target.value as "approval" | "open")
                            }
                          >
                            <option value="approval">Aprovação do mestre</option>
                            <option value="open">Aberta</option>
                          </select>
                        </label>
                      </div>
                      <div className="campaign-form-row">
                        <label>
                          Participantes (máx.)
                          <Input
                            type="number"
                            min={2}
                            max={12}
                            value={maxPlayers}
                            onChange={(event) => setMaxPlayers(Number(event.target.value))}
                          />
                        </label>
                        <label>
                          Tom (opcional)
                          <Input
                            value={tone}
                            maxLength={80}
                            onChange={(event) => setTone(event.target.value)}
                            placeholder="Sombrio, heroico…"
                          />
                        </label>
                      </div>
                      <label className="campaign-check">
                        <input
                          type="checkbox"
                          checked={allowPlayerActions}
                          onChange={(event) => setAllowPlayerActions(event.target.checked)}
                        />
                        Permitir ações publicadas pelos jogadores
                      </label>
                      <Button type="submit" disabled={busy || !characterId}>
                        Criar como mestre
                      </Button>
                    </form>
                  </section>

                  <section className="campaign-panel" aria-label="Minhas campanhas">
                    <div className="campaign-panel-header">
                      <ScrollText size={18} aria-hidden="true" />
                      <h3>Minhas campanhas e convites</h3>
                    </div>
                    {!list || list.mine.length === 0 ? (
                      <p className="campaign-empty">
                        Nenhuma campanha ou convite para este personagem.
                      </p>
                    ) : (
                      <ul className="campaign-list">
                        {list.mine.map((campaign) => campaignCard(campaign))}
                      </ul>
                    )}
                  </section>

                  <section className="campaign-panel" aria-label="Campanhas públicas abertas">
                    <div className="campaign-panel-header">
                      <Users size={18} aria-hidden="true" />
                      <h3>Públicas abertas</h3>
                    </div>
                    {!list || list.public_open.length === 0 ? (
                      <p className="campaign-empty">Nenhuma campanha pública aberta agora.</p>
                    ) : (
                      <ul className="campaign-list">
                        {list.public_open.map((campaign) => campaignCard(campaign, true))}
                      </ul>
                    )}
                  </section>
                </div>

                <section
                  className="campaign-panel campaign-detail"
                  aria-label="Detalhe da campanha"
                >
                  {!selectedCampaignId ? (
                    <div className="campaign-empty-detail">
                      <ScrollText size={28} aria-hidden="true" />
                      <h3>Escolha uma campanha</h3>
                      <p>Abra uma campanha da lista ou crie uma nova como mestre.</p>
                    </div>
                  ) : detailQuery.isLoading ? (
                    <p className="form-status">Carregando campanha…</p>
                  ) : detailError ? (
                    <div>
                      <p className="form-status" role="alert">
                        {detailError}
                      </p>
                      <Button type="button" onClick={() => void detailQuery.refetch()}>
                        Tentar novamente
                      </Button>
                    </div>
                  ) : detail && summary && characterId ? (
                    <>
                      <div className="campaign-detail-header">
                        <div>
                          <span className="section-label">
                            {summary.visibility === "public" ? "Pública" : "Privada"} ·{" "}
                            {statusLabels[summary.status] ?? summary.status}
                          </span>
                          <h3>{summary.title}</h3>
                          <p>{summary.description || "Sem descrição."}</p>
                          <small>
                            Mestre: {summary.master_name} · {summary.active_member_count}/
                            {summary.max_players} participantes · regras v{summary.rules_version}
                          </small>
                        </div>
                        {summary.my_status === "invited" && (
                          <div className="campaign-actions">
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void runDetail(
                                  () =>
                                    respondInvite({
                                      data: {
                                        campaign_id: summary.id,
                                        character_id: characterId,
                                        accept: true,
                                      },
                                    }),
                                  "Convite aceito.",
                                )
                              }
                            >
                              Aceitar convite
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                void runDetail(
                                  () =>
                                    respondInvite({
                                      data: {
                                        campaign_id: summary.id,
                                        character_id: characterId,
                                        accept: false,
                                      },
                                    }),
                                  "Convite recusado.",
                                )
                              }
                            >
                              Recusar
                            </Button>
                          </div>
                        )}
                        {!summary.my_status && summary.visibility === "public" && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void runDetail(
                                () =>
                                  join({
                                    data: {
                                      campaign_id: summary.id,
                                      character_id: characterId,
                                    },
                                  }),
                                summary.join_policy === "open"
                                  ? "Você entrou na campanha."
                                  : "Pedido enviado ao mestre.",
                              )
                            }
                          >
                            {summary.join_policy === "open" ? "Entrar" : "Pedir entrada"}
                          </Button>
                        )}
                        {isActiveMember && !isMaster && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void runDetail(
                                () =>
                                  leave({
                                    data: {
                                      campaign_id: summary.id,
                                      character_id: characterId,
                                    },
                                  }),
                                "Você saiu da campanha.",
                              )
                            }
                          >
                            Sair
                          </Button>
                        )}
                      </div>

                      {isMaster && (
                        <div className="campaign-master-controls">
                          <h4>Controles do mestre</h4>
                          <div className="campaign-actions">
                            {nextCampaignStatuses(summary.status as CampaignStatus).map(
                              (status) => (
                                <Button
                                  key={status}
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  onClick={() =>
                                    void runDetail(
                                      () =>
                                        changeStatus({
                                          data: {
                                            campaign_id: summary.id,
                                            master_character_id: characterId,
                                            status,
                                          },
                                        }),
                                      `Status alterado para ${statusLabels[status]}.`,
                                    )
                                  }
                                >
                                  {status === "active"
                                    ? "Ativar"
                                    : status === "paused"
                                      ? "Pausar"
                                      : "Concluir"}
                                </Button>
                              ),
                            )}
                          </div>
                          <form className="campaign-invite-form" onSubmit={submitInviteSearch}>
                            <Input
                              value={inviteQuery}
                              minLength={2}
                              maxLength={40}
                              required
                              onChange={(event) => setInviteQuery(event.target.value)}
                              placeholder="Buscar personagem pelo nome"
                              aria-label="Buscar personagem para convidar"
                            />
                            <Button type="submit" size="sm" disabled={busy}>
                              <UserPlus size={16} aria-hidden="true" /> Buscar
                            </Button>
                          </form>
                          {candidates.length > 0 && (
                            <ul className="campaign-list">
                              {candidates.map((candidate) => (
                                <li key={candidate.character_id} className="campaign-card">
                                  <div>
                                    <strong>{candidate.character_name}</strong>
                                    <small>
                                      {className(candidate.class_id)} · nível {candidate.level}
                                    </small>
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() =>
                                      void runDetail(
                                        () =>
                                          inviteMember({
                                            data: {
                                              campaign_id: summary.id,
                                              master_character_id: characterId,
                                              character_id: candidate.character_id,
                                            },
                                          }),
                                        "Convite enviado.",
                                      ).then((ok) => {
                                        if (ok) setCandidates([]);
                                      })
                                    }
                                  >
                                    Convidar
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {isActiveMember ? (
                        <>
                          <div className="campaign-members">
                            <h4>Participantes</h4>
                            <ul className="campaign-list">
                              {detail.members.map((member) => (
                                <li key={member.character_id} className="campaign-card">
                                  <div>
                                    <strong>{member.character_name}</strong>
                                    <small>
                                      {member.role === "master" ? "Mestre" : "Jogador"} ·{" "}
                                      {className(member.class_id)} · nível {member.level} ·{" "}
                                      {statusLabels[member.status] ?? member.status}
                                    </small>
                                  </div>
                                  {isMaster && member.role === "player" && (
                                    <div className="campaign-actions">
                                      {member.status === "pending" && (
                                        <>
                                          <Button
                                            type="button"
                                            size="sm"
                                            disabled={busy}
                                            onClick={() =>
                                              void runDetail(
                                                () =>
                                                  reviewMember({
                                                    data: {
                                                      campaign_id: summary.id,
                                                      master_character_id: characterId,
                                                      character_id: member.character_id,
                                                      approve: true,
                                                    },
                                                  }),
                                                "Jogador aprovado.",
                                              )
                                            }
                                          >
                                            Aprovar
                                          </Button>
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={busy}
                                            onClick={() =>
                                              void runDetail(
                                                () =>
                                                  reviewMember({
                                                    data: {
                                                      campaign_id: summary.id,
                                                      master_character_id: characterId,
                                                      character_id: member.character_id,
                                                      approve: false,
                                                    },
                                                  }),
                                                "Pedido recusado.",
                                              )
                                            }
                                          >
                                            Recusar
                                          </Button>
                                        </>
                                      )}
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={busy}
                                        onClick={() =>
                                          void runDetail(
                                            () =>
                                              removeMember({
                                                data: {
                                                  campaign_id: summary.id,
                                                  master_character_id: characterId,
                                                  character_id: member.character_id,
                                                },
                                              }),
                                            "Participante removido.",
                                          )
                                        }
                                      >
                                        Remover
                                      </Button>
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="campaign-timeline">
                            <h4>Linha do tempo</h4>
                            {detail.events.length === 0 ? (
                              <p className="campaign-empty">Nenhuma cena registrada ainda.</p>
                            ) : (
                              <ol className="campaign-event-list">
                                {detail.events.map((event) => (
                                  <li
                                    key={event.id}
                                    className={`campaign-event campaign-event-${event.event_type}`}
                                  >
                                    <span className="section-label">
                                      {event.event_type === "narration"
                                        ? "Narração"
                                        : event.event_type === "action"
                                          ? "Ação"
                                          : "Registro"}{" "}
                                      · {event.actor_name}
                                    </span>
                                    {event.title && <strong>{event.title}</strong>}
                                    <p>{event.content}</p>
                                    <time dateTime={event.created_at}>
                                      {new Date(event.created_at).toLocaleString("pt-BR")}
                                    </time>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>

                          <form className="campaign-form" onSubmit={submitPublish}>
                            <h4>{isMaster ? "Publicar narração ou ação" : "Publicar ação"}</h4>
                            {isMaster && (
                              <label>
                                Tipo
                                <select
                                  value={eventType}
                                  onChange={(event) =>
                                    setEventType(event.target.value as "narration" | "action")
                                  }
                                >
                                  <option value="narration">Narração / cena</option>
                                  <option value="action">Ação do meu personagem</option>
                                </select>
                              </label>
                            )}
                            {isMaster && (
                              <div className="campaign-ai-suggestion">
                                <label>
                                  Direção para sugestão de narração (opcional)
                                  <Input
                                    value={aiDirection}
                                    maxLength={1000}
                                    onChange={(event) => setAiDirection(event.target.value)}
                                    placeholder="Ex.: um sino toca na névoa perto da ponte"
                                  />
                                </label>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={busy || aiBusy}
                                  onClick={requestNarrationSuggestion}
                                >
                                  <Sparkles size={16} aria-hidden="true" />
                                  {aiBusy ? "Pedindo sugestão…" : "Sugerir narração"}
                                </Button>
                                <small>
                                  A sugestão apenas preenche o texto abaixo para você revisar. Nada
                                  é publicado ou aplicado ao jogo automaticamente.
                                </small>
                                {aiNotice && (
                                  <p className="form-status" role="status">
                                    {aiNotice}
                                  </p>
                                )}
                              </div>
                            )}
                            <label>
                              Título (opcional)
                              <Input
                                value={eventTitle}
                                maxLength={120}
                                onChange={(event) => setEventTitle(event.target.value)}
                                placeholder="Cena 1 — A estrada molhada"
                              />
                            </label>
                            <label>
                              Texto
                              <textarea
                                value={eventContent}
                                maxLength={4000}
                                required
                                onChange={(event) => setEventContent(event.target.value)}
                                placeholder={
                                  eventType === "narration"
                                    ? "Descreva a cena para os jogadores…"
                                    : "O que seu personagem faz?"
                                }
                              />
                            </label>
                            <Button type="submit" disabled={busy || !eventContent.trim()}>
                              <Send size={16} aria-hidden="true" /> Publicar
                            </Button>
                          </form>
                        </>
                      ) : (
                        <p className="campaign-empty">
                          {summary.my_status === "pending"
                            ? "Seu pedido aguarda aprovação do mestre. A linha do tempo é visível só para participantes ativos."
                            : summary.my_status === "invited"
                              ? "Aceite o convite para ver membros e a linha do tempo."
                              : "Entre na campanha para ver membros e a linha do tempo."}
                        </p>
                      )}
                    </>
                  ) : null}
                </section>
              </div>
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
