import { queryOptions } from "@tanstack/react-query";
import { startCombat, executeCombatAction, getCombatState } from "./combat.functions";

export const combatStateQuery = (combatId: string) =>
  queryOptions({
    queryKey: ["combat-state", combatId],
    queryFn: () => getCombatState({ data: { combat_id: combatId } }),
  });

export const startCombatMutation = () =>
  queryOptions({
    queryKey: ["start-combat"],
    queryFn: () => startCombat,
  });

export const executeCombatActionMutation = () =>
  queryOptions({
    queryKey: ["execute-combat-action"],
    queryFn: () => executeCombatAction,
  });
