// Tipos sociais (docs/sql/0015_eldoria_social_guildas_trocas.sql).
// Antes do SQL 0015, o estado vem vazio com degraded=true e as ações
// informam a dependência — nada é fingido como persistido.

export type SocialCharacterRef = {
  character_id: string;
  character_name: string;
  level: number;
  class_id: string;
};

export type Friend = SocialCharacterRef & {
  friendship_id: string;
  location_name: string | null;
  online: boolean;
  guild_tag: string | null;
};

export type FriendshipRequest = SocialCharacterRef & {
  friendship_id: string;
  created_at: string;
};

export type GuildMember = SocialCharacterRef & {
  role: "leader" | "officer" | "member";
  online: boolean;
  is_self: boolean;
};

export type GuildState = {
  id: string;
  name: string;
  tag: string;
  description: string;
  my_role: "leader" | "officer" | "member";
  members: GuildMember[];
};

export type GuildInvite = {
  invite_id: string;
  guild_id: string;
  guild_name: string;
  guild_tag: string;
  inviter_name: string;
  created_at: string;
};

export type TradeItem = {
  side: "from" | "to";
  item_id: string;
  item_name: string;
  quantity: number;
};

export type TradeOffer = {
  id: string;
  direction: "incoming" | "outgoing";
  status: "pending" | "completed" | "declined" | "cancelled" | "expired";
  from_character_id: string;
  from_name: string;
  to_character_id: string;
  to_name: string;
  from_coins: number;
  to_coins: number;
  message: string;
  items: TradeItem[];
  created_at: string;
  expires_at: string;
};

export type SocialState = {
  friends: Friend[];
  incoming_requests: FriendshipRequest[];
  outgoing_requests: FriendshipRequest[];
  guild: GuildState | null;
  guild_invites: GuildInvite[];
  trades: TradeOffer[];
  degraded: boolean;
  degraded_reason?: string;
};

export type CharacterSearchResult = SocialCharacterRef & {
  location_id: string | null;
  location_name: string | null;
  same_location: boolean;
  online: boolean;
  guild_name: string | null;
  guild_tag: string | null;
  friendship_status: string | null;
};
