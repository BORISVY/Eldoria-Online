// Sala unificada de Eldoria: mapa estilizado ao centro com tokens em tempo
// real, chat global + local, jogadores presentes/online e painéis
// integrados (ficha, equipamentos, missões, economia, combate, campanhas,
// social e IA) sem sair da sala. Autoridade continua no backend:
// get_room_state/move_room_token (SQL 0013) e RPCs de cada sistema.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiPanel } from "@/components/game/ai-panel";
import { ChatPanel } from "@/components/game/chat-panel";
import { EquipmentPanel } from "@/components/game/equipment-panel";
import { LocalEconomyPanel } from "@/components/game/local-economy-panel";
import { RoomMap } from "@/components/game/room-map";
import { Footer, GameHeader } from "@/components/game/shell";
import { SocialPanel } from "@/components/game/social-panel";
import { sceneUrl } from "@/components/game/art";
import { Button } from "@/components/ui/button";
import type { MapArtResult } from "@/features/ai_engine/types";
import { campaignsQuery } from "@/features/campaigns/queries";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { combatLobbyQuery } from "@/features/combat/queries";
import { leaveLocalChat } from "@/features/presence/presence.functions";
import { questsQuery } from "@/features/quests/queries";
import { roomStateQuery } from "@/features/room/queries";
import { moveRoomToken } from "@/features/room/room.functions";
import type { TokenPosition } from "@/features/room/rules";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/room")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Sala de Eldoria",
      "Mapa, chat global e local, jogadores presentes e painéis da mesa numa sala só.",
      sceneUrl,
    ),
  component: Room,
});

const PANELS = [
  { id: "ficha", label: "Ficha" },
  { id: "equipamentos", label: "Equipamentos" },
  { id: "missoes", label: "Missões" },
  { id: "economia", label: "Economia" },
  { id: "combate", label: "Combate" },
  { id: "campanhas", label: "Campanhas" },
  { id: "social", label: "Social" },
  { id: "ia", label: "IA" },
] as const;

type PanelId = (typeof PANELS)[number]["id"];

function Room() {
  const { data } = useSuspenseQuery(charactersQuery);
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [chatTab, setChatTab] = useState<"global" | "local">("local");
  const [panel, setPanel] = useState<PanelId>("ficha");
  const [selfPosition, setSelfPosition] = useState<TokenPosition | null>(null);
  const [remotePreview, setRemotePreview] = useState<Record<string, TokenPosition>>({});
  const [mapArt, setMapArt] = useState<{ locationId: string; result: MapArtResult } | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [moveError, setMoveError] = useState("");

  const moveToken = useServerFn(moveRoomToken);
  const leave = useServerFn(leaveLocalChat);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const lastCommitRef = useRef(0);
  const pendingCommitRef = useRef<TokenPosition | null>(null);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const broadcastRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastBroadcastRef = useRef(0);

  const roomQuery = useQuery({
    ...roomStateQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const state = roomQuery.data?.ok ? roomQuery.data.state : null;
  const roomError =
    roomQuery.data && !roomQuery.data.ok
      ? roomQuery.data.reason
      : roomQuery.isError
        ? "Não foi possível entrar na sala."
        : "";
  const character = data.characters.find((entry) => entry.id === characterId) ?? null;
  const attributes = data.attributes.find((entry) => entry.character_id === characterId) ?? null;

  // Posição oficial do servidor sincroniza o token quando não estamos
  // arrastando (preview local tem prioridade visual).
  const serverPosition = state?.position;
  useEffect(() => {
    if (serverPosition && !pendingCommitRef.current) {
      setSelfPosition((current) =>
        current &&
        Math.abs(current.x - serverPosition.x) < 0.01 &&
        Math.abs(current.y - serverPosition.y) < 0.01
          ? current
          : { x: Number(serverPosition.x), y: Number(serverPosition.y) },
      );
    }
  }, [serverPosition]);

  useEffect(() => {
    setSelfPosition(null);
    setRemotePreview({});
    setMapArt(null);
  }, [characterId]);

  // Ao trocar de personagem ou sair da sala, marca offline (o heartbeat de
  // outra aba aberta corrige em poucos segundos).
  useEffect(() => {
    if (!characterId) return;
    return () => {
      void leaveRef.current({ data: { character_id: characterId } }).catch(() => undefined);
    };
  }, [characterId]);

  const locationId = state?.location.id;
  const refreshRoom = useCallback(async () => {
    if (!characterId) return;
    await queryClient.invalidateQueries({ queryKey: ["room-state", characterId] });
  }, [characterId, queryClient]);

  // Realtime: mudanças no banco invalidam a sala; broadcast efêmero mostra
  // o arraste dos outros tokens antes da persistência. Polling de 4s da
  // query continua como fallback honesto.
  useEffect(() => {
    if (!characterId || !locationId) return;
    const channel = supabase
      .channel(`room:${locationId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages" },
        () => void refreshRoom(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "character_presence" },
        () => void refreshRoom(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "character_room_positions" },
        () => void refreshRoom(),
      )
      .on("broadcast", { event: "token-move" }, ({ payload }) => {
        const move = payload as {
          character_id?: string;
          x?: number;
          y?: number;
        };
        if (
          move.character_id &&
          move.character_id !== characterId &&
          typeof move.x === "number" &&
          typeof move.y === "number"
        ) {
          setRemotePreview((current) => ({
            ...current,
            [move.character_id as string]: { x: move.x as number, y: move.y as number },
          }));
        }
      })
      .subscribe((status) => setRealtimeConnected(status === "SUBSCRIBED"));
    broadcastRef.current = channel;
    return () => {
      broadcastRef.current = null;
      setRealtimeConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [characterId, locationId, refreshRoom]);

  const commitPosition = useCallback(
    (position: TokenPosition) => {
      if (!characterId || state?.degraded) return;
      const now = Date.now();
      const send = async (target: TokenPosition) => {
        lastCommitRef.current = Date.now();
        pendingCommitRef.current = target;
        try {
          const result = await moveToken({
            data: { character_id: characterId, x: target.x, y: target.y },
          });
          if (!result.ok) setMoveError(result.reason);
          else setMoveError("");
        } catch {
          setMoveError("Não foi possível salvar a posição do personagem.");
        } finally {
          if (pendingCommitRef.current === target) pendingCommitRef.current = null;
        }
      };
      if (now - lastCommitRef.current >= 500) {
        void send(position);
      } else {
        pendingCommitRef.current = position;
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
        commitTimerRef.current = setTimeout(() => {
          const target = pendingCommitRef.current;
          if (target) void send(target);
        }, 550);
      }
    },
    [characterId, moveToken, state?.degraded],
  );

  const previewPosition = useCallback(
    (position: TokenPosition) => {
      setSelfPosition(position);
      const now = Date.now();
      if (broadcastRef.current && characterId && now - lastBroadcastRef.current >= 120) {
        lastBroadcastRef.current = now;
        void broadcastRef.current.send({
          type: "broadcast",
          event: "token-move",
          payload: { character_id: characterId, x: position.x, y: position.y },
        });
      }
    },
    [characterId],
  );

  const presentWithPreview = useMemo(
    () =>
      (state?.present ?? []).map((person) => {
        const preview = remotePreview[person.character_id];
        return preview && !person.is_self ? { ...person, ...preview } : person;
      }),
    [state?.present, remotePreview],
  );

  const quests = useQuery({
    ...questsQuery(characterId ?? ""),
    enabled: Boolean(characterId) && panel === "missoes",
  });
  const combat = useQuery({
    ...combatLobbyQuery(characterId ?? ""),
    enabled: Boolean(characterId) && panel === "combate",
  });
  const campaigns = useQuery({
    ...campaignsQuery(characterId ?? ""),
    enabled: Boolean(characterId) && panel === "campanhas",
  });

  if (data.characters.length === 0) {
    return (
      <>
        <GameHeader />
        <main className="content-wrap">
          <h1>Sala de Eldoria</h1>
          <p>Você ainda não tem personagem para entrar na sala.</p>
          <Button asChild>
            <Link to="/characters/new">Criar personagem</Link>
          </Button>
        </main>
        <Footer />
      </>
    );
  }

  const activeMapArt =
    mapArt && state && mapArt.locationId === state.location.id ? mapArt.result : null;
  const backgroundImage =
    activeMapArt && !activeMapArt.isFallback ? activeMapArt.imageDataUrl : null;
  const backgroundLabel = activeMapArt
    ? activeMapArt.isFallback
      ? "mapa determinístico do jogo (fallback de IA)"
      : `imagem gerada por ${activeMapArt.source === "nvidia" ? "NVIDIA NIM" : "Ollama"}`
    : "mapa determinístico do jogo";

  return (
    <>
      <GameHeader />
      <main className="room-page">
        <div className="room-toolbar">
          <div>
            <span className="section-label">Sala unificada</span>
            <h1>{state ? state.location.name : "Entrando na sala…"}</h1>
            {state?.location.description && <p>{state.location.description}</p>}
          </div>
          <label className="room-character-picker">
            Personagem
            <select
              value={characterId ?? ""}
              onChange={(event) => setCharacterId(event.target.value)}
            >
              {data.characters.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} · nível {entry.level}
                </option>
              ))}
            </select>
          </label>
        </div>

        {roomError && (
          <p className="form-status" role="alert">
            {roomError}
          </p>
        )}
        {state?.degraded && state.degraded_reason && (
          <p className="form-status" role="status">
            {state.degraded_reason}
          </p>
        )}
        {moveError && (
          <p className="form-status" role="alert">
            {moveError}
          </p>
        )}

        {state && characterId && (
          <>
            <div className="room-layout">
              <aside className="room-side" aria-label="Jogadores presentes e online">
                <h2>Presentes aqui ({state.present.length})</h2>
                <ul className="room-people">
                  {state.present.map((person) => (
                    <li key={person.character_id}>
                      <span>
                        <strong>{person.character_name}</strong>
                        {person.is_self ? " (você)" : ""} · nível {person.level}
                      </span>
                      <span className={`presence-value status-${person.status}`}>
                        {person.status === "in_combat"
                          ? "Em combate"
                          : person.status === "idle"
                            ? "Ausente"
                            : person.status === "offline"
                              ? "Offline"
                              : "Online"}
                      </span>
                    </li>
                  ))}
                </ul>
                <h2>Online em Eldoria ({state.online.length})</h2>
                <ul className="room-people">
                  {state.online.map((person) => (
                    <li key={person.character_id}>
                      <span>
                        <strong>{person.character_name}</strong>
                        {person.is_self ? " (você)" : ""} · nível {person.level}
                        {person.location_name ? ` · ${person.location_name}` : ""}
                      </span>
                      <span className={`presence-value status-${person.status}`}>
                        {person.status === "in_combat"
                          ? "Em combate"
                          : person.status === "idle"
                            ? "Ausente"
                            : person.status === "offline"
                              ? "Offline"
                              : "Online"}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="room-map-origin">
                  {realtimeConnected
                    ? "Tempo real conectado."
                    : "Atualização automática a cada poucos segundos."}{" "}
                  Para viajar entre locais, use <Link to="/world">Mundo</Link> ou{" "}
                  <Link to="/commands">Comandos</Link>.
                </p>
              </aside>

              <RoomMap
                location={state.location}
                present={presentWithPreview}
                selfPosition={selfPosition ?? state.position}
                backgroundImage={backgroundImage}
                backgroundLabel={backgroundLabel}
                onPreview={previewPosition}
                onCommit={commitPosition}
              />

              <aside className="room-chat" aria-label="Chats da sala">
                <div className="room-chat-tabs" role="tablist" aria-label="Canal de chat">
                  <Button
                    size="sm"
                    variant={chatTab === "local" ? "default" : "outline"}
                    role="tab"
                    aria-selected={chatTab === "local"}
                    onClick={() => setChatTab("local")}
                  >
                    Local
                  </Button>
                  <Button
                    size="sm"
                    variant={chatTab === "global" ? "default" : "outline"}
                    role="tab"
                    aria-selected={chatTab === "global"}
                    onClick={() => setChatTab("global")}
                  >
                    Global
                  </Button>
                </div>
                {chatTab === "local" ? (
                  <ChatPanel
                    channelId={state.local_channel.id}
                    channelName={state.local_channel.name}
                    locationName={state.location.name}
                    characterId={characterId}
                    messages={state.local_messages}
                    realtimeConnected={realtimeConnected}
                    onSent={refreshRoom}
                  />
                ) : state.global_channel ? (
                  <ChatPanel
                    channelId={state.global_channel.id}
                    channelName={state.global_channel.name}
                    locationName="todos os locais"
                    characterId={characterId}
                    messages={state.global_messages}
                    realtimeConnected={realtimeConnected}
                    onSent={refreshRoom}
                  />
                ) : (
                  <p className="form-status">
                    O chat global depende do SQL 0013. O chat local ao lado já funciona com quem
                    está neste local.
                  </p>
                )}
              </aside>
            </div>

            <nav className="room-panels" aria-label="Painéis da sala">
              {PANELS.map((item) => (
                <Button
                  key={item.id}
                  size="sm"
                  variant={panel === item.id ? "default" : "outline"}
                  aria-pressed={panel === item.id}
                  onClick={() => setPanel(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </nav>

            <section className="room-panel" aria-label={PANELS.find((p) => p.id === panel)?.label}>
              {panel === "ficha" && character && (
                <div>
                  <h2>
                    {character.name} · nível {character.level}
                  </h2>
                  <p>
                    {character.race} · {character.class_id}
                  </p>
                  {attributes ? (
                    <ul className="room-attributes">
                      <li>Força {attributes.strength}</li>
                      <li>Destreza {attributes.dexterity}</li>
                      <li>Constituição {attributes.constitution}</li>
                      <li>Inteligência {attributes.intelligence}</li>
                      <li>Sabedoria {attributes.wisdom}</li>
                      <li>Carisma {attributes.charisma}</li>
                      <li>XP {attributes.experience}</li>
                    </ul>
                  ) : (
                    <p className="form-status">Atributos ainda não inicializados.</p>
                  )}
                  <p>{character.history || "Um passado ainda envolto em mistério."}</p>
                  <Button asChild variant="outline">
                    <Link to="/character/$id" params={{ id: character.id }}>
                      Abrir ficha completa
                    </Link>
                  </Button>
                </div>
              )}
              {panel === "equipamentos" && <EquipmentPanel characterId={characterId} />}
              {panel === "missoes" && (
                <div>
                  <h2>Missões</h2>
                  {quests.data?.ok ? (
                    <ul className="social-list">
                      {quests.data.list.quests
                        .filter((quest) => quest.status !== "claimed")
                        .slice(0, 8)
                        .map((quest) => (
                          <li key={quest.id}>
                            <span>
                              <strong>{quest.title}</strong> · {quest.status} · progresso{" "}
                              {quest.progress}/{quest.objective_quantity} · recompensa{" "}
                              {quest.reward_coins} moedas e {quest.reward_xp} XP
                            </span>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="form-status">
                      {quests.data && !quests.data.ok ? quests.data.reason : "Carregando missões…"}
                    </p>
                  )}
                  <Button asChild variant="outline">
                    <Link to="/quests" search={{ character: characterId }}>
                      Gerenciar missões
                    </Link>
                  </Button>
                </div>
              )}
              {panel === "economia" && <LocalEconomyPanel characterId={characterId} />}
              {panel === "combate" && (
                <div>
                  <h2>Combate neste local</h2>
                  {combat.data?.ok ? (
                    <>
                      <p>
                        {combat.data.lobby.active_combat_id
                          ? "Você tem um combate ativo."
                          : `${combat.data.lobby.opponents.length} oponente(s) e ${combat.data.lobby.monsters.length} monstro(s) neste local.`}
                      </p>
                      <ul className="social-list">
                        {combat.data.lobby.monsters.map((monster) => (
                          <li key={monster.id}>
                            <span>
                              <strong>{monster.name}</strong> · nível {monster.level} ·{" "}
                              {monster.max_hp} HP · {monster.coins_reward} moedas /{" "}
                              {monster.xp_reward} XP
                            </span>
                          </li>
                        ))}
                        {combat.data.lobby.opponents.map((opponent) => (
                          <li key={opponent.id}>
                            <span>
                              <strong>{opponent.name}</strong> · nível {opponent.level} · jogador
                              presente
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="form-status">
                      {combat.data && !combat.data.ok ? combat.data.reason : "Carregando combate…"}
                    </p>
                  )}
                  <Button asChild>
                    <Link to="/combat" search={{ character: characterId }}>
                      {combat.data?.ok && combat.data.lobby.active_combat_id
                        ? "Retomar combate"
                        : "Abrir combate"}
                    </Link>
                  </Button>
                </div>
              )}
              {panel === "campanhas" && (
                <div>
                  <h2>Campanhas</h2>
                  {campaigns.data?.ok ? (
                    <ul className="social-list">
                      {campaigns.data.list.mine.slice(0, 8).map((campaign) => (
                        <li key={campaign.id}>
                          <span>
                            <strong>{campaign.title}</strong> · mestre {campaign.master_name} ·{" "}
                            {campaign.active_member_count}/{campaign.max_players} membros ·{" "}
                            {campaign.status}
                          </span>
                        </li>
                      ))}
                      {campaigns.data.list.mine.length === 0 && (
                        <li>Nenhuma campanha sua ainda.</li>
                      )}
                    </ul>
                  ) : (
                    <p className="form-status">
                      {campaigns.data && !campaigns.data.ok
                        ? campaigns.data.reason
                        : "Carregando campanhas…"}
                    </p>
                  )}
                  <Button asChild variant="outline">
                    <Link to="/campaigns" search={{ character: characterId }}>
                      Gerenciar campanhas
                    </Link>
                  </Button>
                </div>
              )}
              {panel === "social" && (
                <SocialPanel
                  characterId={characterId}
                  presentOthers={state.present
                    .filter((person) => !person.is_self)
                    .map((person) => ({
                      character_id: person.character_id,
                      character_name: person.character_name,
                      level: person.level,
                    }))}
                />
              )}
              {panel === "ia" && (
                <AiPanel
                  locationName={state.location.name}
                  locationKind={state.location.kind}
                  locationDescription={state.location.description}
                  characterLevel={state.character.level}
                  onMapArt={(result) => setMapArt({ locationId: state.location.id, result })}
                />
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
