import { queryOptions } from "@tanstack/react-query";
import { getSocialState } from "./social.functions";

export const socialStateQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["social-state", characterId] as const,
    queryFn: () => getSocialState({ data: { character_id: characterId } }),
    refetchInterval: 8000,
  });
