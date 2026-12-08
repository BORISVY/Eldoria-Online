-- Eldoria — Consolidação de chat local e presença
-- Aplicar DEPOIS de 0002 (mundo), 0004/0007 (combate) e 0006 (presença),
-- pelo Lovable/SQL editor. Não editar drizzle/ nem supabase/migrations/ à mão.
-- Idempotente e transacional: pode ser executado mais de uma vez.
--
-- O canal local é único por localização e descoberto/criado/entrado apenas
-- pela RPC join_local_chat. O cliente nunca informa localização, status de
-- combate ou identidade de outro personagem como autoridade.

BEGIN;

LOCK TABLE public.chat_channels, public.chat_channel_members,
  public.chat_messages, public.character_presence IN EXCLUSIVE MODE;

-- 1. Canal local único por localização ------------------------------------
ALTER TABLE public.chat_channels
  ADD COLUMN IF NOT EXISTS location_id text
    REFERENCES public.locations(id) ON DELETE CASCADE;

ALTER TABLE public.chat_channels
  DROP CONSTRAINT IF EXISTS chat_channels_type_check;
ALTER TABLE public.chat_channels
  ADD CONSTRAINT chat_channels_type_check
  CHECK (type IN ('private', 'group', 'combat', 'location'));

ALTER TABLE public.chat_channels
  DROP CONSTRAINT IF EXISTS chat_channels_location_consistency;
ALTER TABLE public.chat_channels
  ADD CONSTRAINT chat_channels_location_consistency
  CHECK (
    (type = 'location' AND location_id IS NOT NULL)
    OR (type <> 'location' AND location_id IS NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS chat_channels_one_location_channel
  ON public.chat_channels(location_id)
  WHERE type = 'location';
CREATE INDEX IF NOT EXISTS chat_messages_character_recent
  ON public.chat_messages(character_id, created_at DESC);

-- 2. Heartbeat explícito ----------------------------------------------------
ALTER TABLE public.character_presence
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
UPDATE public.character_presence
   SET last_seen_at = COALESCE(last_seen_at, updated_at, now());
ALTER TABLE public.character_presence
  ALTER COLUMN last_seen_at SET DEFAULT now(),
  ALTER COLUMN last_seen_at SET NOT NULL;
CREATE INDEX IF NOT EXISTS character_presence_location_seen
  ON public.character_presence(location_id, last_seen_at DESC);

-- 3. Helper de membresia para RLS (evita recursão entre policies) ----------
-- Para canais locais, membresia antiga não basta: um personagem do usuário
-- precisa continuar fisicamente na localização do canal.
CREATE OR REPLACE FUNCTION public.chat_channel_member_for_current_user(
  p_channel_id uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.chat_channels ch
      JOIN public.chat_channel_members m ON m.channel_id = ch.id
      JOIN public.characters c ON c.id = m.character_id
      LEFT JOIN public.character_locations cl ON cl.character_id = c.id
     WHERE ch.id = p_channel_id
       AND c.owner_id = auth.uid()
       AND (ch.type <> 'location' OR cl.location_id = ch.location_id)
  );
$$;
REVOKE ALL ON FUNCTION public.chat_channel_member_for_current_user(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_channel_member_for_current_user(uuid)
  TO authenticated;

-- 4. RLS: leitura só de participantes; escrita direta revogada -------------
ALTER TABLE public.chat_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_presence ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.chat_channels, public.chat_channel_members,
  public.chat_messages, public.character_presence TO authenticated;
GRANT ALL ON public.chat_channels, public.chat_channel_members,
  public.chat_messages, public.character_presence TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_channels,
  public.chat_channel_members, public.chat_messages,
  public.character_presence FROM authenticated, anon;

DROP POLICY IF EXISTS chat_channels_read ON public.chat_channels;
CREATE POLICY chat_channels_read ON public.chat_channels
  FOR SELECT TO authenticated
  USING (public.chat_channel_member_for_current_user(id));

DROP POLICY IF EXISTS chat_channel_members_read ON public.chat_channel_members;
CREATE POLICY chat_channel_members_read ON public.chat_channel_members
  FOR SELECT TO authenticated
  USING (public.chat_channel_member_for_current_user(channel_id));

DROP POLICY IF EXISTS chat_messages_read ON public.chat_messages;
CREATE POLICY chat_messages_read ON public.chat_messages
  FOR SELECT TO authenticated
  USING (public.chat_channel_member_for_current_user(channel_id));

-- Presença não é mais pública para qualquer autenticado: só personagens
-- próprios ou presença recente de quem está no mesmo local real.
DROP POLICY IF EXISTS character_presence_read ON public.character_presence;
CREATE POLICY character_presence_read ON public.character_presence
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
       WHERE c.id = character_presence.character_id
         AND c.owner_id = auth.uid()
    )
    OR (
      character_presence.status <> 'offline'
      AND character_presence.last_seen_at >= now() - interval '45 seconds'
      AND EXISTS (
        SELECT 1
          FROM public.character_locations mine
          JOIN public.characters c ON c.id = mine.character_id
         WHERE c.owner_id = auth.uid()
           AND mine.location_id = character_presence.location_id
      )
    )
  );
DROP POLICY IF EXISTS character_presence_write ON public.character_presence;

-- 5. Entrar no canal local + heartbeat + estado inicial --------------------
CREATE OR REPLACE FUNCTION public.join_local_chat(
  p_character_id uuid,
  p_limit integer DEFAULT 50
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  current_location_id text;
  location_row public.locations;
  channel_row public.chat_channels;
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

  -- Serializa descoberta/criação do canal desta localização.
  PERFORM pg_advisory_xact_lock(
    hashtext('eldoria-local-chat:' || current_location_id)
  );

  SELECT * INTO channel_row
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
    RETURNING * INTO channel_row;
  END IF;

  -- Ao entrar no canal do local atual, sai dos canais locais anteriores.
  DELETE FROM public.chat_channel_members m
   USING public.chat_channels old_channel
   WHERE m.channel_id = old_channel.id
     AND m.character_id = p_character_id
     AND old_channel.type = 'location'
     AND old_channel.id <> channel_row.id;

  INSERT INTO public.chat_channel_members(channel_id, character_id)
  VALUES (channel_row.id, p_character_id)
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
      'name', location_row.name
    ),
    'channel', jsonb_build_object(
      'id', channel_row.id,
      'name', channel_row.name,
      'type', channel_row.type,
      'location_id', channel_row.location_id
    ),
    'messages', COALESCE((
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
           WHERE m.channel_id = channel_row.id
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
              'last_seen_at', p.last_seen_at,
              'is_self', c.id = p_character_id
            ) AS present_payload
            FROM public.character_locations cl
            JOIN public.characters c ON c.id = cl.character_id
            LEFT JOIN public.character_presence p
              ON p.character_id = c.id
             AND p.location_id = cl.location_id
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
    'server_time', now()
  ) INTO payload;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.join_local_chat(uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_local_chat(uuid, integer)
  TO authenticated;

-- 6. Histórico validado (dono + membresia + local atual) -------------------
CREATE OR REPLACE FUNCTION public.get_chat_messages(
  p_channel_id uuid,
  p_character_id uuid,
  p_limit integer DEFAULT 50
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  safe_limit integer := LEAST(100, GREATEST(1, COALESCE(p_limit, 50)));
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.characters c
      JOIN public.chat_channel_members m
        ON m.character_id = c.id AND m.channel_id = p_channel_id
      JOIN public.chat_channels ch ON ch.id = m.channel_id
      LEFT JOIN public.character_locations cl ON cl.character_id = c.id
     WHERE c.id = p_character_id
       AND c.owner_id = uid
       AND (ch.type <> 'location' OR cl.location_id = ch.location_id)
  ) THEN
    RAISE EXCEPTION 'Você não é membro deste canal';
  END IF;

  SELECT COALESCE(jsonb_agg(message_payload ORDER BY created_at, id), '[]'::jsonb)
    INTO payload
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
       WHERE m.channel_id = p_channel_id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT safe_limit
    ) recent;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_chat_messages(uuid, uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chat_messages(uuid, uuid, integer)
  TO authenticated;

-- 7. Envio validado; retorno passa a incluir o nome do personagem ----------
DROP FUNCTION IF EXISTS public.send_chat_message(uuid, uuid, text);
CREATE FUNCTION public.send_chat_message(
  p_channel_id uuid,
  p_character_id uuid,
  p_content text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  channel_row public.chat_channels;
  current_location_id text;
  active_combat_id uuid;
  clean_content text := btrim(COALESCE(p_content, ''));
  message_row public.chat_messages;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF char_length(clean_content) < 1 OR char_length(clean_content) > 500 THEN
    RAISE EXCEPTION 'A mensagem deve ter entre 1 e 500 caracteres';
  END IF;

  SELECT * INTO hero
    FROM public.characters
   WHERE id = p_character_id AND owner_id = uid
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT * INTO channel_row
    FROM public.chat_channels WHERE id = p_channel_id;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.chat_channel_members m
     WHERE m.channel_id = p_channel_id
       AND m.character_id = p_character_id
  ) THEN
    RAISE EXCEPTION 'Você não é membro deste canal';
  END IF;

  SELECT location_id INTO current_location_id
    FROM public.character_locations
   WHERE character_id = p_character_id;
  IF channel_row.type = 'location'
     AND current_location_id IS DISTINCT FROM channel_row.location_id THEN
    RAISE EXCEPTION 'Você não está mais neste local';
  END IF;

  -- Anti-spam simples e serializado por personagem.
  PERFORM pg_advisory_xact_lock(
    hashtext('eldoria-chat-send:' || p_character_id::text)
  );
  IF (
    SELECT count(*) FROM public.chat_messages m
     WHERE m.character_id = p_character_id
       AND m.created_at >= now() - interval '1 minute'
  ) >= 20 THEN
    RAISE EXCEPTION 'Muitas mensagens em pouco tempo; aguarde um instante';
  END IF;

  INSERT INTO public.chat_messages(channel_id, character_id, content)
  VALUES (p_channel_id, p_character_id, clean_content)
  RETURNING * INTO message_row;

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

  RETURN jsonb_build_object(
    'id', message_row.id,
    'channel_id', message_row.channel_id,
    'character_id', message_row.character_id,
    'character_name', hero.name,
    'content', message_row.content,
    'created_at', message_row.created_at
  );
END; $$;
REVOKE ALL ON FUNCTION public.send_chat_message(uuid, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message(uuid, uuid, text)
  TO authenticated;

-- 8. Presença derivada no backend (compatível com a assinatura antiga) -----
-- p_location_id e p_combat_id são aceitos por compatibilidade, mas ignorados:
-- localização e combate vêm das tabelas autoritativas.
CREATE OR REPLACE FUNCTION public.update_character_presence(
  p_character_id uuid,
  p_location_id text,
  p_combat_id uuid,
  p_status text
) RETURNS public.character_presence
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  current_location_id text;
  active_combat_id uuid;
  desired_status text;
  presence_row public.character_presence;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_status NOT IN ('online', 'idle', 'offline', 'in_combat') THEN
    RAISE EXCEPTION 'Status inválido';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT location_id INTO current_location_id
    FROM public.character_locations
   WHERE character_id = p_character_id;

  SELECT cb.id INTO active_combat_id
    FROM public.combats cb
    JOIN public.combat_participants cp ON cp.combat_id = cb.id
   WHERE cb.status = 'active' AND cp.character_id = p_character_id
   ORDER BY cb.started_at, cb.id
   LIMIT 1;

  desired_status := CASE
    WHEN p_status = 'offline' THEN 'offline'
    WHEN active_combat_id IS NOT NULL THEN 'in_combat'
    WHEN p_status = 'idle' THEN 'idle'
    ELSE 'online'
  END;

  INSERT INTO public.character_presence(
    character_id, location_id, combat_id, status, updated_at, last_seen_at
  ) VALUES (
    p_character_id,
    current_location_id,
    active_combat_id,
    desired_status,
    now(),
    now()
  )
  ON CONFLICT (character_id) DO UPDATE SET
    location_id = EXCLUDED.location_id,
    combat_id = EXCLUDED.combat_id,
    status = EXCLUDED.status,
    updated_at = now(),
    last_seen_at = now()
  RETURNING * INTO presence_row;

  RETURN presence_row;
END; $$;
REVOKE ALL ON FUNCTION public.update_character_presence(uuid, text, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_character_presence(uuid, text, uuid, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_local_chat(
  p_character_id uuid
) RETURNS public.character_presence
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  current_location_id text;
  active_combat_id uuid;
  presence_row public.character_presence;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT location_id INTO current_location_id
    FROM public.character_locations
   WHERE character_id = p_character_id;
  SELECT cb.id INTO active_combat_id
    FROM public.combats cb
    JOIN public.combat_participants cp ON cp.combat_id = cb.id
   WHERE cb.status = 'active' AND cp.character_id = p_character_id
   ORDER BY cb.started_at, cb.id
   LIMIT 1;

  INSERT INTO public.character_presence(
    character_id, location_id, combat_id, status, updated_at, last_seen_at
  ) VALUES (
    p_character_id, current_location_id, active_combat_id,
    'offline', now(), now()
  )
  ON CONFLICT (character_id) DO UPDATE SET
    location_id = EXCLUDED.location_id,
    combat_id = EXCLUDED.combat_id,
    status = 'offline',
    updated_at = now(),
    last_seen_at = now()
  RETURNING * INTO presence_row;

  RETURN presence_row;
END; $$;
REVOKE ALL ON FUNCTION public.leave_local_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_local_chat(uuid) TO authenticated;

-- 9. Realtime (se a publicação padrão do Supabase existir) ------------------
-- A entrega continua protegida pelas policies acima. Se esta publicação não
-- existir no projeto, o frontend usa polling curto e não finge tempo real.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'chat_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'character_presence'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.character_presence;
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
