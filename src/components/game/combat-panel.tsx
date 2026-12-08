import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Heart, LogOut, Shield, Sword } from "lucide-react";
import { executeCombatAction } from "@/features/combat/combat.functions";
import type { CombatActionType, CombatStatePayload } from "@/features/combat/database";
import { classInfo } from "@/features/characters/schema";
import { CombatantStatus } from "@/components/game/combatant-status";
import { CombatLog } from "@/components/game/combat-log";
import { Button } from "@/components/ui/button";

type CombatPanelProps = {
  characterId: string;
  state: CombatStatePayload;
  onActionResult: (state: CombatStatePayload | null) => void;
};

const actionLabels: Record<string, string> = {
  attack: "Ataque",
  heal: "Cura",
  flee: "Fuga",
  item: "Item",
};

function className(classId: string): string {
  return classInfo.find((entry) => entry.id === classId)?.name ?? classId;
}

export function CombatPanel({ characterId, state, onActionResult }: CombatPanelProps) {
  const execute = useServerFn(executeCombatAction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { combat, participants, actions, logs } = state;
  const me = participants.find((participant) => participant.character_id === characterId);
  const opponent = participants.find((participant) => participant.character_id !== characterId);
  const winner = participants.find(
    (participant) =>
      combat.winner_character_id !== null &&
      participant.character_id === combat.winner_character_id,
  );
  const isActive = combat.status === "active";
  const isMyTurn = isActive && combat.current_turn_character_id === characterId;
  const canAct = Boolean(isMyTurn && me?.is_alive && !me.is_fled && opponent);
  const namesById = new Map(
    participants.flatMap((participant) => [
      [participant.id, participant.character_name] as const,
      ...(participant.character_id
        ? [[participant.character_id, participant.character_name] as const]
        : []),
    ]),
  );

  async function handleAction(actionType: CombatActionType) {
    if (!opponent) return;
    setError("");
    setBusy(true);
    try {
      const result = await execute({
        data: {
          combat_id: combat.id,
          character_id: characterId,
          action_type: actionType,
          target_character_id:
            actionType === "attack"
              ? opponent.character_id
              : actionType === "heal"
                ? characterId
                : null,
          expected_version: combat.version,
        },
      });
      if (result.ok) {
        onActionResult(result.state);
      } else {
        setError(result.reason);
        onActionResult(null);
      }
    } catch {
      setError("Não foi possível executar a ação.");
      onActionResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="combat-panel" aria-label="Combate 1v1">
      <div className="combat-header">
        <Shield size={20} aria-hidden="true" />
        <h2>{isActive ? "Combate em andamento" : "Combate encerrado"}</h2>
      </div>
      <p className="combat-meta">
        {combat.location_name ?? combat.location_id} · Rodada {combat.current_round}
        {isActive && combat.current_turn_character_id
          ? ` · Turno de ${namesById.get(combat.current_turn_character_id) ?? "participante"}`
          : ""}
      </p>

      {error && (
        <p className="form-status" role="alert">
          {error}
        </p>
      )}
      {!isActive && (
        <p className="form-status" role="status">
          {winner
            ? `${winner.character_name} venceu${combat.status === "fled" ? " por fuga do oponente" : ""}.`
            : combat.combat_kind === "pve" && me && !me.is_alive
              ? `${opponent?.character_name ?? "O monstro"} venceu.`
              : "O combate foi encerrado sem vencedor registrado."}
          {state.xp_award
            ? ` Você ganhou ${state.xp_award.xp} de XP${
                state.xp_award.levels_gained > 0
                  ? ` e subiu ${state.xp_award.levels_gained} nível(is)`
                  : ""
              }.`
            : ""}
          {state.reward
            ? ` Recompensa pendente: ${state.reward.coins} moedas${
                state.reward.item_id ? " e um item" : ""
              } (resgate em Economia).`
            : ""}
        </p>
      )}

      <div className="combatants-grid">
        <div className="combatant-group">
          <span className="combatant-group-label">Você</span>
          {me ? (
            <CombatantStatus
              name={me.character_name}
              subtitle={`${className(me.class_id)} · nível ${me.level} · FOR ${me.strength} · DES ${me.dexterity} · CON ${me.constitution} · INT ${me.intelligence} · SAB ${me.wisdom} · CAR ${me.charisma}`}
              currentHp={me.current_hp}
              maxHp={me.max_hp}
              isAlive={me.is_alive}
              isFled={me.is_fled}
              isCurrent={combat.current_turn_character_id === me.character_id}
              turnLabel="Seu turno"
            />
          ) : (
            <span className="combatant-empty">Seu personagem não está neste combate.</span>
          )}
        </div>

        <div className="combatant-group">
          <span className="combatant-group-label">Oponente</span>
          {opponent ? (
            <CombatantStatus
              name={opponent.character_name}
              subtitle={
                opponent.participant_kind === "monster"
                  ? `Monstro · nível ${opponent.level} · ${opponent.xp_reward} XP · ${opponent.coins_reward} moedas`
                  : `${className(opponent.class_id)} · nível ${opponent.level} · iniciativa ${opponent.initiative}`
              }
              currentHp={opponent.current_hp}
              maxHp={opponent.max_hp}
              isAlive={opponent.is_alive}
              isFled={opponent.is_fled}
              isCurrent={combat.current_turn_character_id === opponent.character_id}
              turnLabel="Turno dele"
            />
          ) : (
            <span className="combatant-empty">Oponente não encontrado neste combate.</span>
          )}
        </div>
      </div>

      {isActive ? (
        canAct ? (
          <div className="combat-actions">
            <h3 className="combat-actions-title">Sua ação</h3>
            <div className="combat-actions-grid">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={() => void handleAction("attack")}
              >
                <Sword size={16} aria-hidden="true" />
                Atacar
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy || (me ? me.current_hp >= me.max_hp : true)}
                onClick={() => void handleAction("heal")}
              >
                <Heart size={16} aria-hidden="true" />
                Curar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleAction("flee")}
              >
                <LogOut size={16} aria-hidden="true" />
                Fugir
              </Button>
            </div>
          </div>
        ) : (
          <div className="combat-actions">
            <p className="combat-turn-hint">
              {busy ? "Executando ação…" : "Aguardando o turno do oponente…"}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || !me?.is_alive || me.is_fled}
              onClick={() => void handleAction("flee")}
            >
              <LogOut size={16} aria-hidden="true" />
              Desistir / fugir
            </Button>
          </div>
        )
      ) : null}

      <div className="combat-history">
        <h3 className="combat-history-title">Ações recentes</h3>
        {actions.length === 0 ? (
          <p className="combatant-empty">Nenhuma ação executada ainda.</p>
        ) : (
          <ul className="combat-history-list">
            {actions.slice(-6).map((action) => (
              <li key={action.id} className="combat-history-item">
                <span className="combat-history-action">
                  {namesById.get(action.participant_id ?? action.character_id ?? "") ??
                    "Participante"}{" "}
                  · {actionLabels[action.action_type] ?? action.action_type}
                </span>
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
        )}
      </div>

      <CombatLog entries={logs} />
    </section>
  );
}
