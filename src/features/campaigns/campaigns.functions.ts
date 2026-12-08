// Server functions de campanhas independentes com mestre humano.
// O cliente nunca é autoridade: dono, papel, status, capacidade e
// visibilidade são validados nas RPCs SECURITY DEFINER do SQL 0011.
// Eventos são narrativos/auditáveis e não alteram o mundo oficial.
import { callRpc } from "@/integrations/rpc";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CampaignDetail, CampaignInviteCandidate, CampaignList } from "./database";
import {
  createCampaignSchema,
  getCampaignSchema,
  inviteCampaignMemberSchema,
  leaveCampaignSchema,
  listCampaignsSchema,
  publishCampaignEventSchema,
  removeCampaignMemberSchema,
  requestJoinCampaignSchema,
  respondCampaignInviteSchema,
  reviewCampaignMemberSchema,
  searchCampaignInviteCandidatesSchema,
  setCampaignStatusSchema,
} from "./schema";

export type CampaignError = { ok: false; kind: "error"; reason: string };
export type CampaignListResult =
  { ok: true; kind: "campaign_list"; list: CampaignList } | CampaignError;
export type CampaignDetailResult =
  { ok: true; kind: "campaign_detail"; detail: CampaignDetail } | CampaignError;
export type CampaignCandidatesResult =
  { ok: true; kind: "campaign_candidates"; candidates: CampaignInviteCandidate[] } | CampaignError;

type RpcError = { message?: string; code?: string } | null;

const knownRpcMessages = [
  "Sessão necessária",
  "Este personagem não está disponível na sua conta",
  "O título deve ter entre 3 e 80 caracteres",
  "A descrição deve ter no máximo 1000 caracteres",
  "Visibilidade inválida",
  "Política de entrada inválida",
  "Campanha privada exige aprovação ou convite",
  "O limite deve ficar entre 2 e 12 participantes",
  "Regras de campanha inválidas",
  "Campanha não encontrada",
  "Esta campanha não está aceitando participantes",
  "Você já participa desta campanha",
  "Seu pedido já aguarda aprovação",
  "Você já tem um convite para esta campanha",
  "O mestre precisa convidar você novamente",
  "Esta campanha já está cheia",
  "Digite pelo menos 2 letras do nome",
  "Somente o mestre pode convidar participantes",
  "Personagem convidado inválido",
  "Este personagem já participa ou aguarda entrada",
  "Convite não encontrado",
  "Somente o mestre pode revisar pedidos",
  "Pedido de entrada não encontrado",
  "Somente o mestre pode remover participantes",
  "Participante não encontrado",
  "Você não participa desta campanha",
  "O mestre deve concluir a campanha em vez de sair",
  "Somente o mestre pode mudar o status",
  "Transição de status inválida",
  "Somente participantes ativos podem publicar",
  "Tipo de evento inválido",
  "Somente o mestre pode publicar narração",
  "As regras desta campanha não permitem ações de jogadores",
  "Esta campanha não está aceitando publicações",
  "A campanha precisa estar ativa para ações de jogadores",
  "O título deve ter no máximo 120 caracteres",
  "O texto deve ter entre 1 e 4000 caracteres",
  "Muitas publicações em pouco tempo; aguarde um instante",
];

function rpcErrorReason(error: RpcError, fallback: string): string {
  const message = error?.message?.trim();
  if (message && knownRpcMessages.some((known) => message.startsWith(known))) {
    return message;
  }
  if (
    error?.code === "PGRST202" ||
    message?.includes("Could not find the function") ||
    message?.includes("campaign") ||
    message?.includes("schema cache")
  ) {
    return "As campanhas ainda não foram aplicadas no banco. Aplique docs/sql/0011_eldoria_campaigns_human_master.sql pelo Lovable/SQL editor.";
  }
  if (error) console.error("Erro de RPC de campanhas", error);
  return fallback;
}

function detailResult(
  result: { data: CampaignDetail | null; error: RpcError },
  fallback: string,
): CampaignDetailResult {
  if (result.error || !result.data) {
    return { ok: false, kind: "error", reason: rpcErrorReason(result.error, fallback) };
  }
  return { ok: true, kind: "campaign_detail", detail: result.data };
}

export const listCampaigns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(listCampaignsSchema)
  .handler(async ({ data, context }): Promise<CampaignListResult> => {
    const result = await callRpc(context.supabase, "list_campaigns", {
      p_character_id: data.character_id,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível carregar as campanhas."),
      };
    }
    return { ok: true, kind: "campaign_list", list: result.data };
  });

export const getCampaign = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(getCampaignSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "get_campaign", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
    });
    return detailResult(result, "Não foi possível carregar a campanha.");
  });

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createCampaignSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "create_campaign", {
      p_character_id: data.character_id,
      p_title: data.title,
      p_description: data.description,
      p_visibility: data.visibility,
      p_join_policy: data.join_policy,
      p_max_players: data.max_players,
      p_rules: data.rules,
    });
    return detailResult(result, "Não foi possível criar a campanha.");
  });

export const requestJoinCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(requestJoinCampaignSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "request_join_campaign", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
    });
    return detailResult(result, "Não foi possível entrar na campanha.");
  });

export const searchCampaignInviteCandidates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(searchCampaignInviteCandidatesSchema)
  .handler(async ({ data, context }): Promise<CampaignCandidatesResult> => {
    const result = await callRpc(context.supabase, "search_campaign_invite_candidates", {
      p_campaign_id: data.campaign_id,
      p_master_character_id: data.master_character_id,
      p_query: data.query,
    });
    if (result.error || !result.data) {
      return {
        ok: false,
        kind: "error",
        reason: rpcErrorReason(result.error, "Não foi possível buscar personagens."),
      };
    }
    return { ok: true, kind: "campaign_candidates", candidates: result.data };
  });

export const inviteCampaignMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(inviteCampaignMemberSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "invite_campaign_member", {
      p_campaign_id: data.campaign_id,
      p_master_character_id: data.master_character_id,
      p_character_id: data.character_id,
    });
    return detailResult(result, "Não foi possível convidar o personagem.");
  });

export const respondCampaignInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(respondCampaignInviteSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "respond_campaign_invite", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
      p_accept: data.accept,
    });
    return detailResult(result, "Não foi possível responder ao convite.");
  });

export const reviewCampaignMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(reviewCampaignMemberSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "review_campaign_member", {
      p_campaign_id: data.campaign_id,
      p_master_character_id: data.master_character_id,
      p_character_id: data.character_id,
      p_approve: data.approve,
    });
    return detailResult(result, "Não foi possível revisar o pedido.");
  });

export const removeCampaignMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(removeCampaignMemberSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "remove_campaign_member", {
      p_campaign_id: data.campaign_id,
      p_master_character_id: data.master_character_id,
      p_character_id: data.character_id,
    });
    return detailResult(result, "Não foi possível remover o participante.");
  });

export const leaveCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(leaveCampaignSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "leave_campaign", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
    });
    return detailResult(result, "Não foi possível sair da campanha.");
  });

export const setCampaignStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(setCampaignStatusSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "set_campaign_status", {
      p_campaign_id: data.campaign_id,
      p_master_character_id: data.master_character_id,
      p_status: data.status,
    });
    return detailResult(result, "Não foi possível mudar o status.");
  });

export const publishCampaignEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(publishCampaignEventSchema)
  .handler(async ({ data, context }): Promise<CampaignDetailResult> => {
    const result = await callRpc(context.supabase, "publish_campaign_event", {
      p_campaign_id: data.campaign_id,
      p_character_id: data.character_id,
      p_event_type: data.event_type,
      p_title: data.title?.trim() ? data.title.trim() : null,
      p_content: data.content,
    });
    return detailResult(result, "Não foi possível publicar.");
  });
