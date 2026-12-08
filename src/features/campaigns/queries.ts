import { queryOptions } from "@tanstack/react-query";
import { getCampaign, listCampaigns } from "./campaigns.functions";

export const campaignsQuery = (characterId: string) =>
  queryOptions({
    queryKey: ["campaigns", characterId] as const,
    queryFn: () => listCampaigns({ data: { character_id: characterId } }),
    refetchInterval: 5000,
  });

export const campaignDetailQuery = (campaignId: string, characterId: string) =>
  queryOptions({
    queryKey: ["campaign-detail", campaignId, characterId] as const,
    queryFn: () => getCampaign({ data: { campaign_id: campaignId, character_id: characterId } }),
    refetchInterval: 5000,
  });
