import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sword, Heart, LogOut, Shield } from "lucide-react";
import { executeCombatAction } from "@/features/combat/combat.functions";
import { CombatantStatus } from "@/components/game/combatant-status";
import { CombatLog } from "@/components/game/combat-log";
import { Button } from "@/components/ui/button";
import { type CombatParticipant, type CombatLogEntry } from "@/features/combat/database";

type CombatActionSummary = {
  id: string;
  character_id: string;
  action_type: string;
  target_character_id: string | null;
  damage: number;
  healed: number;
  created_at: string;
};

type CombatPanelProps = {
  combatId: string;
  characterId: string;
  participants: CombatParticipant[];
  actions: CombatActionSummary[];
  logs: CombatLogEntry[];
  currentCharacterId: string | null;
  onActionResult: () => void;
};

export function CombatPanel({
  combatId,
  characterId,
  participants,
  actions,
  logs,
  currentCharacterId,
  onActionResult,
}: CombatPanelProps) {
  const execute = useServerFn(executeCombatAction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const me = participants.find((p) => p.character_id === characterId);
  const isMyTurn = currentCharacterId === characterId;
  const canAct = me ? me.is_alive && !me.is_fled : false;

  async function handleAction(actionType: string, targetId: string | null) {
    setError("");
    setBusy(true);
    try {
      const result = await execute({
        data: {
          combat_id: combatId,
          character_id: characterId,
          action_type: actionType as "attack" | "heal" | "flee" | "item",
          target_character_id: targetId,
        },
      });
      if (result.ok) {
        onActionResult();
      } else {
        setError(result.reason);
      }
    } catch {
      setError("Não foi possível executar a ação.");
    } finally {
      setBusy(false);
    }
  }

  const aliveOpponents = participants.filter(
    (p) => p.character_id !== characterId && p.is_alive && !p.is_fled,
  );

  return (
    <section className="combat-panel" aria-label="Combate em andamento">
      <div className="combat-header">
        <Shield size={20} aria-hidden="true" />
        <h2>Combate em andamento</h2>
      </div>

      {error && (
        <p className="form-status" role="alert">
          {error}
        </p>
      )}

      <div className="combatants-grid">
        <div className="combatant-group">
          <span className="combatant-group-label">Você</span>
          {me ? (
            <CombatantStatus
              name={me.character_id}
              currentHp={me.current_hp}
              maxHp={me.max_hp}
              isAlive={me.is_alive}
              isFled={me.is_fled}
              isCurrent={isMyTurn}
            />
          ) : null}
        </div>

        <div className="combatant-group">
          <span className="combatant-group-label">Oponentes</span>
          {aliveOpponents.length === 0 ? (
            <span className="combatant-empty">Nenhum oponente ativo.</span>
          ) : (
            aliveOpponents.map((opp) => (
              <CombatantStatus
                key={opp.character_id}
                name={opp.character_id}
                currentHp={opp.current_hp}
                maxHp={opp.max_hp}
                isAlive={opp.is_alive}
                isFled={opp.is_fled}
                isCurrent={false}
              />
            ))
          )}
        </div>
      </div>

      {me && isMyTurn && canAct && !busy ? (
        <div className="combat-actions">
          <h3 className="combat-actions-title">Sua ação</h3>
          <div className="combat-actions-grid">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                if (aliveOpponents.length === 0) return;
                handleAction("attack", aliveOpponents[0]!.character_id);
              }}
            >
              <Sword size={16} aria-hidden="true" />
              Atacar
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleAction("heal", null)}
            >
              <Heart size={16} aria-hidden="true" />
              Curar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleAction("flee", null)}
            >
              <LogOut size={16} aria-hidden="true" />
              Fugir
            </Button>
          </div>
        </div>
      ) : (
        <p className="combat-turn-hint">{isMyTurn ? "Sua vez de agir." : "Aguardando oponente…"}</p>
      )}

      <div className="combat-history">
        <h3 className="combat-history-title">Ações recentes</h3>
        <ul className="combat-history-list">
          {actions.slice(-6).map((action) => (
            <li key={action.id} className="combat-history-item">
              <span className="combat-history-action">{action.action_type}</span>
              {action.damage > 0 && (
                <span className="combat-history-damage">-{action.damage} PV</span>
              )}
              {action.healed > 0 && (
                <span className="combat-history-heal">+{action.healed} PV</span>
              )}
              <time className="combat-history-time">
                {new Date(action.created_at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </li>
          ))}
        </ul>
      </div>

      <CombatLog entries={logs} />
    </section>
  );
}
