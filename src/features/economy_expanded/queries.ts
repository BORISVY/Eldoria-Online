import { queryOptions } from "@tanstack/react-query";
import { getCombatRewards, getNpcVendors } from "./economy_expanded.functions";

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
