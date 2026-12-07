import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { executeCommand, type CommandResult } from "@/features/commands/functions";
import { commandSchema } from "@/features/commands/parser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type CommandPanelProps = { characterId: string };

export function CommandPanel({ characterId }: CommandPanelProps) {
  const execute = useServerFn(executeCommand);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CommandResult | null>(null);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setResult(null);
    const parsed = commandSchema.safeParse({ character_id: characterId, command: text });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    setBusy(true);
    try {
      const r = await execute({ data: parsed.data });
      setResult(r);
    } catch {
      setError("Não foi possível executar o comando.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="command-panel" aria-label="Comandos de texto">
      <form onSubmit={submit} className="command-form">
        <Input
          name="command"
          placeholder="Digite um comando (ex: viajar Portão Leste)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
        />
        <Button type="submit" disabled={busy} size="sm">
          Enviar
        </Button>
      </form>

      {error && (
        <p className="form-status" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="command-result" aria-live="polite">
          {result.kind === "travel" && (
            <p className="form-status" role="status">
              {result.message}
            </p>
          )}
          {result.kind === "look" && (
            <>
              <p>
                <strong>{result.location}</strong> — {result.description}
              </p>
              {result.exits.length > 0 && (
                <>
                  <p className="text-sm text-muted-foreground">Caminhos:</p>
                  <ul className="command-list">
                    {result.exits.map((exit, i) => (
                      <li key={i}>{exit}</li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          {result.kind === "examine" && (
            <p>
              <strong>{result.location}</strong> — {result.description}
            </p>
          )}
          {result.kind === "status" && (
            <dl className="command-list">
              <dt>Personagem</dt>
              <dd>{result.character}</dd>
              <dt>Local</dt>
              <dd>{result.location}</dd>
              <dt>Nível</dt>
              <dd>{result.level}</dd>
            </dl>
          )}
          {result.kind === "help" && (
            <>
              <p className="text-sm text-muted-foreground">Comandos disponíveis:</p>
              <ul className="command-list">
                {result.commands.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </>
          )}
          {result.kind === "unknown" && (
            <p className="form-status" role="alert">
              {result.reason}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
