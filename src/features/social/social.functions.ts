// Server functions sociais: amizades, guildas e trocas.
// Autoridade no banco (docs/sql/0015_eldoria_social_guildas_trocas.sql):
// posse, mesmo local na troca, saldos/quantidades revalidados e execução
// atômica anti-duplicação. Antes do SQL 0015, estado degradado honesto.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CharacterSearchResult, SocialState } from "./database";
import {
  cancelTradeSchema,
  createGuildSchema,
  createTradeSchema,
  getSocialStateSchema,
  leaveGuildSchema,
  removeFriendshipSchema,
  respondFriendshipSchema,
  respondGuildInviteSchema,
  respondTradeSchema,
  searchCharactersSchema,
  setGuildRoleSchema,
  targetCharacterSchema,
  transferLeadershipSchema,
} from "./schema";

export type SocialError = { ok: false; kind: "error"; reason: string };
export type SocialStateResult =
  { ok: true; kind: "social_state"; state: SocialState } | SocialError;
export type SearchResult =
  { ok: true; kind: "search_results"; results: CharacterSearchResult[] } | SocialError;
export type SocialActionResult = { ok: true; kind: "done"; status: string } | SocialError;

type RpcError = { message?: string; code?: string } | null;

const DEGRADED_REASON =
  "Amizades, guildas e trocas dependem do SQL 0015. " +
  "Rode docs/sql/0015_eldoria_social_guildas_trocas.sql para ativar.";

const KNOWN_MESSAGES = [
  "Sessão necessária",
  "Este personagem não está disponível na sua conta",
  "Digite pelo menos 2 letras",
  "Personagem não encontrado",
  "Vocês já são amigos",
  "Já existe um pedido pendente",
  "Pedido de amizade não encontrado",
  "Amizade não encontrada",
  "O nome da guilda",
  "A tag deve ter",
  "Você já faz parte de uma guilda",
  "Já existe uma guilda",
  "Somente líder ou oficial",
  "Somente o líder",
  "Este personagem já faz parte",
  "Já existe um convite pendente",
  "Convite de guilda não encontrado",
  "Você não faz parte de uma guilda",
  "Transfira a liderança",
  "O novo líder precisa",
  "Papel inválido",
  "Membro não encontrado",
  "Este membro não pode ser removido",
  "Quantia inválida",
  "Lista de itens inválida",
  "A troca precisa",
  "Vocês precisam estar no mesmo local",
  "Já existe uma troca pendente",
  "Saldo insuficiente",
  "Item da troca inválido",
  "Item repetido na troca",
  "Quantidade indisponível",
  "Proposta de troca não encontrada",
  "Esta proposta de troca expirou",
];

function isMissingSocialSchema(error: RpcError): boolean {
  const message = error?.message ?? "";
  return (
    error?.code === "PGRST202" ||
    message.includes("Could not find the function") ||
    message.includes("schema cache") ||
    [
      "get_social_state",
      "search_characters",
      "friendships",
      "guilds",
      "guild_members",
      "guild_invites",
      "trade_offers",
    ].some((name) => message.includes(name))
  );
}

function reasonFor(error: RpcError, fallback: string): string {
  if (isMissingSocialSchema(error)) return DEGRADED_REASON;
  const message = error?.message?.trim();
  if (message && KNOWN_MESSAGES.some((known) => message.startsWith(known))) return message;
  if (error) console.error("Erro de RPC social", error);
  return fallback;
}

type SupabaseLike = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: RpcError }>;
};

async function callAction(
  supabase: SupabaseLike,
  fn: string,
  args: Record<string, unknown>,
  fallback: string,
): Promise<SocialActionResult> {
  const result = await supabase.rpc(fn, args);
  if (result.error || !result.data) {
    return { ok: false, kind: "error", reason: reasonFor(result.error, fallback) };
  }
  const payload = result.data as { status?: string };
  return { ok: true, kind: "done", status: payload.status ?? "ok" };
}

export const getSocialState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getSocialStateSchema)
  .handler(async ({ data, context }): Promise<SocialStateResult> => {
    const result = await context.supabase.rpc("get_social_state", {
      p_character_id: data.character_id,
    });
    if (!result.error && result.data) {
      const state = result.data as unknown as Omit<SocialState, "degraded">;
      return { ok: true, kind: "social_state", state: { ...state, degraded: false } };
    }
    if (isMissingSocialSchema(result.error)) {
      return {
        ok: true,
        kind: "social_state",
        state: {
          friends: [],
          incoming_requests: [],
          outgoing_requests: [],
          guild: null,
          guild_invites: [],
          trades: [],
          degraded: true,
          degraded_reason: DEGRADED_REASON,
        },
      };
    }
    return {
      ok: false,
      kind: "error",
      reason: reasonFor(result.error, "Não foi possível carregar o social."),
    };
  });

export const searchCharacters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(searchCharactersSchema)
  .handler(async ({ data, context }): Promise<SearchResult> => {
    const result = await context.supabase.rpc("search_characters", {
      p_character_id: data.character_id,
      p_query: data.query,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: reasonFor(result.error, "Não foi possível buscar personagens."),
      };
    }
    return {
      ok: true,
      kind: "search_results",
      results: result.data as unknown as CharacterSearchResult[],
    };
  });

export const requestFriendship = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(targetCharacterSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "request_friendship",
      { p_character_id: data.character_id, p_target_character_id: data.target_character_id },
      "Não foi possível enviar o pedido de amizade.",
    ),
  );

export const respondFriendship = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(respondFriendshipSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "respond_friendship",
      {
        p_character_id: data.character_id,
        p_friendship_id: data.friendship_id,
        p_accept: data.accept,
      },
      "Não foi possível responder ao pedido de amizade.",
    ),
  );

export const removeFriendship = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(removeFriendshipSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "remove_friendship",
      { p_character_id: data.character_id, p_friendship_id: data.friendship_id },
      "Não foi possível remover a amizade.",
    ),
  );

export const createGuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createGuildSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "create_guild",
      {
        p_character_id: data.character_id,
        p_name: data.name,
        p_tag: data.tag.toUpperCase(),
        p_description: data.description ?? "",
      },
      "Não foi possível criar a guilda.",
    ),
  );

export const inviteToGuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(targetCharacterSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "invite_to_guild",
      { p_character_id: data.character_id, p_target_character_id: data.target_character_id },
      "Não foi possível convidar para a guilda.",
    ),
  );

export const respondGuildInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(respondGuildInviteSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "respond_guild_invite",
      { p_character_id: data.character_id, p_invite_id: data.invite_id, p_accept: data.accept },
      "Não foi possível responder ao convite de guilda.",
    ),
  );

export const leaveGuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(leaveGuildSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "leave_guild",
      { p_character_id: data.character_id },
      "Não foi possível sair da guilda.",
    ),
  );

export const transferGuildLeadership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(transferLeadershipSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "transfer_guild_leadership",
      {
        p_character_id: data.character_id,
        p_new_leader_character_id: data.new_leader_character_id,
      },
      "Não foi possível transferir a liderança.",
    ),
  );

export const setGuildMemberRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(setGuildRoleSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "set_guild_member_role",
      {
        p_character_id: data.character_id,
        p_target_character_id: data.target_character_id,
        p_role: data.role,
      },
      "Não foi possível mudar o papel do membro.",
    ),
  );

export const kickGuildMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(targetCharacterSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "kick_guild_member",
      { p_character_id: data.character_id, p_target_character_id: data.target_character_id },
      "Não foi possível remover o membro.",
    ),
  );

export const createTradeOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createTradeSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "create_trade_offer",
      {
        p_from_character_id: data.character_id,
        p_to_character_id: data.target_character_id,
        p_from_coins: data.from_coins,
        p_to_coins: data.to_coins,
        p_items: data.items,
        p_message: data.message ?? "",
      },
      "Não foi possível propor a troca.",
    ),
  );

export const respondTradeOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(respondTradeSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "respond_trade_offer",
      { p_character_id: data.character_id, p_offer_id: data.offer_id, p_accept: data.accept },
      "Não foi possível responder à troca.",
    ),
  );

export const cancelTradeOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(cancelTradeSchema)
  .handler(({ data, context }) =>
    callAction(
      context.supabase as SupabaseLike,
      "cancel_trade_offer",
      { p_character_id: data.character_id, p_offer_id: data.offer_id },
      "Não foi possível cancelar a troca.",
    ),
  );
