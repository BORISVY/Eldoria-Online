import { type CombatLogEntry } from "@/features/combat/database";

type CombatLogProps = { entries: CombatLogEntry[] };

export function CombatLog({ entries }: CombatLogProps) {
  return (
    <section className="combat-log" aria-label="Log de combate">
      <h3 className="combat-log-title">Log do combate</h3>
      <ul className="combat-log-list">
        {entries.map((entry) => (
          <li key={entry.id} className="combat-log-entry">
            <time className="combat-log-time">
              {new Date(entry.created_at).toLocaleString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </time>
            <span className="combat-log-message">{entry.message}</span>
          </li>
        ))}
        {entries.length === 0 && <li className="combat-log-empty">O combate ainda não começou.</li>}
      </ul>
    </section>
  );
}
