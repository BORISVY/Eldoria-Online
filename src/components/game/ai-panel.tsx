// Painel de IA do jogador: status honesto dos provedores do servidor,
// tutorial para gerar chave NVIDIA e gerações de apoio (mapa/história/
// inimigo) sempre rotuladas pela origem. Nenhum campo coleta chave aqui:
// vínculo de chave pessoal exige vault criptografado por jogador, que
// ainda não existe (docs/AI_PLAYER_KEYS.md).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  generateEnemyConcept,
  generateMapArt,
  generateStoryHook,
  getAiSettingsStatus,
} from "@/features/ai_engine/generation.functions";
import type { GenerationConcept, MapArtResult } from "@/features/ai_engine/types";

type AiPanelProps = {
  locationName: string;
  locationKind: string | null;
  locationDescription: string | null;
  characterLevel: number;
  onMapArt: (result: MapArtResult) => void;
};

function statusLine(label: string, configured: boolean) {
  return (
    <li>
      {label}: <strong>{configured ? "configurado no servidor" : "não configurado"}</strong>
    </li>
  );
}

export function AiPanel({
  locationName,
  locationKind,
  locationDescription,
  characterLevel,
  onMapArt,
}: AiPanelProps) {
  const statusFn = useServerFn(getAiSettingsStatus);
  const mapArtFn = useServerFn(generateMapArt);
  const storyFn = useServerFn(generateStoryHook);
  const enemyFn = useServerFn(generateEnemyConcept);
  const [direction, setDirection] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [concept, setConcept] = useState<GenerationConcept | null>(null);

  const statusQuery = useQuery({
    queryKey: ["ai-settings-status"],
    queryFn: () => statusFn(),
  });
  const status = statusQuery.data?.ok ? statusQuery.data.status : null;

  async function handleMapArt() {
    setBusy("map");
    setMessage("");
    try {
      const result = await mapArtFn({
        data: {
          locationName,
          locationKind: locationKind ?? "local",
          description: locationDescription ?? undefined,
          direction: direction || undefined,
        },
      });
      if (result.ok) {
        onMapArt(result.result);
        setMessage(result.result.notice);
      } else {
        setMessage(result.reason);
      }
    } catch {
      setMessage("Não foi possível gerar o mapa agora.");
    } finally {
      setBusy(null);
    }
  }

  async function handleConcept(kind: "story" | "enemy") {
    setBusy(kind);
    setMessage("");
    try {
      const result =
        kind === "story"
          ? await storyFn({ data: { locationName, direction: direction || undefined } })
          : await enemyFn({ data: { locationName, level: characterLevel } });
      if (result.ok) setConcept(result.result);
      else setMessage(result.reason);
    } catch {
      setMessage("Não foi possível gerar agora.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Inteligência artificial de Eldoria" className="ai-panel">
      <h3>IA da mesa</h3>
      <p>
        A IA só sugere imagens, histórias e inimigos. Ela nunca altera dano, XP, inventário, moedas
        ou o mundo oficial — quem valida é o servidor do jogo.
      </p>
      {status ? (
        <ul className="social-list">
          <li>
            Eldoria AI Engine: <strong>{status.aiEnabled ? "ativada" : "desativada"}</strong>
          </li>
          {statusLine("NVIDIA NIM (texto)", status.nvidiaTextConfigured)}
          {statusLine("NVIDIA NIM (imagem de mapa)", status.nvidiaImageConfigured)}
          {statusLine("Ollama (texto)", status.ollamaTextConfigured)}
          {statusLine("Ollama (imagem)", status.ollamaImageConfigured)}
          <li>
            Sem provedor configurado, tudo funciona com o <strong>fallback determinístico</strong>{" "}
            do próprio jogo, rotulado na tela.
          </li>
        </ul>
      ) : (
        <p className="form-status">Consultando configuração de IA…</p>
      )}

      <label>
        Direção criativa (opcional)
        <Input
          value={direction}
          onChange={(event) => setDirection(event.target.value)}
          placeholder="Ex.: névoa ao amanhecer, festa na praça…"
          maxLength={300}
        />
      </label>
      <div className="social-actions">
        <Button disabled={busy !== null} onClick={() => void handleMapArt()}>
          {busy === "map" ? "Gerando mapa…" : "Gerar mapa com IA"}
        </Button>
        <Button
          variant="outline"
          disabled={busy !== null}
          onClick={() => void handleConcept("story")}
        >
          Sugerir história
        </Button>
        <Button
          variant="outline"
          disabled={busy !== null}
          onClick={() => void handleConcept("enemy")}
        >
          Sugerir inimigo
        </Button>
      </div>
      {message && (
        <p className="form-status" role="status">
          {message}
        </p>
      )}
      {concept && (
        <article className="ai-concept">
          <p>{concept.text}</p>
          <footer>
            Origem: {concept.providerLabel}
            {concept.isFallback ? " (fallback determinístico)" : ""}. {concept.notice}
          </footer>
        </article>
      )}

      <h3>Sua chave NVIDIA</h3>
      {status && !status.playerKeyLinking.available && (
        <p className="form-status" role="status">
          Vínculo de chave pessoal ainda desativado: {status.playerKeyLinking.reason} Por segurança,
          não cole sua chave em nenhum campo do jogo nem no chat.
        </p>
      )}
      <ol className="ai-tutorial">
        <li>
          Acesse{" "}
          <a href="https://build.nvidia.com" target="_blank" rel="noreferrer">
            build.nvidia.com
          </a>{" "}
          e entre com sua conta NVIDIA (crie uma grátis se ainda não tiver).
        </li>
        <li>
          Abra seu perfil e entre em <strong>Settings → API keys</strong>.
        </li>
        <li>
          Clique em gerar uma nova chave, dê um nome (ex.: “Eldoria”) e copie a chave na hora — ela
          começa com <code>nvapi-</code> e pode não ser mostrada de novo.
        </li>
        <li>
          Guarde a chave num gerenciador de senhas. Ela é como uma senha: quem tiver a chave usa sua
          cota.
        </li>
        <li>
          As cotas gratuitas da NVIDIA variam por modelo e conta e podem mudar; confira os limites
          vigentes na sua conta. O Eldoria nunca ativa plano pago nem compra créditos por você.
        </li>
        <li>
          Se vazar, revogue a chave na mesma tela e gere outra. Quando o vínculo seguro por jogador
          estiver disponível, esta tela avisará — até lá, o administrador configura a chave do
          servidor nos Secrets do host.
        </li>
      </ol>
      <p>
        Guia completo no repositório: <code>docs/AI_PLAYER_KEYS.md</code>. Alternativa local: Ollama
        rodando na sua máquina ou num servidor seu, configurado pelo administrador.
      </p>
    </section>
  );
}
