-- Eldoria — Fase 08: Presença em tempo real
-- Schema: canais privados de chat, presença ao vivo de personagens e notificações de combate.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar drizzle/ e supabase/migrations/ à mão).
-- Este arquivo é idempotente: pode ser executado mais de uma vez com segurança.

-- 1. Canais privados de chat ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  type text NOT NULL DEFAULT 'private' CHECK (type IN ('private','group','combat')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.characters(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS chat_channels_type ON public.chat_channels(type);
CREATE INDEX IF NOT EXISTS chat_channels_created_by ON public.chat_channels(created_by);

ALTER TABLE public.chat_channels ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_channels TO authenticated;
GRANT ALL ON public.chat_channels TO service_role;

DROP POLICY IF EXISTS chat_channels_read ON public.chat_channels;
CREATE POLICY chat_channels_read ON public.chat_channels FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_channel_members ccm
      WHERE ccm.channel_id = chat_channels.id
        AND EXISTS (
          SELECT 1 FROM public.characters c WHERE c.id = ccm.character_id AND c.owner_id = auth.uid()
        )
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_channels FROM authenticated, anon;

-- 2. Membros de canais ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_channel_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, character_id)
);
CREATE INDEX IF NOT EXISTS chat_channel_members_channel ON public.chat_channel_members(channel_id);
CREATE INDEX IF NOT EXISTS chat_channel_members_character ON public.chat_channel_members(character_id);

ALTER TABLE public.chat_channel_members ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_channel_members TO authenticated;
GRANT ALL ON public.chat_channel_members TO service_role;

DROP POLICY IF EXISTS chat_channel_members_read ON public.chat_channel_members;
CREATE POLICY chat_channel_members_read ON public.chat_channel_members FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_channel_members FROM authenticated, anon;

-- 3. Mensagens de chat ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_channel ON public.chat_messages(channel_id, created_at DESC);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

DROP POLICY IF EXISTS chat_messages_read ON public.chat_messages;
CREATE POLICY chat_messages_read ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_channel_members ccm
      WHERE ccm.channel_id = chat_messages.channel_id
        AND EXISTS (
          SELECT 1 FROM public.characters c WHERE c.id = ccm.character_id AND c.owner_id = auth.uid()
        )
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_messages FROM authenticated, anon;

-- 4. Presença ao vivo de personagens --------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_presence (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  location_id text REFERENCES public.locations(id),
  combat_id uuid REFERENCES public.combats(id),
  status text NOT NULL DEFAULT 'online' CHECK (status IN ('online','idle','offline','in_combat')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.character_presence ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_presence TO authenticated;
GRANT ALL ON public.character_presence TO service_role;

DROP POLICY IF EXISTS character_presence_read ON public.character_presence;
CREATE POLICY character_presence_read ON public.character_presence FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS character_presence_write ON public.character_presence;
CREATE POLICY character_presence_write ON public.character_presence FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_presence.character_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_presence.character_id AND c.owner_id = auth.uid())
  );

-- 5. Notificações de combate ----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('combat_started','turn_changed','combat_ended','damage_dealt','heal_applied','fled')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_notifications_combat ON public.combat_notifications(combat_id, created_at DESC);
CREATE INDEX IF NOT EXISTS combat_notifications_character ON public.combat_notifications(character_id);

ALTER TABLE public.combat_notifications ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_notifications TO authenticated;
GRANT ALL ON public.combat_notifications TO service_role;

DROP POLICY IF EXISTS combat_notifications_read ON public.combat_notifications;
CREATE POLICY combat_notifications_read ON public.combat_notifications FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combat_notifications.combat_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_notifications FROM authenticated, anon;

-- 6. Operações transacionais ----------------------------------------------------------

-- Envia uma mensagem em um canal de chat (apenas membros do canal).
CREATE OR REPLACE FUNCTION public.send_chat_message(
  p_channel_id uuid,
  p_character_id uuid,
  p_content text
) RETURNS public.chat_messages
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  message_row public.chat_messages;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O remetente deve pertencer à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  -- O remetente deve ser membro do canal.
  IF NOT EXISTS (
    SELECT 1 FROM public.chat_channel_members ccm
    WHERE ccm.channel_id = p_channel_id AND ccm.character_id = p_character_id
  ) THEN
    RAISE EXCEPTION 'Você não é membro deste canal.';
  END IF;

  INSERT INTO public.chat_messages(channel_id, character_id, content)
  VALUES (p_channel_id, p_character_id, p_content)
  RETURNING * INTO message_row;

  RETURN message_row;
END; $$;
REVOKE ALL ON FUNCTION public.send_chat_message(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message(uuid, uuid, text) TO authenticated;

-- Atualiza a presença de um personagem (chamado quando entra/sai/muda de local).
CREATE OR REPLACE FUNCTION public.update_character_presence(
  p_character_id uuid,
  p_location_id text,
  p_combat_id uuid,
  p_status text
) RETURNS public.character_presence
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  presence_row public.character_presence;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O personagem deve pertencer à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  INSERT INTO public.character_presence(character_id, location_id, combat_id, status, updated_at)
  VALUES (p_character_id, p_location_id, p_combat_id, p_status, now())
  ON CONFLICT (character_id)
  DO UPDATE SET
    location_id = EXCLUDED.location_id,
    combat_id = EXCLUDED.combat_id,
    status = EXCLUDED.status,
    updated_at = now()
  RETURNING * INTO presence_row;

  RETURN presence_row;
END; $$;
REVOKE ALL ON FUNCTION public.update_character_presence(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_character_presence(uuid, text, uuid, text) TO authenticated;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';
