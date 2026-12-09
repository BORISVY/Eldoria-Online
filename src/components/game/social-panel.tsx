// Painel social da sala: amizades, guilda e trocas reais via RPCs do
// SQL 0015. Antes dele, mostra a dependência sem fingir persistência.
// A proposta de troca pela UI oferece suas moedas/itens e pode pedir
// moedas; pedir itens específicos do outro lado já é suportado pelo
// backend e entra numa fase seguinte da interface.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { equipmentQuery } from "@/features/equipment/queries";
import { itemGlyph } from "@/features/equipment/rules";
import type { CharacterSearchResult } from "@/features/social/database";
import { socialStateQuery } from "@/features/social/queries";
import {
  cancelTradeOffer,
  createGuild,
  createTradeOffer,
  inviteToGuild,
  kickGuildMember,
  leaveGuild,
  removeFriendship,
  requestFriendship,
  respondFriendship,
  respondGuildInvite,
  respondTradeOffer,
  searchCharacters,
  setGuildMemberRole,
  transferGuildLeadership,
} from "@/features/social/social.functions";

type PresentOther = { character_id: string; character_name: string; level: number };

export function SocialPanel({
  characterId,
  presentOthers,
}: {
  characterId: string;
  presentOthers: PresentOther[];
}) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CharacterSearchResult[]>([]);
  const [guildName, setGuildName] = useState("");
  const [guildTag, setGuildTag] = useState("");
  const [guildDescription, setGuildDescription] = useState("");
  const [tradeTarget, setTradeTarget] = useState<PresentOther | null>(null);
  const [offerCoins, setOfferCoins] = useState(0);
  const [askCoins, setAskCoins] = useState(0);
  const [offerItems, setOfferItems] = useState<Record<string, number>>({});

  const searchFn = useServerFn(searchCharacters);
  const requestFriend = useServerFn(requestFriendship);
  const respondFriend = useServerFn(respondFriendship);
  const removeFriend = useServerFn(removeFriendship);
  const createGuildFn = useServerFn(createGuild);
  const inviteGuild = useServerFn(inviteToGuild);
  const respondInvite = useServerFn(respondGuildInvite);
  const leaveGuildFn = useServerFn(leaveGuild);
  const transferLeadership = useServerFn(transferGuildLeadership);
  const setRole = useServerFn(setGuildMemberRole);
  const kickMember = useServerFn(kickGuildMember);
  const createTrade = useServerFn(createTradeOffer);
  const respondTrade = useServerFn(respondTradeOffer);
  const cancelTrade = useServerFn(cancelTradeOffer);

  const query = useQuery(socialStateQuery(characterId));
  const equipment = useQuery(equipmentQuery(characterId));
  const state = query.data?.ok ? query.data.state : null;
  const error =
    query.data && !query.data.ok
      ? query.data.reason
      : query.isError
        ? "Não foi possível carregar o social."
        : "";
  const myItems = equipment.data?.ok ? equipment.data.state.items : [];
  const myCoins = equipment.data?.ok ? equipment.data.state.coins : 0;

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["social-state", characterId] }),
      queryClient.invalidateQueries({ queryKey: ["equipment", characterId] }),
    ]);
  }

  async function run(action: () => Promise<{ ok: boolean; reason?: string }>, success: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await action();
      setMessage(result.ok ? success : (result.reason ?? "Não foi possível concluir."));
      if (result.ok) await refresh();
    } catch {
      setMessage("Não foi possível concluir a ação.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await searchFn({ data: { character_id: characterId, query: search } });
      if (result.ok) setResults(result.results);
      else setMessage(result.reason);
    } catch {
      setMessage("Não foi possível buscar personagens.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTrade(event: React.FormEvent) {
    event.preventDefault();
    if (!tradeTarget) return;
    const items = Object.entries(offerItems)
      .filter(([, quantity]) => quantity > 0)
      .map(([item_id, quantity]) => ({ side: "from" as const, item_id, quantity }));
    await run(
      () =>
        createTrade({
          data: {
            character_id: characterId,
            target_character_id: tradeTarget.character_id,
            from_coins: offerCoins,
            to_coins: askCoins,
            items,
          },
        }),
      `Proposta de troca enviada para ${tradeTarget.character_name}.`,
    );
    setTradeTarget(null);
    setOfferCoins(0);
    setAskCoins(0);
    setOfferItems({});
  }

  if (!state) return <p className="form-status">{error || "Carregando social…"}</p>;

  const canInvite = state.guild && state.guild.my_role !== "member";

  return (
    <section aria-label="Amizades, guilda e trocas" className="social-panel">
      {state.degraded && state.degraded_reason && (
        <p className="form-status" role="status">
          {state.degraded_reason}
        </p>
      )}
      {message && (
        <p className="form-status" role="status">
          {message}
        </p>
      )}

      <h3>Encontrar aventureiros</h3>
      <form onSubmit={handleSearch} className="social-search">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Nome do personagem (mín. 2 letras)"
          aria-label="Buscar personagem pelo nome"
        />
        <Button type="submit" disabled={busy || search.trim().length < 2}>
          Buscar
        </Button>
      </form>
      {results.length > 0 && (
        <ul className="social-list">
          {results.map((person) => (
            <li key={person.character_id}>
              <span>
                <strong>{person.character_name}</strong> · nível {person.level}
                {person.guild_tag ? ` · [${person.guild_tag}]` : ""} ·{" "}
                {person.online ? "online" : "offline"}
                {person.location_name ? ` · ${person.location_name}` : ""}
              </span>
              <span className="social-actions">
                {person.friendship_status !== "accepted" &&
                  person.friendship_status !== "pending" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            requestFriend({
                              data: {
                                character_id: characterId,
                                target_character_id: person.character_id,
                              },
                            }),
                          `Pedido de amizade enviado para ${person.character_name}.`,
                        )
                      }
                    >
                      Amizade
                    </Button>
                  )}
                {canInvite && !person.guild_name && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          inviteGuild({
                            data: {
                              character_id: characterId,
                              target_character_id: person.character_id,
                            },
                          }),
                        `Convite de guilda enviado para ${person.character_name}.`,
                      )
                    }
                  >
                    Convidar p/ guilda
                  </Button>
                )}
                {person.same_location && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      setTradeTarget({
                        character_id: person.character_id,
                        character_name: person.character_name,
                        level: person.level,
                      })
                    }
                  >
                    Trocar
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {presentOthers.length > 0 && (
        <>
          <h3>Presentes neste local</h3>
          <ul className="social-list">
            {presentOthers.map((person) => (
              <li key={person.character_id}>
                <span>
                  <strong>{person.character_name}</strong> · nível {person.level}
                </span>
                <span className="social-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          requestFriend({
                            data: {
                              character_id: characterId,
                              target_character_id: person.character_id,
                            },
                          }),
                        `Pedido de amizade enviado para ${person.character_name}.`,
                      )
                    }
                  >
                    Amizade
                  </Button>
                  {canInvite && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            inviteGuild({
                              data: {
                                character_id: characterId,
                                target_character_id: person.character_id,
                              },
                            }),
                          `Convite de guilda enviado para ${person.character_name}.`,
                        )
                      }
                    >
                      Guilda
                    </Button>
                  )}
                  <Button size="sm" disabled={busy} onClick={() => setTradeTarget(person)}>
                    Trocar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {tradeTarget && (
        <form onSubmit={handleCreateTrade} className="social-trade-form">
          <h3>Trocar com {tradeTarget.character_name}</h3>
          <p>
            Vocês precisam estar no mesmo local na proposta e no aceite. Item equipado não entra na
            troca. Seu saldo: {myCoins} moedas.
          </p>
          <label>
            Moedas que você oferece
            <Input
              type="number"
              min={0}
              value={offerCoins}
              onChange={(event) => setOfferCoins(Math.max(0, Number(event.target.value) || 0))}
            />
          </label>
          <label>
            Moedas que você pede
            <Input
              type="number"
              min={0}
              value={askCoins}
              onChange={(event) => setAskCoins(Math.max(0, Number(event.target.value) || 0))}
            />
          </label>
          {myItems.length > 0 && (
            <fieldset>
              <legend>Itens que você oferece</legend>
              {myItems.map((item) => {
                const available = item.quantity - (item.equipped ? 1 : 0);
                return (
                  <label key={item.inventory_id} className="social-trade-item">
                    <span>
                      {itemGlyph(item.kind, item.equipment_slot)} {item.name} (disponível:{" "}
                      {available})
                    </span>
                    <Input
                      type="number"
                      min={0}
                      max={Math.max(0, available)}
                      value={offerItems[item.item_id] ?? 0}
                      disabled={available <= 0}
                      onChange={(event) =>
                        setOfferItems((current) => ({
                          ...current,
                          [item.item_id]: Math.max(
                            0,
                            Math.min(available, Number(event.target.value) || 0),
                          ),
                        }))
                      }
                    />
                  </label>
                );
              })}
            </fieldset>
          )}
          <div className="social-actions">
            <Button type="submit" disabled={busy}>
              Enviar proposta
            </Button>
            <Button type="button" variant="ghost" onClick={() => setTradeTarget(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}

      <h3>Amigos ({state.friends.length})</h3>
      {state.incoming_requests.map((request) => (
        <p key={request.friendship_id} className="social-row">
          <span>
            {request.character_name} (nível {request.level}) quer ser seu amigo.
          </span>
          <span className="social-actions">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    respondFriend({
                      data: {
                        character_id: characterId,
                        friendship_id: request.friendship_id,
                        accept: true,
                      },
                    }),
                  "Amizade aceita.",
                )
              }
            >
              Aceitar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    respondFriend({
                      data: {
                        character_id: characterId,
                        friendship_id: request.friendship_id,
                        accept: false,
                      },
                    }),
                  "Pedido recusado.",
                )
              }
            >
              Recusar
            </Button>
          </span>
        </p>
      ))}
      {state.outgoing_requests.map((request) => (
        <p key={request.friendship_id} className="social-row">
          Pedido enviado para {request.character_name} — aguardando resposta.
        </p>
      ))}
      {state.friends.length === 0 ? (
        <p className="form-status">
          Nenhum amigo ainda. Busque pelo nome ou use a lista de presentes.
        </p>
      ) : (
        <ul className="social-list">
          {state.friends.map((friend) => (
            <li key={friend.friendship_id}>
              <span>
                <strong>{friend.character_name}</strong> · nível {friend.level}
                {friend.guild_tag ? ` · [${friend.guild_tag}]` : ""} ·{" "}
                {friend.online ? "online" : "offline"}
                {friend.location_name ? ` · ${friend.location_name}` : ""}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      removeFriend({
                        data: { character_id: characterId, friendship_id: friend.friendship_id },
                      }),
                    "Amizade removida.",
                  )
                }
              >
                Remover
              </Button>
            </li>
          ))}
        </ul>
      )}

      <h3>Guilda</h3>
      {state.guild_invites.map((invite) => (
        <p key={invite.invite_id} className="social-row">
          <span>
            Convite para [{invite.guild_tag}] {invite.guild_name}, de {invite.inviter_name}.
          </span>
          <span className="social-actions">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    respondInvite({
                      data: {
                        character_id: characterId,
                        invite_id: invite.invite_id,
                        accept: true,
                      },
                    }),
                  `Você entrou para ${invite.guild_name}.`,
                )
              }
            >
              Aceitar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    respondInvite({
                      data: {
                        character_id: characterId,
                        invite_id: invite.invite_id,
                        accept: false,
                      },
                    }),
                  "Convite recusado.",
                )
              }
            >
              Recusar
            </Button>
          </span>
        </p>
      ))}
      {state.guild ? (
        <>
          <p>
            <strong>
              [{state.guild.tag}] {state.guild.name}
            </strong>{" "}
            · seu papel:{" "}
            {state.guild.my_role === "leader"
              ? "líder"
              : state.guild.my_role === "officer"
                ? "oficial"
                : "membro"}
          </p>
          {state.guild.description && <p>{state.guild.description}</p>}
          <ul className="social-list">
            {state.guild.members.map((member) => (
              <li key={member.character_id}>
                <span>
                  <strong>{member.character_name}</strong>
                  {member.is_self ? " (você)" : ""} · nível {member.level} ·{" "}
                  {member.role === "leader"
                    ? "líder"
                    : member.role === "officer"
                      ? "oficial"
                      : "membro"}{" "}
                  · {member.online ? "online" : "offline"}
                </span>
                {!member.is_self &&
                  state.guild?.my_role === "leader" &&
                  member.role !== "leader" && (
                    <span className="social-actions">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () =>
                              setRole({
                                data: {
                                  character_id: characterId,
                                  target_character_id: member.character_id,
                                  role: member.role === "officer" ? "member" : "officer",
                                },
                              }),
                            "Papel atualizado.",
                          )
                        }
                      >
                        {member.role === "officer" ? "Rebaixar" : "Promover"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () =>
                              transferLeadership({
                                data: {
                                  character_id: characterId,
                                  new_leader_character_id: member.character_id,
                                },
                              }),
                            "Liderança transferida.",
                          )
                        }
                      >
                        Tornar líder
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () =>
                              kickMember({
                                data: {
                                  character_id: characterId,
                                  target_character_id: member.character_id,
                                },
                              }),
                            "Membro removido.",
                          )
                        }
                      >
                        Remover
                      </Button>
                    </span>
                  )}
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(
                () => leaveGuildFn({ data: { character_id: characterId } }),
                "Você saiu da guilda.",
              )
            }
          >
            Sair da guilda
          </Button>
        </>
      ) : (
        <form
          className="social-guild-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                createGuildFn({
                  data: {
                    character_id: characterId,
                    name: guildName,
                    tag: guildTag,
                    description: guildDescription || undefined,
                  },
                }),
              "Guilda criada. Você é o líder.",
            );
          }}
        >
          <label>
            Nome da guilda
            <Input
              value={guildName}
              onChange={(event) => setGuildName(event.target.value)}
              minLength={3}
              maxLength={40}
              required
            />
          </label>
          <label>
            Tag (2–5 letras/números)
            <Input
              value={guildTag}
              onChange={(event) => setGuildTag(event.target.value.toUpperCase())}
              minLength={2}
              maxLength={5}
              required
            />
          </label>
          <label>
            Descrição (opcional)
            <Input
              value={guildDescription}
              onChange={(event) => setGuildDescription(event.target.value)}
              maxLength={500}
            />
          </label>
          <Button type="submit" disabled={busy}>
            Criar guilda
          </Button>
        </form>
      )}

      <h3>Trocas</h3>
      {state.trades.length === 0 ? (
        <p className="form-status">
          Nenhuma troca recente. Use “Trocar” ao lado de quem está no mesmo local.
        </p>
      ) : (
        <ul className="social-list">
          {state.trades.map((trade) => (
            <li key={trade.id}>
              <span>
                <strong>
                  {trade.from_name} → {trade.to_name}
                </strong>{" "}
                ·{" "}
                {trade.status === "pending"
                  ? "pendente"
                  : trade.status === "completed"
                    ? "concluída"
                    : trade.status === "declined"
                      ? "recusada"
                      : trade.status === "cancelled"
                        ? "cancelada"
                        : "expirada"}
                <br />
                Oferece: {trade.from_coins} moedas
                {trade.items
                  .filter((item) => item.side === "from")
                  .map((item) => `, ${item.quantity}× ${item.item_name}`)
                  .join("")}
                {" · "}Pede: {trade.to_coins} moedas
                {trade.items
                  .filter((item) => item.side === "to")
                  .map((item) => `, ${item.quantity}× ${item.item_name}`)
                  .join("")}
              </span>
              {trade.status === "pending" && trade.direction === "incoming" && (
                <span className="social-actions">
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          respondTrade({
                            data: { character_id: characterId, offer_id: trade.id, accept: true },
                          }),
                        "Troca concluída.",
                      )
                    }
                  >
                    Aceitar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          respondTrade({
                            data: { character_id: characterId, offer_id: trade.id, accept: false },
                          }),
                        "Troca recusada.",
                      )
                    }
                  >
                    Recusar
                  </Button>
                </span>
              )}
              {trade.status === "pending" && trade.direction === "outgoing" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        cancelTrade({ data: { character_id: characterId, offer_id: trade.id } }),
                      "Proposta cancelada.",
                    )
                  }
                >
                  Cancelar proposta
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
