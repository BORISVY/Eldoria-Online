import { Shield, Skull, LogOut } from "lucide-react";

type CombatantStatusProps = {
  name: string;
  currentHp: number;
  maxHp: number;
  isAlive: boolean;
  isFled: boolean;
  isCurrent: boolean;
};

export function CombatantStatus({
  name,
  currentHp,
  maxHp,
  isAlive,
  isFled,
  isCurrent,
}: CombatantStatusProps) {
  const hpPercent = Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)));

  return (
    <div className="combatant-status">
      <div className="combatant-header">
        <span className="combatant-name">{name}</span>
        {isCurrent && <span className="combatant-turn">Sua vez</span>}
      </div>
      <div className="combatant-hp-bar">
        <div
          className="combatant-hp-fill"
          style={{ width: `${hpPercent}%` }}
          role="progressbar"
          aria-valuenow={currentHp}
          aria-valuemin={0}
          aria-valuemax={maxHp}
        />
      </div>
      <div className="combatant-hp-text">
        {currentHp} / {maxHp} PV
      </div>
      {!isAlive && <Skull size={14} className="combatant-dead" aria-label="Derrotado" />}
      {isFled && <LogOut size={14} className="combatant-fled" aria-label="Fugiu" />}
    </div>
  );
}
