// Tipos de missões determinísticas, derivados do schema sincronizado em
// `src/integrations/supabase/types.ts` (docs/sql/0012_eldoria_quests.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";

export type Quest = Tables<"quests">;
export type CharacterQuest = Tables<"character_quests">;
export type QuestProgressEvent = Tables<"quest_progress_events">;

export type QuestList = Database["public"]["Functions"]["get_quests"]["Returns"];
export type QuestView = QuestList["quests"][number];
export type QuestClaim = Database["public"]["Functions"]["claim_quest"]["Returns"];

export type QuestsDatabase = Database;
export type QuestsClient = SupabaseClient<Database>;
