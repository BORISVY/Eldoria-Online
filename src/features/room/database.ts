// Tipos da sala unificada (docs/sql/0013_eldoria_sala_unificada.sql).
// O payload vem da RPC get_room_state; antes do SQL 0013 rodar, o servidor
// monta um estado degradado honesto a partir do chat local existente
// (degraded=true, sem chat global e sem posição persistida).

export type RoomChatMessage = {
  id: string;
  channel_id: string;
  character_id: string;
  character_name: string;
  content: string;
  created_at: string;
};

export type RoomPresentCharacter = {
  character_id: string;
  character_name: string;
  level: number;
  class_id: string;
  status: "online" | "idle" | "offline" | "in_combat";
  x: number;
  y: number;
  is_self: boolean;
  last_seen_at: string | null;
};

export type RoomOnlineCharacter = {
  character_id: string;
  character_name: string;
  level: number;
  class_id: string;
  status: "online" | "idle" | "offline" | "in_combat";
  location_id: string | null;
  location_name: string | null;
  is_self: boolean;
  last_seen_at: string | null;
};

export type RoomChannel = {
  id: string;
  name: string;
  type: "location" | "global";
  location_id: string | null;
};

export type RoomState = {
  character: { id: string; name: string; level: number; class_id: string };
  location: {
    id: string;
    name: string;
    kind: string | null;
    description: string | null;
    map_x: number | null;
    map_y: number | null;
    safe: boolean | null;
  };
  position: { x: number; y: number };
  local_channel: RoomChannel;
  global_channel: RoomChannel | null;
  local_messages: RoomChatMessage[];
  global_messages: RoomChatMessage[];
  present: RoomPresentCharacter[];
  online: RoomOnlineCharacter[];
  server_time: string;
  /** true quando o SQL 0013 ainda não rodou: só chat local/presença reais. */
  degraded: boolean;
  degraded_reason?: string;
};
