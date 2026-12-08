import { queryOptions } from "@tanstack/react-query";
import { getQuests } from "./quests.functions";

export const questsQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["quests", characterId] as const,
    queryFn: () => getQuests({ data: { character_id: characterId } }),
    refetchInterval: 5000,
  });
