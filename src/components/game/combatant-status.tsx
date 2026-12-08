import { LogOut, Skull } from "lucide-react";

type CombatantStatusProps = {
  name: string;
  subtitle?: string;
  currentHp: number;
  maxHp: number;
  isAlive: boolean;
  isFled: boolean;
  isCurrent: boolean;
  turnLabel?: string;
};

export function CombatantStatus({
  name,
  subtitle,
  currentHp,
  maxHp,
  isAlive,
  isFled,
  isCurrent,
  turnLabel = "Turno atual",
}: CombatantStatusProps) {
  const hpPercent =
    maxHp > 0 ? Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100))) : 0;

  return (
    <div className="combatant-status">
      <div className="combatant-header">
        <span className="combatant-name">{name}</span>
        {isCurrent && <span className="combatant-turn">{turnLabel}</span>}
      </div>
      {subtitle && <div className="combatant-subtitle">{subtitle}</div>}
      <div className="combatant-hp-bar">
        <div
          className="combatant-hp-fill"
          style={{ width: `${hpPercent}%` }}
          role="progressbar"
          aria-label={`Vida de ${name}`}
          aria-valuenow={currentHp}
          aria-valuemin={0}
          aria-valuemax={maxHp}
        />
      </div>
      <div className="combatant-hp-text">
        {currentHp} / {maxHp} PV
        {!isAlive && (
          <>
            {" "}
            <Skull size={14} className="combatant-dead" aria-label="Derrotado" /> Derrotado
          </>
        )}
        {isFled && (
          <>
            {" "}
            <LogOut size={14} className="combatant-fled" aria-label="Fugiu" /> Fugiu
          </>
        )}
      </div>
    </div>
  );
}
