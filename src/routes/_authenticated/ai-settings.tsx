// Configurações de IA de Eldoria: status dos provedores do servidor,
// tutorial para gerar chave NVIDIA e gerações de apoio rotuladas.
// Nenhum campo coleta chave do jogador (docs/AI_PLAYER_KEYS.md).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AiPanel } from "@/components/game/ai-panel";
import { Footer, GameHeader } from "@/components/game/shell";
import { sceneUrl } from "@/components/game/art";
import { Button } from "@/components/ui/button";
import type { MapArtResult } from "@/features/ai_engine/types";
import { charactersQuery } from "@/features/characters/queries";
import { pickInitialCharacterId, validateCharacterSearch } from "@/features/characters/search";
import { roomStateQuery } from "@/features/room/queries";
import { pageHead } from "@/lib/metadata";

export const Route = createFileRoute("/_authenticated/ai-settings")({
  validateSearch: validateCharacterSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  head: () =>
    pageHead(
      "IA de Eldoria",
      "Provedores NVIDIA NIM e Ollama, tutorial de chave e gerações com fallback determinístico.",
      sceneUrl,
    ),
  component: AiSettings,
});

function AiSettings() {
  const { data } = useSuspenseQuery(charactersQuery);
  const search = Route.useSearch();
  const [characterId, setCharacterId] = useState<string | null>(() =>
    pickInitialCharacterId(data.characters, search.character),
  );
  const [mapArt, setMapArt] = useState<MapArtResult | null>(null);
  const roomQuery = useQuery({
    ...roomStateQuery(characterId ?? ""),
    enabled: Boolean(characterId),
  });
  const state = roomQuery.data?.ok ? roomQuery.data.state : null;

  return (
    <>
      <GameHeader />
      <main className="content-wrap">
        <span className="section-label">Eldoria AI Engine</span>
        <h1>Configurações de IA</h1>
        <p>
          A IA de Eldoria é independente (NVIDIA NIM ou Ollama pelo servidor, com fallback
          determinístico). Ela sugere imagens, histórias e inimigos, mas nunca altera mecânicas nem
          o mundo oficial.
        </p>
        {data.characters.length === 0 ? (
          <>
            <p>Crie um personagem para gerar conteúdo a partir do local dele.</p>
            <Button asChild>
              <Link to="/characters/new">Criar personagem</Link>
            </Button>
          </>
        ) : (
          <>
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
            {state ? (
              <AiPanel
                locationName={state.location.name}
                locationKind={state.location.kind}
                locationDescription={state.location.description}
                characterLevel={state.character.level}
                onMapArt={setMapArt}
              />
            ) : (
              <p className="form-status">Carregando local do personagem…</p>
            )}
            {mapArt && !mapArt.isFallback && (
              <figure>
                <img
                  src={mapArt.imageDataUrl}
                  alt={`Mapa gerado por IA para ${state?.location.name ?? "o local"}`}
                  className="ai-map-preview"
                />
                <figcaption>
                  Prévia gerada por {mapArt.source === "nvidia" ? "NVIDIA NIM" : "Ollama"}. Na{" "}
                  <Link to="/room">sala</Link>, a geração vira o fundo do mapa.
                </figcaption>
              </figure>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
