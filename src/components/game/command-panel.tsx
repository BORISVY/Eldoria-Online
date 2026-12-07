import { useState, useCallback, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Clock, Copy, Trash2, Map } from "lucide-react";
import { executeCommand, type CommandResult } from "@/features/commands/functions";
import { commandSchema, normalize, parseCommand, type Command } from "@/features/commands/parser";
import {
  suggestTargets,
  suggestVerbs,
  type LocationSuggestion,
} from "@/features/commands/suggestions";
import {
  saveCommandEntry,
  getCommandHistory,
  clearCommandHistory,
  type CommandHistoryEntry,
} from "@/features/commands/history";
import { WorldRoute } from "@/features/world/rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type CommandPanelProps = {
  characterId: string;
  locations: Array<{ id: string; name: string }>;
  routes: WorldRoute[];
  positions: Array<{ character_id: string; location_id: string }>;
};

function resultSummary(result: CommandResult): string {
  switch (result.kind) {
    case "travel":
      return result.message;
    case "look":
      return `Você olhou para ${result.location}: ${result.description}`;
    case "examine":
      return `Você examinou ${result.location}: ${result.description}`;
    case "status":
      return `${result.character} está em ${result.location} (nível ${result.level}).`;
    case "help":
      return `${result.commands.length} comandos listados.`;
    case "unknown":
      return result.reason;
  }
}

export function CommandPanel({ characterId, locations, routes, positions }: CommandPanelProps) {
  const execute = useServerFn(executeCommand);
  const currentLocationId =
    positions.find((p) => p.character_id === characterId)?.location_id ?? null;

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CommandResult | null>(null);
  const [error, setError] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);

  const history = useMemo(() => getCommandHistory(characterId), [characterId]);

  const suggestions: LocationSuggestion[] = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    const verb = normalize(trimmed).split(/\s+/)[0];
    if (!verb) return [];
    const travelVerbs = new Set(["viajar", "ir", "va", "vamos", "caminhar", "percorrer"]);
    const examineVerbs = new Set(["examinar", "examine", "inspecionar"]);
    if (travelVerbs.has(verb) || examineVerbs.has(verb)) {
      return suggestTargets(trimmed, routes, currentLocationId, locations);
    }
    return suggestVerbs(trimmed).map((v) => ({
      id: v.text,
      name: v.text,
    }));
  }, [text, routes, currentLocationId, locations]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setResult(null);
    setSuggestionsOpen(false);
    const parsed = commandSchema.safeParse({ character_id: characterId, command: text });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    setBusy(true);
    try {
      const r = await execute({ data: parsed.data });
      setResult(r);
      saveCommandEntry({
        characterId,
        command: parsed.data.command,
        kind: r.kind as CommandHistoryEntry["kind"],
        summary: resultSummary(r),
      });
    } catch {
      setError("Não foi possível executar o comando.");
    } finally {
      setBusy(false);
    }
  }

  function pickSuggestion(suggestion: LocationSuggestion) {
    const verb = normalize(text).split(/\s+/)[0];
    const rest = suggestion.name;
    setText(verb ? `${verb} ${rest}` : rest);
    setSuggestionsOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSuggestionIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSuggestionIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pickSuggestion(suggestions[suggestionIndex]!);
    } else if (e.key === "Escape") {
      setSuggestionsOpen(false);
    }
  }

  return (
    <section className="command-panel" aria-label="Comandos de texto">
      <header className="command-header">
        <Map size={18} aria-hidden="true" />
        <div>
          <span className="command-title">Comandos de texto</span>
          <p className="command-subtitle">
            Interaja com o mundo de Eldoria digitando comandos em português.
          </p>
        </div>
      </header>

      <form onSubmit={submit} className="command-form">
        <Input
          name="command"
          placeholder="Digite um comando (ex: viajar Portão Leste)"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSuggestionsOpen(true);
            setSuggestionIndex(0);
          }}
          onKeyDown={handleKeyDown}
          disabled={busy}
        />
        <Button type="submit" disabled={busy} size="sm">
          <ArrowRight size={16} aria-hidden="true" />
          Enviar
        </Button>
      </form>

      {suggestionsOpen && suggestions.length > 0 && (
        <div className="command-suggestions">
          <p className="command-suggestions-label">Sugestões:</p>
          <ul>
            {suggestions.map((suggestion, index) => {
              const selected = index === suggestionIndex;
              const isVerb = !suggestion.travel_minutes && suggestion.name.length <= 12;
              const meta = isVerb
                ? ""
                : suggestion.travel_minutes !== undefined
                  ? `${suggestion.travel_minutes} min`
                  : "";
              return (
                <li
                  key={`${suggestion.id}-${index}`}
                  role="option"
                  aria-selected={selected}
                  className={`command-suggestion ${selected ? "command-suggestion-selected" : ""}`}
                  onClick={() => pickSuggestion(suggestion)}
                >
                  <span className="command-suggestion-text">{suggestion.name}</span>
                  {meta && (
                    <span className="command-suggestion-meta">
                      {isVerb ? "" : "viajar"}
                      {meta}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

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

      <section className="command-history">
        <div className="command-history-header" onClick={() => setHistoryOpen(!historyOpen)}>
          <Clock size={14} aria-hidden="true" />
          <span className="command-history-title">Histórico</span>
          <span className="command-history-toggle">{historyOpen ? "▲" : "▼"}</span>
        </div>
        {historyOpen && (
          <>
            {history.length === 0 ? (
              <p className="command-history-empty">Nenhum comando executado ainda.</p>
            ) : (
              <ul className="command-history-list">
                {history.map((entry) => (
                  <li key={entry.id} className="command-history-item">
                    <div className="command-history-content">
                      <span className="command-history-command">{entry.command}</span>
                      <span className="command-history-kind">{entry.kind}</span>
                      <span className="command-history-time">
                        {new Date(entry.timestamp).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="command-history-summary">{entry.summary}</p>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setText(entry.command);
                        setSuggestionsOpen(true);
                      }}
                      title="Usar novamente"
                    >
                      <Copy size={14} aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button type="button" size="sm" variant="outline" onClick={() => clearCommandHistory()}>
              <Trash2 size={14} aria-hidden="true" />
              Limpar histórico
            </Button>
          </>
        )}
      </section>
    </section>
  );
}
