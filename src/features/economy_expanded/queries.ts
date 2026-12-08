import { queryOptions } from "@tanstack/react-query";
import { getCombatRewards, getLocalEconomy, getNpcVendors } from "./economy_expanded.functions";

export const combatRewardsQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["combat-rewards", characterId],
    queryFn: () => getCombatRewards({ data: { character_id: characterId } }),
  });

export const npcVendorsQuery = () =>
  queryOptions({
    queryKey: ["npc-vendors"],
    queryFn: () => getNpcVendors(),
  });

export const localEconomyQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["local-economy", characterId],
    queryFn: () => getLocalEconomy({ data: { character_id: characterId } }),
  });
