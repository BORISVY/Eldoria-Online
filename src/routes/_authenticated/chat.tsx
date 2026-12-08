import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameHeader, Scene, Footer } from "@/components/game/shell";
import { Button } from "@/components/ui/button";
import { charactersQuery } from "@/features/characters/queries";
import { ChatPanel } from "@/components/game/chat-panel";
import { PresenceStatus } from "@/components/game/presence-status";
import { pageHead } from "@/lib/metadata";
import { sceneUrl } from "@/components/game/art";

export const Route = createFileRoute("/_authenticated/chat")({
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead("Chat de Eldoria", "Converse com outros aventureiros em canais privados.", sceneUrl),
  component: Chat,
});

function Chat() {
  const { data } = useSuspenseQuery(charactersQuery);
  const [characterId, setCharacterId] = useState<string | null>(data.characters[0]?.id ?? null);

  const character = data.characters.find((c) => c.id === characterId);

  const channelId = characterId ? `char-${characterId}` : "";
  const messages = [
    {
      id: "1",
      channel_id: channelId,
      character_id: characterId ?? "",
      content: "Bem-vindo ao canal de chat de Eldoria.",
      created_at: new Date().toISOString(),
    },
  ];

  return (
    <>
      <GameHeader />
      <main>
        <Scene compact>
          <div className="eyebrow">Crônicas de Valtherion</div>
          <h1>Chat de texto</h1>
          <p>Converse com outros aventureiros em tempo real.</p>
        </Scene>

        <section className="content-wrap">
          <div className="section-heading">
            <div>
              <span className="section-label">World Engine · Fase 08</span>
              <h2>Canais de chat</h2>
              <p>Comunicação privada entre personagens da sua conta.</p>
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

              {characterId && character ? (
                <div className="chat-layout">
                  <div className="chat-main">
                    <PresenceStatus
                      characterName={character.name}
                      locationName="Praça do Juramento"
                      status="online"
                      inCombat={false}
                    />
                    <ChatPanel
                      channelId={channelId}
                      characterId={characterId}
                      characterName={character.name}
                      messages={messages}
                    />
                  </div>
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
