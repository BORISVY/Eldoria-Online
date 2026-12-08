import { queryOptions } from "@tanstack/react-query";
import { getCombatLobby, getCombatState } from "./combat.functions";

export const combatLobbyQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["combat-lobby", characterId] as const,
    queryFn: () => getCombatLobby({ data: { character_id: characterId } }),
    // Descobre convites/combate ativo e oponentes que chegam ao local.
    refetchInterval: 5000,
  });

export const combatStateQuery = (combatId: string) =>
  queryOptions({
    queryKey: ["combat-state", combatId] as const,
    queryFn: () => getCombatState({ data: { combat_id: combatId } }),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data || !data.ok) return 5000;
      return data.state.combat.status === "active" ? 3000 : false;
    },
  });
