// Tipos do combate 1v1 consolidado, derivados do schema sincronizado em
// `src/integrations/supabase/types.ts`
// (docs/sql/0004_eldoria_combat.sql +
// docs/sql/0007_eldoria_combat_consolidation.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";

export type CombatStatus = "active" | "completed" | "fled";
export type CombatActionType = "attack" | "heal" | "flee";

export type Combat = Tables<"combats">;
export type CombatParticipant = Tables<"combat_participants">;
export type CombatAction = Tables<"combat_actions">;
export type CombatLogEntry = Tables<"combat_log">;

export type CombatLobby = Database["public"]["Functions"]["get_combat_lobby"]["Returns"];

/** Dados públicos mínimos de um oponente elegível (nunca inclui owner_id). */
export type CombatOpponent = CombatLobby["opponents"][number];
export type CombatMonster = CombatLobby["monsters"][number];
export type CharacterProgression =
  Database["public"]["Functions"]["get_character_progression"]["Returns"];

export type CombatStatePayload = Database["public"]["Functions"]["get_combat_state"]["Returns"];

export type CombatDatabase = Database;
export type CombatClient = SupabaseClient<Database>;
