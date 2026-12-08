import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send, MessagesSquare } from "lucide-react";
import { sendChatMessage } from "@/features/presence/presence.functions";
import { sendChatMessageSchema } from "@/features/presence/schema";
import { MAX_CHAT_MESSAGE_LENGTH } from "@/features/presence/rules";
import type { ChatMessageView } from "@/features/presence/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ChatPanelProps = {
  channelId: string;
  channelName: string;
  locationName: string;
  characterId: string;
  messages: ChatMessageView[];
  realtimeConnected: boolean;
  onSent: () => void | Promise<void>;
};

export function ChatPanel({
  channelId,
  channelName,
  locationName,
  characterId,
  messages,
  realtimeConnected,
  onSent,
}: ChatPanelProps) {
  const send = useServerFn(sendChatMessage);
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const lastMessageId = messages[messages.length - 1]?.id;

  useEffect(() => {
    const element = listRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lastMessageId, channelId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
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
        await onSent();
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
    <section className="chat-panel" aria-label="Chat do canal local">
      <div className="chat-header">
        <MessagesSquare size={18} aria-hidden="true" />
        <div>
          <span className="section-label">Canal local · {locationName}</span>
          <h2 className="chat-title">{channelName}</h2>
          <p className="chat-sync">
            {realtimeConnected
              ? "Tempo real conectado."
              : "Atualização automática a cada poucos segundos."}
          </p>
        </div>
      </div>

      {error && (
        <p className="form-status" role="alert">
          {error}
        </p>
      )}

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 ? (
          <p className="chat-empty">
            Nenhuma mensagem ainda neste local. Seja o primeiro a escrever.
          </p>
        ) : (
          <ul className="chat-messages-list">
            {messages.map((message) => {
              const own = message.character_id === characterId;
              return (
                <li
                  key={message.id}
                  className={`chat-message ${own ? "chat-message-own" : "chat-message-other"}`}
                >
                  <span className="chat-message-author">
                    {message.character_name}
                    {own ? " (você)" : ""}
                  </span>
                  <span className="chat-message-content">{message.content}</span>
                  <time className="chat-message-time" dateTime={message.created_at}>
                    {new Date(message.created_at).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={submit} className="chat-form">
        <Input
          name="content"
          placeholder={`Falar em ${locationName}…`}
          value={content}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          onChange={(event) => setContent(event.target.value)}
          disabled={busy}
          aria-label="Mensagem para o canal local"
        />
        <Button type="submit" disabled={busy || !content.trim()} size="sm">
          <Send size={16} aria-hidden="true" />
          {busy ? "Enviando…" : "Enviar"}
        </Button>
      </form>
      <p className="chat-counter">
        {content.trim().length}/{MAX_CHAT_MESSAGE_LENGTH}
      </p>
    </section>
  );
}
