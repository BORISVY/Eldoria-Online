-- Eldoria — Campanhas independentes com mestre humano
-- Aplicar DEPOIS de 0002–0010, pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão.
-- Idempotente e transacional: pode ser executado mais de uma vez.
--
-- Contrato desta etapa:
-- - somente campanhas independentes, narrativas e auditáveis;
-- - nenhum evento altera personagens, mundo, economia ou combate oficial;
-- - integração futura exigirá proposta de evento, permissão, validação do
--   backend e auditoria antes de qualquer efeito global (não implementado);
-- - sem IA, mestre híbrido ou Lovable AI.

BEGIN;

-- 1. Modelo ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  campaign_type text NOT NULL DEFAULT 'independent'
    CHECK (campaign_type = 'independent'),
  visibility text NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'active', 'paused', 'completed')),
  join_policy text NOT NULL DEFAULT 'approval'
    CHECK (join_policy IN ('approval', 'open')),
  max_players integer NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 12),
  rules_version integer NOT NULL DEFAULT 1 CHECK (rules_version = 1),
  rules jsonb NOT NULL DEFAULT '{"version":1,"allow_player_actions":true}'::jsonb
    CHECK (
      jsonb_typeof(rules) = 'object'
      AND rules ->> 'version' = '1'
      AND (
        NOT (rules ? 'allow_player_actions')
        OR jsonb_typeof(rules -> 'allow_player_actions') = 'boolean'
      )
    ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (visibility = 'public' OR join_policy = 'approval')
);

CREATE TABLE IF NOT EXISTS public.campaign_members (
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('master', 'player')),
  status text NOT NULL
    CHECK (status IN ('invited', 'pending', 'active', 'left', 'declined', 'removed')),
  invited_by_character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, character_id)
);

CREATE TABLE IF NOT EXISTS public.campaign_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence bigint GENERATED ALWAYS AS IDENTITY,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  actor_character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('system', 'narration', 'action')),
  title text CHECK (title IS NULL OR char_length(btrim(title)) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 4000),
  metadata jsonb NOT NULL DEFAULT
    '{"scope":"campaign_only","integration_status":"not_applied"}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sequence)
);

CREATE UNIQUE INDEX IF NOT EXISTS campaigns_one_master
  ON public.campaign_members(campaign_id)
  WHERE role = 'master';
CREATE INDEX IF NOT EXISTS campaigns_public_open
  ON public.campaigns(status, created_at DESC)
  WHERE visibility = 'public';
CREATE INDEX IF NOT EXISTS campaign_members_character_status
  ON public.campaign_members(character_id, status);
CREATE INDEX IF NOT EXISTS campaign_members_campaign_status
  ON public.campaign_members(campaign_id, status);
CREATE INDEX IF NOT EXISTS campaign_events_campaign_sequence
  ON public.campaign_events(campaign_id, sequence);
CREATE INDEX IF NOT EXISTS campaign_events_actor_recent
  ON public.campaign_events(actor_character_id, created_at DESC);

-- Eventos são append-only também para service_role: correções futuras devem
-- ser novos eventos, nunca reescrita do histórico.
CREATE OR REPLACE FUNCTION public.prevent_campaign_event_mutation()
RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Eventos de campanha são append-only';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_campaign_event_mutation()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS campaign_events_append_only ON public.campaign_events;
CREATE TRIGGER campaign_events_append_only
  BEFORE UPDATE OR DELETE ON public.campaign_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_campaign_event_mutation();

-- 2. Helpers de RLS (SECURITY DEFINER evita recursão entre policies) -------
CREATE OR REPLACE FUNCTION public.campaign_active_member_for_current_user(
  p_campaign_id uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.status = 'active'
       AND c.owner_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.campaign_active_member_for_current_user(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campaign_active_member_for_current_user(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.campaign_visible_for_current_user(
  p_campaign_id uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.campaigns campaign
     WHERE campaign.id = p_campaign_id
       AND (
         campaign.visibility = 'public'
         OR EXISTS (
           SELECT 1
             FROM public.campaign_members m
             JOIN public.characters c ON c.id = m.character_id
            WHERE m.campaign_id = campaign.id
              AND m.status IN ('invited', 'pending', 'active')
              AND c.owner_id = auth.uid()
         )
       )
  );
$$;
REVOKE ALL ON FUNCTION public.campaign_visible_for_current_user(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campaign_visible_for_current_user(uuid)
  TO authenticated;

-- 3. RLS: leitura mínima; escrita direta revogada --------------------------
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.campaigns, public.campaign_members,
  public.campaign_events TO authenticated;
GRANT ALL ON public.campaigns, public.campaign_members,
  public.campaign_events TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.campaigns,
  public.campaign_members, public.campaign_events
  FROM authenticated, anon;

DROP POLICY IF EXISTS campaigns_read ON public.campaigns;
CREATE POLICY campaigns_read ON public.campaigns
  FOR SELECT TO authenticated
  USING (public.campaign_visible_for_current_user(id));

DROP POLICY IF EXISTS campaign_members_read ON public.campaign_members;
CREATE POLICY campaign_members_read ON public.campaign_members
  FOR SELECT TO authenticated
  USING (
    public.campaign_active_member_for_current_user(campaign_id)
    OR EXISTS (
      SELECT 1 FROM public.characters c
       WHERE c.id = campaign_members.character_id
         AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS campaign_events_read ON public.campaign_events;
CREATE POLICY campaign_events_read ON public.campaign_events
  FOR SELECT TO authenticated
  USING (public.campaign_active_member_for_current_user(campaign_id));

-- 4. Payloads internos (não executáveis diretamente pelo cliente) ----------
CREATE OR REPLACE FUNCTION public.campaign_summary_json(
  p_campaign_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', campaign.id,
    'master_character_id', campaign.master_character_id,
    'master_name', master.name,
    'title', campaign.title,
    'description', campaign.description,
    'campaign_type', campaign.campaign_type,
    'visibility', campaign.visibility,
    'status', campaign.status,
    'join_policy', campaign.join_policy,
    'max_players', campaign.max_players,
    'rules_version', campaign.rules_version,
    'rules', campaign.rules,
    'active_member_count', (
      SELECT count(*)::integer FROM public.campaign_members m
       WHERE m.campaign_id = campaign.id AND m.status = 'active'
    ),
    'pending_member_count', CASE
      WHEN mine.role = 'master' AND mine.status = 'active' THEN (
        SELECT count(*)::integer FROM public.campaign_members m
         WHERE m.campaign_id = campaign.id AND m.status = 'pending'
      )
      ELSE 0
    END,
    'my_role', mine.role,
    'my_status', mine.status,
    'created_at', campaign.created_at,
    'updated_at', campaign.updated_at
  )
    FROM public.campaigns campaign
    JOIN public.characters master ON master.id = campaign.master_character_id
    LEFT JOIN public.campaign_members mine
      ON mine.campaign_id = campaign.id
     AND mine.character_id = p_character_id
   WHERE campaign.id = p_campaign_id;
$$;
REVOKE ALL ON FUNCTION public.campaign_summary_json(uuid, uuid)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.campaign_detail_json(
  p_campaign_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mine public.campaign_members;
  is_active boolean;
  is_master boolean;
BEGIN
  SELECT * INTO mine
    FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  is_active := FOUND AND mine.status = 'active';
  is_master := is_active AND mine.role = 'master';

  RETURN jsonb_build_object(
    'campaign', public.campaign_summary_json(p_campaign_id, p_character_id),
    'members', CASE WHEN is_active THEN COALESCE((
      SELECT jsonb_agg(member_payload ORDER BY
        CASE role WHEN 'master' THEN 0 ELSE 1 END, character_name)
        FROM (
          SELECT m.role, c.name AS character_name, jsonb_build_object(
            'character_id', m.character_id,
            'character_name', c.name,
            'class_id', c.class_id,
            'level', c.level,
            'role', m.role,
            'status', m.status,
            'joined_at', m.joined_at
          ) AS member_payload
            FROM public.campaign_members m
            JOIN public.characters c ON c.id = m.character_id
           WHERE m.campaign_id = p_campaign_id
             AND (
               m.status = 'active'
               OR (is_master AND m.status IN ('pending', 'invited'))
             )
        ) visible_members
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'events', CASE WHEN is_active THEN COALESCE((
      SELECT jsonb_agg(event_payload ORDER BY sequence)
        FROM (
          SELECT e.sequence, jsonb_build_object(
            'id', e.id,
            'sequence', e.sequence,
            'campaign_id', e.campaign_id,
            'actor_character_id', e.actor_character_id,
            'actor_name', actor.name,
            'event_type', e.event_type,
            'title', e.title,
            'content', e.content,
            'metadata', e.metadata,
            'created_at', e.created_at
          ) AS event_payload
            FROM public.campaign_events e
            JOIN public.characters actor ON actor.id = e.actor_character_id
           WHERE e.campaign_id = p_campaign_id
           ORDER BY e.sequence DESC
           LIMIT 100
        ) recent_events
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.campaign_detail_json(uuid, uuid)
  FROM PUBLIC, anon, authenticated;

-- 5. Criar e listar ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_campaign(
  p_character_id uuid,
  p_title text,
  p_description text DEFAULT '',
  p_visibility text DEFAULT 'private',
  p_join_policy text DEFAULT 'approval',
  p_max_players integer DEFAULT 8,
  p_rules jsonb DEFAULT '{"version":1,"allow_player_actions":true}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  campaign_row public.campaigns;
  clean_title text := btrim(COALESCE(p_title, ''));
  clean_description text := btrim(COALESCE(p_description, ''));
  safe_rules jsonb := COALESCE(
    p_rules, '{"version":1,"allow_player_actions":true}'::jsonb
  );
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  IF char_length(clean_title) NOT BETWEEN 3 AND 80 THEN
    RAISE EXCEPTION 'O título deve ter entre 3 e 80 caracteres';
  END IF;
  IF char_length(clean_description) > 1000 THEN
    RAISE EXCEPTION 'A descrição deve ter no máximo 1000 caracteres';
  END IF;
  IF p_visibility NOT IN ('private', 'public') THEN
    RAISE EXCEPTION 'Visibilidade inválida';
  END IF;
  IF p_join_policy NOT IN ('approval', 'open') THEN
    RAISE EXCEPTION 'Política de entrada inválida';
  END IF;
  IF p_visibility = 'private' AND p_join_policy <> 'approval' THEN
    RAISE EXCEPTION 'Campanha privada exige aprovação ou convite';
  END IF;
  IF COALESCE(p_max_players, 0) NOT BETWEEN 2 AND 12 THEN
    RAISE EXCEPTION 'O limite deve ficar entre 2 e 12 participantes';
  END IF;
  IF jsonb_typeof(safe_rules) <> 'object'
     OR safe_rules ->> 'version' <> '1'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(safe_rules) AS key
        WHERE key NOT IN ('version', 'allow_player_actions', 'tone')
     )
     OR (
       safe_rules ? 'allow_player_actions'
       AND jsonb_typeof(safe_rules -> 'allow_player_actions') <> 'boolean'
     )
     OR (
       safe_rules ? 'tone'
       AND (
         jsonb_typeof(safe_rules -> 'tone') <> 'string'
         OR char_length(safe_rules ->> 'tone') > 80
       )
     ) THEN
    RAISE EXCEPTION 'Regras de campanha inválidas';
  END IF;

  INSERT INTO public.campaigns(
    master_character_id, title, description, visibility, join_policy,
    max_players, rules
  ) VALUES (
    p_character_id, clean_title, clean_description, p_visibility,
    p_join_policy, p_max_players, safe_rules
  ) RETURNING * INTO campaign_row;

  INSERT INTO public.campaign_members(
    campaign_id, character_id, role, status, joined_at
  ) VALUES (campaign_row.id, p_character_id, 'master', 'active', now());

  INSERT INTO public.campaign_events(
    campaign_id, actor_character_id, event_type, title, content
  ) VALUES (
    campaign_row.id, p_character_id, 'system', 'Campanha criada',
    hero.name || ' abriu esta campanha independente como mestre humano.'
  );

  RETURN public.campaign_detail_json(campaign_row.id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.create_campaign(uuid, text, text, text, text, integer, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_campaign(uuid, text, text, text, text, integer, jsonb)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.list_campaigns(
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters
     WHERE id = p_character_id AND owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  RETURN jsonb_build_object(
    'mine', COALESCE((
      SELECT jsonb_agg(
        public.campaign_summary_json(campaign.id, p_character_id)
        ORDER BY campaign.updated_at DESC
      )
        FROM public.campaigns campaign
        JOIN public.campaign_members mine
          ON mine.campaign_id = campaign.id
         AND mine.character_id = p_character_id
         AND mine.status IN ('invited', 'pending', 'active')
    ), '[]'::jsonb),
    'public_open', COALESCE((
      SELECT jsonb_agg(
        public.campaign_summary_json(campaign.id, p_character_id)
        ORDER BY campaign.created_at DESC
      )
        FROM public.campaigns campaign
        LEFT JOIN public.campaign_members mine
          ON mine.campaign_id = campaign.id
         AND mine.character_id = p_character_id
       WHERE campaign.visibility = 'public'
         AND campaign.status IN ('open', 'active')
         AND (
           mine.character_id IS NULL
           OR mine.status IN ('left', 'declined')
         )
    ), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.list_campaigns(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_campaigns(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_campaign(
  p_campaign_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  campaign_row public.campaigns;
  mine public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters
     WHERE id = p_character_id AND owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO campaign_row FROM public.campaigns WHERE id = p_campaign_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  SELECT * INTO mine FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  IF campaign_row.visibility <> 'public'
     AND (mine.character_id IS NULL OR mine.status NOT IN ('invited', 'pending', 'active')) THEN
    RAISE EXCEPTION 'Campanha não encontrada';
  END IF;
  RETURN public.campaign_detail_json(p_campaign_id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.get_campaign(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_campaign(uuid, uuid) TO authenticated;

-- 6. Entrada, convites e membresia -----------------------------------------
CREATE OR REPLACE FUNCTION public.request_join_campaign(
  p_campaign_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  campaign_row public.campaigns;
  mine public.campaign_members;
  next_status text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND OR campaign_row.visibility <> 'public' THEN
    RAISE EXCEPTION 'Campanha não encontrada';
  END IF;
  IF campaign_row.status NOT IN ('open', 'active') THEN
    RAISE EXCEPTION 'Esta campanha não está aceitando participantes';
  END IF;
  SELECT * INTO mine FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF mine.status = 'active' THEN
    RAISE EXCEPTION 'Você já participa desta campanha';
  ELSIF mine.status = 'pending' THEN
    RAISE EXCEPTION 'Seu pedido já aguarda aprovação';
  ELSIF mine.status = 'invited' THEN
    RAISE EXCEPTION 'Você já tem um convite para esta campanha';
  ELSIF mine.status = 'removed' THEN
    RAISE EXCEPTION 'O mestre precisa convidar você novamente';
  END IF;

  next_status := CASE WHEN campaign_row.join_policy = 'open'
    THEN 'active' ELSE 'pending' END;
  IF next_status = 'active' AND (
    SELECT count(*) FROM public.campaign_members
     WHERE campaign_id = p_campaign_id AND status = 'active'
  ) >= campaign_row.max_players THEN
    RAISE EXCEPTION 'Esta campanha já está cheia';
  END IF;

  INSERT INTO public.campaign_members(
    campaign_id, character_id, role, status, joined_at
  ) VALUES (
    p_campaign_id, p_character_id, 'player', next_status,
    CASE WHEN next_status = 'active' THEN now() ELSE NULL END
  )
  ON CONFLICT (campaign_id, character_id) DO UPDATE SET
    role = 'player',
    status = EXCLUDED.status,
    invited_by_character_id = NULL,
    joined_at = EXCLUDED.joined_at,
    updated_at = now();

  IF next_status = 'active' THEN
    INSERT INTO public.campaign_events(
      campaign_id, actor_character_id, event_type, content
    ) VALUES (
      p_campaign_id, p_character_id, 'system',
      hero.name || ' entrou na campanha.'
    );
  END IF;
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.request_join_campaign(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_join_campaign(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.search_campaign_invite_candidates(
  p_campaign_id uuid,
  p_master_character_id uuid,
  p_query text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  clean_query text := btrim(COALESCE(p_query, ''));
  pattern text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF char_length(clean_query) < 2 THEN
    RAISE EXCEPTION 'Digite pelo menos 2 letras do nome';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.character_id = p_master_character_id
       AND m.role = 'master' AND m.status = 'active'
       AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Somente o mestre pode convidar participantes';
  END IF;
  pattern := '%' || replace(replace(replace(
    clean_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN COALESCE((
    SELECT jsonb_agg(candidate ORDER BY character_name)
      FROM (
        SELECT c.name AS character_name, jsonb_build_object(
          'character_id', c.id,
          'character_name', c.name,
          'class_id', c.class_id,
          'level', c.level
        ) AS candidate
          FROM public.characters c
          LEFT JOIN public.campaign_members m
            ON m.campaign_id = p_campaign_id AND m.character_id = c.id
         WHERE c.id <> p_master_character_id
           AND c.name ILIKE pattern ESCAPE '\'
           AND (m.character_id IS NULL OR m.status IN ('left', 'declined', 'removed'))
         ORDER BY c.name
         LIMIT 10
      ) candidates
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.search_campaign_invite_candidates(uuid, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_campaign_invite_candidates(uuid, uuid, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.invite_campaign_member(
  p_campaign_id uuid,
  p_master_character_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  campaign_row public.campaigns;
  target public.characters;
  existing public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  IF campaign_row.status NOT IN ('open', 'active') THEN
    RAISE EXCEPTION 'Esta campanha não está aceitando participantes';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.character_id = p_master_character_id
       AND m.role = 'master' AND m.status = 'active'
       AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Somente o mestre pode convidar participantes';
  END IF;
  SELECT * INTO target FROM public.characters WHERE id = p_character_id;
  IF NOT FOUND OR p_character_id = p_master_character_id THEN
    RAISE EXCEPTION 'Personagem convidado inválido';
  END IF;
  SELECT * INTO existing FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF existing.status IN ('active', 'pending', 'invited') THEN
    RAISE EXCEPTION 'Este personagem já participa ou aguarda entrada';
  END IF;

  INSERT INTO public.campaign_members(
    campaign_id, character_id, role, status, invited_by_character_id
  ) VALUES (
    p_campaign_id, p_character_id, 'player', 'invited', p_master_character_id
  )
  ON CONFLICT (campaign_id, character_id) DO UPDATE SET
    role = 'player', status = 'invited',
    invited_by_character_id = EXCLUDED.invited_by_character_id,
    joined_at = NULL, updated_at = now();
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_master_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.invite_campaign_member(uuid, uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_campaign_member(uuid, uuid, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_campaign_invite(
  p_campaign_id uuid,
  p_character_id uuid,
  p_accept boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  campaign_row public.campaigns;
  mine public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  SELECT * INTO mine FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF mine.character_id IS NULL OR mine.status <> 'invited' THEN
    RAISE EXCEPTION 'Convite não encontrado';
  END IF;
  IF p_accept THEN
    IF campaign_row.status NOT IN ('open', 'active') THEN
      RAISE EXCEPTION 'Esta campanha não está aceitando participantes';
    END IF;
    IF (
      SELECT count(*) FROM public.campaign_members
       WHERE campaign_id = p_campaign_id AND status = 'active'
    ) >= campaign_row.max_players THEN
      RAISE EXCEPTION 'Esta campanha já está cheia';
    END IF;
    UPDATE public.campaign_members
       SET status = 'active', joined_at = now(), updated_at = now()
     WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
    INSERT INTO public.campaign_events(
      campaign_id, actor_character_id, event_type, content
    ) VALUES (
      p_campaign_id, p_character_id, 'system',
      hero.name || ' aceitou o convite e entrou na campanha.'
    );
  ELSE
    UPDATE public.campaign_members
       SET status = 'declined', updated_at = now()
     WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  END IF;
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.respond_campaign_invite(uuid, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_campaign_invite(uuid, uuid, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.review_campaign_member(
  p_campaign_id uuid,
  p_master_character_id uuid,
  p_character_id uuid,
  p_approve boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  campaign_row public.campaigns;
  target public.characters;
  member_row public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.character_id = p_master_character_id
       AND m.role = 'master' AND m.status = 'active'
       AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Somente o mestre pode revisar pedidos';
  END IF;
  SELECT * INTO target FROM public.characters WHERE id = p_character_id;
  SELECT * INTO member_row FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF target.id IS NULL OR member_row.character_id IS NULL
     OR member_row.role <> 'player' OR member_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Pedido de entrada não encontrado';
  END IF;
  IF p_approve THEN
    IF campaign_row.status NOT IN ('open', 'active') THEN
      RAISE EXCEPTION 'Esta campanha não está aceitando participantes';
    END IF;
    IF (
      SELECT count(*) FROM public.campaign_members
       WHERE campaign_id = p_campaign_id AND status = 'active'
    ) >= campaign_row.max_players THEN
      RAISE EXCEPTION 'Esta campanha já está cheia';
    END IF;
    UPDATE public.campaign_members
       SET status = 'active', joined_at = now(), updated_at = now()
     WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
    INSERT INTO public.campaign_events(
      campaign_id, actor_character_id, event_type, content
    ) VALUES (
      p_campaign_id, p_master_character_id, 'system',
      target.name || ' foi aprovado pelo mestre e entrou na campanha.'
    );
  ELSE
    UPDATE public.campaign_members
       SET status = 'declined', updated_at = now()
     WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  END IF;
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_master_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.review_campaign_member(uuid, uuid, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_campaign_member(uuid, uuid, uuid, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_campaign_member(
  p_campaign_id uuid,
  p_master_character_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  target public.characters;
  member_row public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  PERFORM 1 FROM public.campaigns WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.character_id = p_master_character_id
       AND m.role = 'master' AND m.status = 'active'
       AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Somente o mestre pode remover participantes';
  END IF;
  SELECT * INTO target FROM public.characters WHERE id = p_character_id;
  SELECT * INTO member_row FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF target.id IS NULL OR member_row.character_id IS NULL
     OR member_row.role <> 'player'
     OR member_row.status NOT IN ('active', 'pending', 'invited') THEN
    RAISE EXCEPTION 'Participante não encontrado';
  END IF;
  UPDATE public.campaign_members
     SET status = 'removed', updated_at = now()
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  IF member_row.status = 'active' THEN
    INSERT INTO public.campaign_events(
      campaign_id, actor_character_id, event_type, content
    ) VALUES (
      p_campaign_id, p_master_character_id, 'system',
      target.name || ' foi removido da campanha pelo mestre.'
    );
  END IF;
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_master_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.remove_campaign_member(uuid, uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_campaign_member(uuid, uuid, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_campaign(
  p_campaign_id uuid,
  p_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  mine public.campaign_members;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  PERFORM 1 FROM public.campaigns WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  SELECT * INTO mine FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id
   FOR UPDATE;
  IF mine.character_id IS NULL OR mine.status NOT IN ('active', 'pending', 'invited') THEN
    RAISE EXCEPTION 'Você não participa desta campanha';
  END IF;
  IF mine.role = 'master' THEN
    RAISE EXCEPTION 'O mestre deve concluir a campanha em vez de sair';
  END IF;
  UPDATE public.campaign_members
     SET status = 'left', updated_at = now()
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  IF mine.status = 'active' THEN
    INSERT INTO public.campaign_events(
      campaign_id, actor_character_id, event_type, content
    ) VALUES (
      p_campaign_id, p_character_id, 'system',
      hero.name || ' saiu da campanha.'
    );
  END IF;
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.leave_campaign(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_campaign(uuid, uuid) TO authenticated;

-- 7. Status e publicação narrativa ------------------------------------------
CREATE OR REPLACE FUNCTION public.set_campaign_status(
  p_campaign_id uuid,
  p_master_character_id uuid,
  p_status text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  campaign_row public.campaigns;
  allowed boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.campaign_members m
      JOIN public.characters c ON c.id = m.character_id
     WHERE m.campaign_id = p_campaign_id
       AND m.character_id = p_master_character_id
       AND m.role = 'master' AND m.status = 'active'
       AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Somente o mestre pode mudar o status';
  END IF;
  allowed := CASE campaign_row.status
    WHEN 'open' THEN p_status IN ('active', 'paused', 'completed')
    WHEN 'active' THEN p_status IN ('paused', 'completed')
    WHEN 'paused' THEN p_status IN ('active', 'completed')
    ELSE false
  END;
  IF NOT allowed THEN
    RAISE EXCEPTION 'Transição de status inválida';
  END IF;
  UPDATE public.campaigns
     SET status = p_status, updated_at = now()
   WHERE id = p_campaign_id;
  INSERT INTO public.campaign_events(
    campaign_id, actor_character_id, event_type, content
  ) VALUES (
    p_campaign_id, p_master_character_id, 'system',
    'O mestre mudou o status da campanha para ' || p_status || '.'
  );
  RETURN public.campaign_detail_json(p_campaign_id, p_master_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.set_campaign_status(uuid, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_campaign_status(uuid, uuid, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.publish_campaign_event(
  p_campaign_id uuid,
  p_character_id uuid,
  p_event_type text,
  p_title text,
  p_content text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  campaign_row public.campaigns;
  mine public.campaign_members;
  clean_title text := NULLIF(btrim(COALESCE(p_title, '')), '');
  clean_content text := btrim(COALESCE(p_content, ''));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters
     WHERE id = p_character_id AND owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO campaign_row FROM public.campaigns
   WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campanha não encontrada'; END IF;
  SELECT * INTO mine FROM public.campaign_members
   WHERE campaign_id = p_campaign_id AND character_id = p_character_id;
  IF mine.character_id IS NULL OR mine.status <> 'active' THEN
    RAISE EXCEPTION 'Somente participantes ativos podem publicar';
  END IF;
  IF p_event_type NOT IN ('narration', 'action') THEN
    RAISE EXCEPTION 'Tipo de evento inválido';
  END IF;
  IF p_event_type = 'narration' AND mine.role <> 'master' THEN
    RAISE EXCEPTION 'Somente o mestre pode publicar narração';
  END IF;
  IF p_event_type = 'action'
     AND COALESCE((campaign_row.rules ->> 'allow_player_actions')::boolean, true) = false THEN
    RAISE EXCEPTION 'As regras desta campanha não permitem ações de jogadores';
  END IF;
  IF campaign_row.status = 'completed' OR campaign_row.status = 'paused' THEN
    RAISE EXCEPTION 'Esta campanha não está aceitando publicações';
  END IF;
  IF p_event_type = 'action' AND campaign_row.status <> 'active' THEN
    RAISE EXCEPTION 'A campanha precisa estar ativa para ações de jogadores';
  END IF;
  IF clean_title IS NOT NULL AND char_length(clean_title) > 120 THEN
    RAISE EXCEPTION 'O título deve ter no máximo 120 caracteres';
  END IF;
  IF char_length(clean_content) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION 'O texto deve ter entre 1 e 4000 caracteres';
  END IF;
  IF (
    SELECT count(*) FROM public.campaign_events
     WHERE actor_character_id = p_character_id
       AND created_at >= now() - interval '1 minute'
  ) >= 20 THEN
    RAISE EXCEPTION 'Muitas publicações em pouco tempo; aguarde um instante';
  END IF;

  INSERT INTO public.campaign_events(
    campaign_id, actor_character_id, event_type, title, content, metadata
  ) VALUES (
    p_campaign_id, p_character_id, p_event_type, clean_title, clean_content,
    '{"scope":"campaign_only","integration_status":"not_applied"}'::jsonb
  );
  UPDATE public.campaigns SET updated_at = now() WHERE id = p_campaign_id;
  RETURN public.campaign_detail_json(p_campaign_id, p_character_id);
END;
$$;
REVOKE ALL ON FUNCTION public.publish_campaign_event(uuid, uuid, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_campaign_event(uuid, uuid, text, text, text)
  TO authenticated;

COMMIT;
