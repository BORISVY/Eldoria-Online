import { queryOptions } from "@tanstack/react-query";
import { getEquipment } from "./equipment.functions";

export const equipmentQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["equipment", characterId] as const,
    queryFn: () => getEquipment({ data: { character_id: characterId } }),
    refetchInterval: 10000,
  });
