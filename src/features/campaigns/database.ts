// Tipos de campanhas independentes, derivados do schema sincronizado em
// `src/integrations/supabase/types.ts`
// (docs/sql/0011_eldoria_campaigns_human_master.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RpcReturns } from "@/integrations/rpc-returns";
import type { Database, Tables } from "@/integrations/supabase/types";

export type Campaign = Tables<"campaigns">;
export type CampaignMember = Tables<"campaign_members">;
export type CampaignEvent = Tables<"campaign_events">;

export type CampaignList = RpcReturns["list_campaigns"];
export type CampaignSummary = CampaignList["mine"][number];
export type CampaignDetail = RpcReturns["get_campaign"];
export type CampaignMemberView = CampaignDetail["members"][number];
export type CampaignEventView = CampaignDetail["events"][number];
export type CampaignInviteCandidate =
  RpcReturns["search_campaign_invite_candidates"][number];

export type CampaignsDatabase = Database;
export type CampaignsClient = SupabaseClient<Database>;
