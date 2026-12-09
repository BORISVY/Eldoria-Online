import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { ChatPanel } from "@/components/game/chat-panel";
import { PresenceStatus } from "@/components/game/presence-status";
import { leaveLocalChat } from "@/features/presence/presence.functions";
import { localChatQuery } from "@/features/presence/queries";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "Chat de Eldoria",
      "Converse com aventureiros presentes no mesmo local de Eldoria.",
      sceneUrl,
    ),
  component: Chat,
});

function Chat() {
  const { data } = useSuspenseQuery(charactersQuery);
  const queryClient = useQueryClient();
  const leave = useServerFn(leaveLocalChat);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const chatQuery = useQuery({
    ...localChatQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const state = chatQuery.data?.ok ? chatQuery.data.state : null;
  const chatError =
    chatQuery.data && !chatQuery.data.ok
      ? chatQuery.data.reason
      : chatQuery.isError
        ? "Não foi possível carregar o canal local."
        : "";

  // Ao trocar de personagem ou sair da página, marca offline. Se outra aba
  // continuar aberta, o próximo heartbeat dela volta a marcar presença.
  useEffect(() => {
    if (!characterId) return;
    return () => {
      void leaveRef.current({ data: { character_id: characterId } }).catch(() => undefined);
    };
  }, [characterId]);

  // Realtime é um acelerador: a fonte de verdade continua sendo a RPC, e o
  // polling de localChatQuery cobre publicação/RLS ainda não habilitados.
  const channelId = state?.channel.id;
  const locationId = state?.location.id;
  useEffect(() => {
    setRealtimeConnected(false);
    if (!characterId || !channelId || !locationId) return;

    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ["local-chat", characterId] });
    };
    const realtime = supabase.channel(`eldoria-local-chat:${channelId}`);
    realtime
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `channel_id=eq.${channelId}`,
        },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "character_presence",
          filter: `location_id=eq.${locationId}`,
        },
        refresh,
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      setRealtimeConnected(false);
      void supabase.removeChannel(realtime);
    };
  }, [characterId, channelId, locationId, queryClient]);

  const selfPresence = state?.present.find((entry) => entry.is_self);

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Crônicas de Valtherion</div>
          <h1>Chat local</h1>
          <p>Converse com quem está presente no mesmo local do seu personagem.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">Quem está aqui</span>
              <h2>Canal da localização</h2>
              <p>O canal segue a posição real do personagem no mundo.</p>
            </div>
          </div>

          {data.characters.length === 0 ? (
            <div className="empty-state">
              <h2>Nenhum personagem</h2>
              <p>Crie um personagem para começar a conversar.</p>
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
                    onClick={() => setCharacterId(character.id)}
                  >
                    {character.name} (nível {character.level})
                  </Button>
                ))}
              </div>

              {chatQuery.isLoading && <p className="form-status">Entrando no canal local…</p>}

              {chatError && (
                <div className="empty-state">
                  <h2>Não foi possível entrar no canal</h2>
                  <p role="alert">{chatError}</p>
                  <Button type="button" onClick={() => void chatQuery.refetch()}>
                    Tentar novamente
                  </Button>
                </div>
              )}

              {state && characterId && !chatError && (
                <div className="chat-layout">
                  <PresenceStatus
                    characterName={state.character.name}
                    locationName={state.location.name}
                    status={selfPresence?.status ?? "online"}
                    present={state.present}
                  />
                  <ChatPanel
                    channelId={state.channel.id}
                    channelName={state.channel.name}
                    locationName={state.location.name}
                    characterId={characterId}
                    messages={state.messages}
                    realtimeConnected={realtimeConnected}
                    onSent={async () => {
                      await queryClient.invalidateQueries({
                        queryKey: ["local-chat", characterId],
                      });
                    }}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
