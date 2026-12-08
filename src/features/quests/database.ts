// Tipos de missões determinísticas, derivados do schema sincronizado em
// `src/integrations/supabase/types.ts` (docs/sql/0012_eldoria_quests.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RpcReturns } from "@/integrations/rpc-returns";
import type { Database, Tables } from "@/integrations/supabase/types";

export type Quest = Tables<"quests">;
export type CharacterQuest = Tables<"character_quests">;
export type QuestProgressEvent = Tables<"quest_progress_events">;

export type QuestList = RpcReturns["get_quests"];
export type QuestView = QuestList["quests"][number];
export type QuestClaim = RpcReturns["claim_quest"];

export type QuestsDatabase = Database;
export type QuestsClient = SupabaseClient<Database>;
