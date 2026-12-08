import { queryOptions } from "@tanstack/react-query";
import { getWallet, getInventory, getTransactions } from "./economy.functions";

export const walletQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["wallet", characterId],
    queryFn: () => getWallet({ data: { character_id: characterId } }),
  });

export const inventoryQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["inventory", characterId],
    queryFn: () => getInventory({ data: { character_id: characterId } }),
  });

export const transactionsQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["transactions", characterId],
    queryFn: () => getTransactions({ data: { character_id: characterId } }),
  });
