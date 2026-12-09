-- Eldoria — Sala unificada: tokens no mapa do local + chat global
-- Aplicar DEPOIS de 0002–0012 pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão.
-- Idempotente e transacional.
--
-- A posição do token (x/y em % do mapa do local) é estado visual validado
-- pelo backend: o cliente só move o próprio personagem, dentro do local
-- real dele. Movimento entre locais continua sendo move_character (0002).
-- O chat global é um canal único (type='global'); o chat local continua
-- sendo o canal por localização do SQL 0008. Envio/histórico reutilizam
-- send_chat_message/get_chat_messages, que já validam membresia.

BEGIN;

LOCK TABLE public.chat_channels, public.chat_channel_members,
  public.chat_messages, public.character_presence,
  public.character_locations IN EXCLUSIVE MODE;

-- 1. Posição do token dentro do mapa do local ------------------------------
CREATE TABLE IF NOT EXISTS public.character_room_positions (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  location_id text NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  x numeric(5,2) NOT NULL DEFAULT 50 CHECK (x >= 0 AND x <= 100),
  y numeric(5,2) NOT NULL DEFAULT 50 CHECK (y >= 0 AND y <= 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_room_positions_location
  ON public.character_room_positions(location_id, updated_at DESC);

ALTER TABLE public.character_room_positions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_room_positions TO authenticated;
GRANT ALL ON public.character_room_positions TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON public.character_room_positions FROM authenticated, anon;
REVOKE SELECT ON public.character_room_positions FROM anon, PUBLIC;

-- Leitura: o próprio token ou tokens de quem está no mesmo local real.
-- (Necessário também para o Realtime entregar mudanças aos presentes.)
DROP POLICY IF EXISTS character_room_positions_read
  ON public.character_room_positions;
CREATE POLICY character_room_positions_read
  ON public.character_room_positions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
       WHERE c.id = character_room_positions.character_id
         AND c.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
        FROM public.character_locations mine
        JOIN public.characters c ON c.id = mine.character_id
       WHERE c.owner_id = auth.uid()
         AND mine.location_id = character_room_positions.location_id
    )
  );

-- Posição inicial determinística (espalhada, sem sobrepor todo mundo no
-- centro) para personagens que ainda não moveram o token neste local.
CREATE OR REPLACE FUNCTION public.eldoria_default_room_x(p_character_id uuid)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (20 + (abs(hashtext(p_character_id::text || ':x')) % 61))::numeric;
$$;
CREATE OR REPLACE FUNCTION public.eldoria_default_room_y(p_character_id uuid)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (25 + (abs(hashtext(p_character_id::text || ':y')) % 51))::numeric;
$$;
REVOKE ALL ON FUNCTION public.eldoria_default_room_x(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.eldoria_default_room_y(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eldoria_default_room_x(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_default_room_y(uuid) TO authenticated;

-- 2. Canal global único ------------------------------------------------------
ALTER TABLE public.chat_channels
  DROP CONSTRAINT IF EXISTS chat_channels_type_check;
ALTER TABLE public.chat_channels
  ADD CONSTRAINT chat_channels_type_check
  CHECK (type IN ('private', 'group', 'combat', 'location', 'global'));

ALTER TABLE public.chat_channels
  DROP CONSTRAINT IF EXISTS chat_channels_location_consistency;
ALTER TABLE public.chat_channels
  ADD CONSTRAINT chat_channels_location_consistency
  CHECK (
    (type = 'location' AND location_id IS NOT NULL)
    OR (type <> 'location' AND location_id IS NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS chat_channels_one_global_channel
  ON public.chat_channels((1)) WHERE type = 'global';

-- 3. Estado da sala: local + global + presentes + online --------------------
-- Uma chamada só alimenta a sala unificada e serve de heartbeat.
CREATE OR REPLACE FUNCTION public.get_room_state(
  p_character_id uuid,
  p_limit integer DEFAULT 50
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  current_location_id text;
  location_row public.locations;
  local_channel public.chat_channels;
  global_channel public.chat_channels;
  active_combat_id uuid;
  safe_limit integer := LEAST(100, GREATEST(1, COALESCE(p_limit, 50)));
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_character_id IS NULL THEN
    RAISE EXCEPTION 'Personagem obrigatório';
  END IF;

  SELECT * INTO hero
    FROM public.characters
   WHERE id = p_character_id AND owner_id = uid
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT location_id INTO current_location_id
    FROM public.character_locations
   WHERE character_id = p_character_id
   FOR UPDATE;
  IF current_location_id IS NULL THEN
    current_location_id := 'praca-do-juramento';
    INSERT INTO public.character_locations(character_id, location_id)
    VALUES (p_character_id, current_location_id)
    ON CONFLICT (character_id) DO NOTHING;
    SELECT location_id INTO current_location_id
      FROM public.character_locations
     WHERE character_id = p_character_id;
  END IF;

  SELECT * INTO location_row
    FROM public.locations WHERE id = current_location_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Local atual desconhecido'; END IF;

  -- Token: cria na posição determinística ou recentra ao trocar de local.
  INSERT INTO public.character_room_positions(character_id, location_id, x, y)
  VALUES (
    p_character_id,
    current_location_id,
    public.eldoria_default_room_x(p_character_id),
    public.eldoria_default_room_y(p_character_id)
  )
  ON CONFLICT (character_id) DO UPDATE SET
    location_id = EXCLUDED.location_id,
    x = CASE
      WHEN public.character_room_positions.location_id = EXCLUDED.location_id
        THEN public.character_room_positions.x
      ELSE EXCLUDED.x
    END,
    y = CASE
      WHEN public.character_room_positions.location_id = EXCLUDED.location_id
        THEN public.character_room_positions.y
      ELSE EXCLUDED.y
    END,
    updated_at = now();

  -- Canal local (mesma regra do join_local_chat).
  PERFORM pg_advisory_xact_lock(
    hashtext('eldoria-local-chat:' || current_location_id)
  );
  SELECT * INTO local_channel
    FROM public.chat_channels
   WHERE type = 'location' AND location_id = current_location_id
   FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.chat_channels(name, type, location_id, created_by)
    VALUES (
      left('Local: ' || location_row.name, 60),
      'location',
      current_location_id,
      p_character_id
    )
    RETURNING * INTO local_channel;
  END IF;

  DELETE FROM public.chat_channel_members m
   USING public.chat_channels old_channel
   WHERE m.channel_id = old_channel.id
     AND m.character_id = p_character_id
     AND old_channel.type = 'location'
     AND old_channel.id <> local_channel.id;

  INSERT INTO public.chat_channel_members(channel_id, character_id)
  VALUES (local_channel.id, p_character_id)
  ON CONFLICT (channel_id, character_id) DO NOTHING;

  -- Canal global único.
  PERFORM pg_advisory_xact_lock(hashtext('eldoria-global-chat'));
  SELECT * INTO global_channel
    FROM public.chat_channels
   WHERE type = 'global'
   FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.chat_channels(name, type, location_id, created_by)
    VALUES ('Global de Eldoria', 'global', NULL, p_character_id)
    RETURNING * INTO global_channel;
  END IF;

  INSERT INTO public.chat_channel_members(channel_id, character_id)
  VALUES (global_channel.id, p_character_id)
  ON CONFLICT (channel_id, character_id) DO NOTHING;

  SELECT cb.id INTO active_combat_id
    FROM public.combats cb
    JOIN public.combat_participants cp ON cp.combat_id = cb.id
   WHERE cb.status = 'active' AND cp.character_id = p_character_id
   ORDER BY cb.started_at, cb.id
   LIMIT 1;

  INSERT INTO public.character_presence(
    character_id, location_id, combat_id, status, updated_at, last_seen_at
  ) VALUES (
    p_character_id,
    current_location_id,
    active_combat_id,
    CASE WHEN active_combat_id IS NOT NULL THEN 'in_combat' ELSE 'online' END,
    now(),
    now()
  )
  ON CONFLICT (character_id) DO UPDATE SET
    location_id = EXCLUDED.location_id,
    combat_id = EXCLUDED.combat_id,
    status = CASE
      WHEN EXCLUDED.combat_id IS NOT NULL THEN 'in_combat'
      WHEN public.character_presence.status = 'idle' THEN 'idle'
      ELSE 'online'
    END,
    updated_at = now(),
    last_seen_at = now();

  SELECT jsonb_build_object(
    'character', jsonb_build_object(
      'id', hero.id,
      'name', hero.name,
      'level', hero.level,
      'class_id', hero.class_id
    ),
    'location', jsonb_build_object(
      'id', location_row.id,
      'name', location_row.name,
      'kind', location_row.kind,
      'description', location_row.description,
      'map_x', location_row.map_x,
      'map_y', location_row.map_y,
      'safe', location_row.safe
    ),
    'position', (
      SELECT jsonb_build_object('x', rp.x, 'y', rp.y)
        FROM public.character_room_positions rp
       WHERE rp.character_id = p_character_id
    ),
    'local_channel', jsonb_build_object(
      'id', local_channel.id,
      'name', local_channel.name,
      'type', local_channel.type,
      'location_id', local_channel.location_id
    ),
    'global_channel', jsonb_build_object(
      'id', global_channel.id,
      'name', global_channel.name,
      'type', global_channel.type,
      'location_id', global_channel.location_id
    ),
    'local_messages', COALESCE((
      SELECT jsonb_agg(message_payload ORDER BY created_at, id)
        FROM (
          SELECT m.id, m.created_at, jsonb_build_object(
            'id', m.id,
            'channel_id', m.channel_id,
            'character_id', m.character_id,
            'character_name', sender.name,
            'content', m.content,
            'created_at', m.created_at
          ) AS message_payload
            FROM public.chat_messages m
            JOIN public.characters sender ON sender.id = m.character_id
           WHERE m.channel_id = local_channel.id
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT safe_limit
        ) recent
    ), '[]'::jsonb),
    'global_messages', COALESCE((
      SELECT jsonb_agg(message_payload ORDER BY created_at, id)
        FROM (
          SELECT m.id, m.created_at, jsonb_build_object(
            'id', m.id,
            'channel_id', m.channel_id,
            'character_id', m.character_id,
            'character_name', sender.name,
            'content', m.content,
            'created_at', m.created_at
          ) AS message_payload
            FROM public.chat_messages m
            JOIN public.characters sender ON sender.id = m.character_id
           WHERE m.channel_id = global_channel.id
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT safe_limit
        ) recent
    ), '[]'::jsonb),
    'present', COALESCE((
      SELECT jsonb_agg(present_payload ORDER BY is_self DESC, character_name)
        FROM (
          SELECT
            c.name AS character_name,
            c.id = p_character_id AS is_self,
            jsonb_build_object(
              'character_id', c.id,
              'character_name', c.name,
              'level', c.level,
              'class_id', c.class_id,
              'status', CASE
                WHEN EXISTS (
                  SELECT 1
                    FROM public.combats cb
                    JOIN public.combat_participants cp ON cp.combat_id = cb.id
                   WHERE cb.status = 'active' AND cp.character_id = c.id
                ) THEN 'in_combat'
                WHEN p.character_id IS NULL
                  OR p.status = 'offline'
                  OR p.last_seen_at < now() - interval '45 seconds'
                  THEN 'offline'
                WHEN p.status = 'idle' THEN 'idle'
                ELSE 'online'
              END,
              'x', COALESCE(rp.x, public.eldoria_default_room_x(c.id)),
              'y', COALESCE(rp.y, public.eldoria_default_room_y(c.id)),
              'last_seen_at', p.last_seen_at,
              'is_self', c.id = p_character_id
            ) AS present_payload
            FROM public.character_locations cl
            JOIN public.characters c ON c.id = cl.character_id
            LEFT JOIN public.character_presence p
              ON p.character_id = c.id
             AND p.location_id = cl.location_id
            LEFT JOIN public.character_room_positions rp
              ON rp.character_id = c.id
             AND rp.location_id = cl.location_id
           WHERE cl.location_id = current_location_id
             AND (
               c.id = p_character_id
               OR (
                 p.character_id IS NOT NULL
                 AND p.status <> 'offline'
                 AND p.last_seen_at >= now() - interval '45 seconds'
               )
             )
        ) present_rows
    ), '[]'::jsonb),
    'online', COALESCE((
      SELECT jsonb_agg(online_payload ORDER BY is_self DESC, character_name)
        FROM (
          SELECT
            c.name AS character_name,
            c.id = p_character_id AS is_self,
            jsonb_build_object(
              'character_id', c.id,
              'character_name', c.name,
              'level', c.level,
              'class_id', c.class_id,
              'location_id', cl.location_id,
              'location_name', loc.name,
              'status', CASE
                WHEN EXISTS (
                  SELECT 1
                    FROM public.combats cb
                    JOIN public.combat_participants cp ON cp.combat_id = cb.id
                   WHERE cb.status = 'active' AND cp.character_id = c.id
                ) THEN 'in_combat'
                WHEN p.status = 'idle' THEN 'idle'
                ELSE 'online'
              END,
              'is_self', c.id = p_character_id
            ) AS online_payload
            FROM public.character_presence p
            JOIN public.characters c ON c.id = p.character_id
            LEFT JOIN public.character_locations cl
              ON cl.character_id = c.id
            LEFT JOIN public.locations loc ON loc.id = cl.location_id
           WHERE p.status <> 'offline'
             AND p.last_seen_at >= now() - interval '45 seconds'
           ORDER BY c.id = p_character_id DESC, c.name
           LIMIT 100
        ) online_rows
    ), '[]'::jsonb),
    'server_time', now()
  ) INTO payload;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_room_state(uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_room_state(uuid, integer)
  TO authenticated;

-- 4. Mover o próprio token (persistido e validado) ---------------------------
CREATE OR REPLACE FUNCTION public.move_room_token(
  p_character_id uuid,
  p_x numeric,
  p_y numeric
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  current_location_id text;
  position_row public.character_room_positions;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_x IS NULL OR p_y IS NULL
     OR p_x < 0 OR p_x > 100 OR p_y < 0 OR p_y > 100 THEN
    RAISE EXCEPTION 'Posição fora do mapa';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT location_id INTO current_location_id
    FROM public.character_locations
   WHERE character_id = p_character_id
   FOR UPDATE;
  IF current_location_id IS NULL THEN
    RAISE EXCEPTION 'Local atual desconhecido';
  END IF;

  INSERT INTO public.character_room_positions(character_id, location_id, x, y)
  VALUES (p_character_id, current_location_id, round(p_x, 2), round(p_y, 2))
  ON CONFLICT (character_id) DO UPDATE SET
    location_id = EXCLUDED.location_id,
    x = EXCLUDED.x,
    y = EXCLUDED.y,
    updated_at = now()
  RETURNING * INTO position_row;

  UPDATE public.character_presence
     SET last_seen_at = now(), updated_at = now()
   WHERE character_id = p_character_id;

  RETURN jsonb_build_object(
    'character_id', position_row.character_id,
    'location_id', position_row.location_id,
    'x', position_row.x,
    'y', position_row.y,
    'updated_at', position_row.updated_at
  );
END; $$;
REVOKE ALL ON FUNCTION public.move_room_token(uuid, numeric, numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_room_token(uuid, numeric, numeric)
  TO authenticated;

-- 5. Realtime das posições (polling continua como fallback honesto) ---------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'character_room_positions'
    ) THEN
      ALTER PUBLICATION supabase_realtime
        ADD TABLE public.character_room_positions;
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
