import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send, Mail, User } from "lucide-react";
import { sendChatMessage } from "@/features/presence/presence.functions";
import { sendChatMessageSchema } from "@/features/presence/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ChatPanelProps = {
  channelId: string;
  characterId: string;
  characterName: string;
  messages: Array<{
    id: string;
    channel_id: string;
    character_id: string;
    content: string;
    created_at: string;
  }>;
};

export function ChatPanel({ channelId, characterId, characterName, messages }: ChatPanelProps) {
  const send = useServerFn(sendChatMessage);
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const parsed = sendChatMessageSchema.safeParse({
      channel_id: channelId,
      character_id: characterId,
      content,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    setBusy(true);
    try {
      const result = await send({ data: parsed.data });
      if (result.ok) {
        setContent("");
      } else {
        setError(result.reason);
      }
    } catch {
      setError("Não foi possível enviar a mensagem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chat-panel" aria-label="Chat do canal">
      <div className="chat-header">
        <Mail size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Canal de chat</span>
          <h2 className="chat-title">{channelId}</h2>
        </div>
      </div>

      {error && (
        <p className="form-status" role="alert">
          {error}
        </p>
      )}

      <div className="chat-messages">
        {messages.length === 0 ? (
          <p className="chat-empty">Nenhuma mensagem ainda. Seja o primeiro a escrever.</p>
        ) : (
          <ul className="chat-messages-list">
            {messages.map((msg) => (
              <li
                key={msg.id}
                className={`chat-message ${msg.character_id === characterId ? "chat-message-own" : "chat-message-other"}`}
              >
                <span className="chat-message-author">
                  {msg.character_id === characterId ? "Você" : characterName}
                </span>
                <span className="chat-message-content">{msg.content}</span>
                <time className="chat-message-time">
                  {new Date(msg.created_at).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={submit} className="chat-form">
        <Input
          name="content"
          placeholder="Digite sua mensagem…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          disabled={busy}
        />
        <Button type="submit" disabled={busy || !content.trim()} size="sm">
          <Send size={16} aria-hidden="true" />
          Enviar
        </Button>
      </form>
    </section>
  );
}
