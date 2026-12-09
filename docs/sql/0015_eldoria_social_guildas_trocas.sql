-- Eldoria — Social: amizades, guildas e trocas entre jogadores
-- Aplicar DEPOIS de 0002–0014 pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão.
-- Idempotente e transacional.
--
-- Toda escrita passa por RPC SECURITY DEFINER com validação de posse.
-- Troca exige os dois personagens no mesmo local real na proposta e na
-- aceitação, revalida saldo/quantidades dentro da transação e só executa
-- uma vez (status travado por FOR UPDATE): sem duplicação de itens/moedas.
-- Item equipado não entra em troca (a unidade equipada fica fora da conta).

BEGIN;

LOCK TABLE public.characters, public.character_inventory,
  public.character_wallets IN EXCLUSIVE MODE;

-- 1. Amizades -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  addressee_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CHECK (requester_character_id <> addressee_character_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_one_pair
  ON public.friendships(
    LEAST(requester_character_id, addressee_character_id),
    GREATEST(requester_character_id, addressee_character_id)
  );
CREATE INDEX IF NOT EXISTS friendships_addressee_status
  ON public.friendships(addressee_character_id, status);
CREATE INDEX IF NOT EXISTS friendships_requester_status
  ON public.friendships(requester_character_id, status);

-- 2. Guildas ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guilds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 40),
  tag text NOT NULL CHECK (tag ~ '^[A-Z0-9]{2,5}$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  leader_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS guilds_name_unique
  ON public.guilds(lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS guilds_tag_unique
  ON public.guilds(tag);

CREATE TABLE IF NOT EXISTS public.guild_members (
  character_id uuid PRIMARY KEY
    REFERENCES public.characters(id) ON DELETE CASCADE,
  guild_id uuid NOT NULL REFERENCES public.guilds(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member'
    CHECK (role IN ('leader', 'officer', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guild_members_guild
  ON public.guild_members(guild_id, role);

CREATE TABLE IF NOT EXISTS public.guild_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id uuid NOT NULL REFERENCES public.guilds(id) ON DELETE CASCADE,
  inviter_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  invitee_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CHECK (inviter_character_id <> invitee_character_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS guild_invites_one_pending
  ON public.guild_invites(guild_id, invitee_character_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS guild_invites_invitee_status
  ON public.guild_invites(invitee_character_id, status);

-- 3. Trocas -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trade_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  to_character_id uuid NOT NULL
    REFERENCES public.characters(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'declined', 'cancelled', 'expired')),
  from_coins bigint NOT NULL DEFAULT 0 CHECK (from_coins >= 0),
  to_coins bigint NOT NULL DEFAULT 0 CHECK (to_coins >= 0),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  resolved_at timestamptz,
  CHECK (from_character_id <> to_character_id)
);
CREATE INDEX IF NOT EXISTS trade_offers_to_status
  ON public.trade_offers(to_character_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS trade_offers_from_status
  ON public.trade_offers(from_character_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.trade_offer_items (
  offer_id uuid NOT NULL REFERENCES public.trade_offers(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('from', 'to')),
  item_id text NOT NULL REFERENCES public.items(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 999),
  PRIMARY KEY (offer_id, side, item_id)
);

-- Transações passam a registrar trocas.
ALTER TABLE public.character_transactions
  DROP CONSTRAINT IF EXISTS character_transactions_kind_check;
ALTER TABLE public.character_transactions
  ADD CONSTRAINT character_transactions_kind_check
  CHECK (kind IN ('pagamento', 'doação', 'compra', 'venda', 'recompensa', 'multa', 'troca'));

-- 4. Helpers ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eldoria_own_character(p_character_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.eldoria_own_character(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eldoria_own_character(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_guild_member_for_current_user(p_guild_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.guild_members gm
      JOIN public.characters c ON c.id = gm.character_id
     WHERE gm.guild_id = p_guild_id AND c.owner_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.is_guild_member_for_current_user(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_guild_member_for_current_user(uuid)
  TO authenticated;

-- 5. RLS: leitura dos envolvidos; escrita direta revogada ---------------------
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guilds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_offer_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.friendships, public.guilds, public.guild_members,
  public.guild_invites, public.trade_offers, public.trade_offer_items
  TO authenticated;
GRANT ALL ON public.friendships, public.guilds, public.guild_members,
  public.guild_invites, public.trade_offers, public.trade_offer_items
  TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.friendships, public.guilds,
  public.guild_members, public.guild_invites, public.trade_offers,
  public.trade_offer_items FROM authenticated, anon;
REVOKE SELECT ON public.friendships, public.guilds, public.guild_members,
  public.guild_invites, public.trade_offers, public.trade_offer_items
  FROM anon, PUBLIC;

DROP POLICY IF EXISTS friendships_read ON public.friendships;
CREATE POLICY friendships_read ON public.friendships
  FOR SELECT TO authenticated
  USING (
    public.eldoria_own_character(requester_character_id)
    OR public.eldoria_own_character(addressee_character_id)
  );

DROP POLICY IF EXISTS guilds_read ON public.guilds;
CREATE POLICY guilds_read ON public.guilds
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS guild_members_read ON public.guild_members;
CREATE POLICY guild_members_read ON public.guild_members
  FOR SELECT TO authenticated
  USING (public.is_guild_member_for_current_user(guild_id));

DROP POLICY IF EXISTS guild_invites_read ON public.guild_invites;
CREATE POLICY guild_invites_read ON public.guild_invites
  FOR SELECT TO authenticated
  USING (
    public.eldoria_own_character(inviter_character_id)
    OR public.eldoria_own_character(invitee_character_id)
  );

DROP POLICY IF EXISTS trade_offers_read ON public.trade_offers;
CREATE POLICY trade_offers_read ON public.trade_offers
  FOR SELECT TO authenticated
  USING (
    public.eldoria_own_character(from_character_id)
    OR public.eldoria_own_character(to_character_id)
  );

DROP POLICY IF EXISTS trade_offer_items_read ON public.trade_offer_items;
CREATE POLICY trade_offer_items_read ON public.trade_offer_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.trade_offers o
     WHERE o.id = trade_offer_items.offer_id
       AND (
         public.eldoria_own_character(o.from_character_id)
         OR public.eldoria_own_character(o.to_character_id)
       )
  ));

-- 6. Busca de personagens (outras contas) -------------------------------------
CREATE OR REPLACE FUNCTION public.search_characters(
  p_character_id uuid,
  p_query text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  clean_query text := btrim(COALESCE(p_query, ''));
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  IF char_length(clean_query) < 2 THEN
    RAISE EXCEPTION 'Digite pelo menos 2 letras do nome';
  END IF;

  SELECT COALESCE(jsonb_agg(result_payload ORDER BY character_name), '[]'::jsonb)
    INTO payload
    FROM (
      SELECT c.name AS character_name, jsonb_build_object(
        'character_id', c.id,
        'character_name', c.name,
        'level', c.level,
        'class_id', c.class_id,
        'location_id', cl.location_id,
        'location_name', loc.name,
        'same_location', cl.location_id = (
          SELECT mine.location_id FROM public.character_locations mine
           WHERE mine.character_id = p_character_id
        ),
        'online', COALESCE(
          p.status <> 'offline'
          AND p.last_seen_at >= now() - interval '45 seconds', false),
        'guild_name', g.name,
        'guild_tag', g.tag,
        'friendship_status', f.status
      ) AS result_payload
        FROM public.characters c
        LEFT JOIN public.character_locations cl ON cl.character_id = c.id
        LEFT JOIN public.locations loc ON loc.id = cl.location_id
        LEFT JOIN public.character_presence p ON p.character_id = c.id
        LEFT JOIN public.guild_members gm ON gm.character_id = c.id
        LEFT JOIN public.guilds g ON g.id = gm.guild_id
        LEFT JOIN public.friendships f
          ON LEAST(f.requester_character_id, f.addressee_character_id)
             = LEAST(p_character_id, c.id)
         AND GREATEST(f.requester_character_id, f.addressee_character_id)
             = GREATEST(p_character_id, c.id)
       WHERE c.owner_id <> uid
         AND c.name ILIKE '%' || clean_query || '%'
       ORDER BY c.name
       LIMIT 20
    ) results;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.search_characters(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_characters(uuid, text) TO authenticated;

-- 7. Estado social completo -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_social_state(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  my_guild_id uuid;
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT guild_id INTO my_guild_id
    FROM public.guild_members WHERE character_id = p_character_id;

  SELECT jsonb_build_object(
    'friends', COALESCE((
      SELECT jsonb_agg(friend_payload ORDER BY character_name)
        FROM (
          SELECT other.name AS character_name, jsonb_build_object(
            'friendship_id', f.id,
            'character_id', other.id,
            'character_name', other.name,
            'level', other.level,
            'class_id', other.class_id,
            'location_name', loc.name,
            'online', COALESCE(
              p.status <> 'offline'
              AND p.last_seen_at >= now() - interval '45 seconds', false),
            'guild_tag', g.tag
          ) AS friend_payload
            FROM public.friendships f
            JOIN public.characters other
              ON other.id = CASE
                   WHEN f.requester_character_id = p_character_id
                     THEN f.addressee_character_id
                   ELSE f.requester_character_id
                 END
            LEFT JOIN public.character_locations cl
              ON cl.character_id = other.id
            LEFT JOIN public.locations loc ON loc.id = cl.location_id
            LEFT JOIN public.character_presence p
              ON p.character_id = other.id
            LEFT JOIN public.guild_members gm ON gm.character_id = other.id
            LEFT JOIN public.guilds g ON g.id = gm.guild_id
           WHERE f.status = 'accepted'
             AND p_character_id IN (
               f.requester_character_id, f.addressee_character_id)
        ) friend_rows
    ), '[]'::jsonb),
    'incoming_requests', COALESCE((
      SELECT jsonb_agg(request_payload ORDER BY created_at)
        FROM (
          SELECT f.created_at, jsonb_build_object(
            'friendship_id', f.id,
            'character_id', other.id,
            'character_name', other.name,
            'level', other.level,
            'class_id', other.class_id,
            'created_at', f.created_at
          ) AS request_payload
            FROM public.friendships f
            JOIN public.characters other
              ON other.id = f.requester_character_id
           WHERE f.status = 'pending'
             AND f.addressee_character_id = p_character_id
        ) request_rows
    ), '[]'::jsonb),
    'outgoing_requests', COALESCE((
      SELECT jsonb_agg(request_payload ORDER BY created_at)
        FROM (
          SELECT f.created_at, jsonb_build_object(
            'friendship_id', f.id,
            'character_id', other.id,
            'character_name', other.name,
            'level', other.level,
            'class_id', other.class_id,
            'created_at', f.created_at
          ) AS request_payload
            FROM public.friendships f
            JOIN public.characters other
              ON other.id = f.addressee_character_id
           WHERE f.status = 'pending'
             AND f.requester_character_id = p_character_id
        ) request_rows
    ), '[]'::jsonb),
    'guild', CASE WHEN my_guild_id IS NULL THEN NULL ELSE (
      SELECT jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'tag', g.tag,
        'description', g.description,
        'my_role', (
          SELECT gm.role FROM public.guild_members gm
           WHERE gm.character_id = p_character_id
        ),
        'members', COALESCE((
          SELECT jsonb_agg(member_payload ORDER BY role_rank, character_name)
            FROM (
              SELECT
                c.name AS character_name,
                CASE gm.role
                  WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2
                END AS role_rank,
                jsonb_build_object(
                  'character_id', c.id,
                  'character_name', c.name,
                  'level', c.level,
                  'class_id', c.class_id,
                  'role', gm.role,
                  'online', COALESCE(
                    p.status <> 'offline'
                    AND p.last_seen_at >= now() - interval '45 seconds',
                    false),
                  'is_self', c.id = p_character_id
                ) AS member_payload
                FROM public.guild_members gm
                JOIN public.characters c ON c.id = gm.character_id
                LEFT JOIN public.character_presence p
                  ON p.character_id = c.id
               WHERE gm.guild_id = g.id
            ) member_rows
        ), '[]'::jsonb)
      )
        FROM public.guilds g WHERE g.id = my_guild_id
    ) END,
    'guild_invites', COALESCE((
      SELECT jsonb_agg(invite_payload ORDER BY created_at)
        FROM (
          SELECT gi.created_at, jsonb_build_object(
            'invite_id', gi.id,
            'guild_id', g.id,
            'guild_name', g.name,
            'guild_tag', g.tag,
            'inviter_name', inviter.name,
            'created_at', gi.created_at
          ) AS invite_payload
            FROM public.guild_invites gi
            JOIN public.guilds g ON g.id = gi.guild_id
            JOIN public.characters inviter
              ON inviter.id = gi.inviter_character_id
           WHERE gi.status = 'pending'
             AND gi.invitee_character_id = p_character_id
        ) invite_rows
    ), '[]'::jsonb),
    'trades', COALESCE((
      SELECT jsonb_agg(trade_payload ORDER BY created_at DESC)
        FROM (
          SELECT o.created_at, jsonb_build_object(
            'id', o.id,
            'direction', CASE
              WHEN o.to_character_id = p_character_id
                THEN 'incoming' ELSE 'outgoing' END,
            'status', o.status,
            'from_character_id', o.from_character_id,
            'from_name', from_char.name,
            'to_character_id', o.to_character_id,
            'to_name', to_char.name,
            'from_coins', o.from_coins,
            'to_coins', o.to_coins,
            'message', o.message,
            'items', COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'side', toi.side,
                'item_id', toi.item_id,
                'item_name', i.name,
                'quantity', toi.quantity
              ) ORDER BY toi.side, i.name)
                FROM public.trade_offer_items toi
                JOIN public.items i ON i.id = toi.item_id
               WHERE toi.offer_id = o.id
            ), '[]'::jsonb),
            'created_at', o.created_at,
            'expires_at', o.expires_at
          ) AS trade_payload
            FROM public.trade_offers o
            JOIN public.characters from_char
              ON from_char.id = o.from_character_id
            JOIN public.characters to_char
              ON to_char.id = o.to_character_id
           WHERE p_character_id IN (o.from_character_id, o.to_character_id)
             AND (
               o.status = 'pending'
               OR o.created_at >= now() - interval '7 days'
             )
           ORDER BY o.created_at DESC
           LIMIT 30
        ) trade_rows
    ), '[]'::jsonb)
  ) INTO payload;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_social_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_social_state(uuid) TO authenticated;

-- 8. Amizades: pedir / responder / remover -------------------------------------
CREATE OR REPLACE FUNCTION public.request_friendship(
  p_character_id uuid,
  p_target_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  target public.characters;
  friendship_row public.friendships;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO target FROM public.characters
   WHERE id = p_target_character_id;
  IF NOT FOUND OR target.owner_id = uid THEN
    RAISE EXCEPTION 'Personagem não encontrado para amizade';
  END IF;

  SELECT * INTO friendship_row
    FROM public.friendships
   WHERE LEAST(requester_character_id, addressee_character_id)
         = LEAST(p_character_id, p_target_character_id)
     AND GREATEST(requester_character_id, addressee_character_id)
         = GREATEST(p_character_id, p_target_character_id)
   FOR UPDATE;

  IF FOUND AND friendship_row.status = 'accepted' THEN
    RAISE EXCEPTION 'Vocês já são amigos';
  END IF;
  IF FOUND AND friendship_row.status = 'pending' THEN
    RAISE EXCEPTION 'Já existe um pedido pendente entre vocês';
  END IF;

  IF FOUND THEN
    UPDATE public.friendships
       SET requester_character_id = p_character_id,
           addressee_character_id = p_target_character_id,
           status = 'pending',
           created_at = now(),
           responded_at = NULL
     WHERE id = friendship_row.id
    RETURNING * INTO friendship_row;
  ELSE
    INSERT INTO public.friendships(
      requester_character_id, addressee_character_id)
    VALUES (p_character_id, p_target_character_id)
    RETURNING * INTO friendship_row;
  END IF;

  RETURN jsonb_build_object(
    'friendship_id', friendship_row.id, 'status', friendship_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.request_friendship(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_friendship(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_friendship(
  p_character_id uuid,
  p_friendship_id uuid,
  p_accept boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  friendship_row public.friendships;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO friendship_row FROM public.friendships
   WHERE id = p_friendship_id FOR UPDATE;
  IF NOT FOUND
     OR friendship_row.addressee_character_id <> p_character_id
     OR friendship_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Pedido de amizade não encontrado';
  END IF;
  UPDATE public.friendships
     SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
         responded_at = now()
   WHERE id = p_friendship_id
  RETURNING * INTO friendship_row;
  RETURN jsonb_build_object(
    'friendship_id', friendship_row.id, 'status', friendship_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.respond_friendship(uuid, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_friendship(uuid, uuid, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_friendship(
  p_character_id uuid,
  p_friendship_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  DELETE FROM public.friendships
   WHERE id = p_friendship_id
     AND p_character_id IN (requester_character_id, addressee_character_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Amizade não encontrada'; END IF;
  RETURN jsonb_build_object('friendship_id', p_friendship_id, 'status', 'removed');
END; $$;
REVOKE ALL ON FUNCTION public.remove_friendship(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_friendship(uuid, uuid) TO authenticated;

-- 9. Guildas: criar / convidar / responder / sair / papéis ----------------------
CREATE OR REPLACE FUNCTION public.create_guild(
  p_character_id uuid,
  p_name text,
  p_tag text,
  p_description text DEFAULT ''
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  clean_name text := btrim(COALESCE(p_name, ''));
  clean_tag text := upper(btrim(COALESCE(p_tag, '')));
  guild_row public.guilds;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  IF char_length(clean_name) < 3 OR char_length(clean_name) > 40 THEN
    RAISE EXCEPTION 'O nome da guilda deve ter entre 3 e 40 caracteres';
  END IF;
  IF clean_tag !~ '^[A-Z0-9]{2,5}$' THEN
    RAISE EXCEPTION 'A tag deve ter de 2 a 5 letras ou números';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.guild_members WHERE character_id = p_character_id
  ) THEN
    RAISE EXCEPTION 'Você já faz parte de uma guilda';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.guilds
     WHERE lower(name) = lower(clean_name) OR tag = clean_tag
  ) THEN
    RAISE EXCEPTION 'Já existe uma guilda com esse nome ou tag';
  END IF;

  INSERT INTO public.guilds(name, tag, description, leader_character_id)
  VALUES (
    clean_name, clean_tag,
    left(btrim(COALESCE(p_description, '')), 500),
    p_character_id)
  RETURNING * INTO guild_row;

  INSERT INTO public.guild_members(character_id, guild_id, role)
  VALUES (p_character_id, guild_row.id, 'leader');

  RETURN jsonb_build_object(
    'guild_id', guild_row.id, 'name', guild_row.name, 'tag', guild_row.tag);
END; $$;
REVOKE ALL ON FUNCTION public.create_guild(uuid, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_guild(uuid, text, text, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.invite_to_guild(
  p_character_id uuid,
  p_target_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  my_membership public.guild_members;
  target public.characters;
  invite_row public.guild_invites;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO my_membership FROM public.guild_members
   WHERE character_id = p_character_id;
  IF NOT FOUND OR my_membership.role NOT IN ('leader', 'officer') THEN
    RAISE EXCEPTION 'Somente líder ou oficial pode convidar para a guilda';
  END IF;
  SELECT * INTO target FROM public.characters
   WHERE id = p_target_character_id;
  IF NOT FOUND OR target.owner_id = uid THEN
    RAISE EXCEPTION 'Personagem não encontrado para convite';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.guild_members
     WHERE character_id = p_target_character_id
  ) THEN
    RAISE EXCEPTION 'Este personagem já faz parte de uma guilda';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.guild_invites
     WHERE guild_id = my_membership.guild_id
       AND invitee_character_id = p_target_character_id
       AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Já existe um convite pendente para este personagem';
  END IF;

  INSERT INTO public.guild_invites(
    guild_id, inviter_character_id, invitee_character_id)
  VALUES (my_membership.guild_id, p_character_id, p_target_character_id)
  RETURNING * INTO invite_row;

  RETURN jsonb_build_object(
    'invite_id', invite_row.id, 'status', invite_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.invite_to_guild(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_to_guild(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_guild_invite(
  p_character_id uuid,
  p_invite_id uuid,
  p_accept boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  invite_row public.guild_invites;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO invite_row FROM public.guild_invites
   WHERE id = p_invite_id FOR UPDATE;
  IF NOT FOUND
     OR invite_row.invitee_character_id <> p_character_id
     OR invite_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Convite de guilda não encontrado';
  END IF;

  IF p_accept THEN
    IF EXISTS (
      SELECT 1 FROM public.guild_members WHERE character_id = p_character_id
    ) THEN
      RAISE EXCEPTION 'Você já faz parte de uma guilda';
    END IF;
    INSERT INTO public.guild_members(character_id, guild_id, role)
    VALUES (p_character_id, invite_row.guild_id, 'member');
  END IF;

  UPDATE public.guild_invites
     SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
         responded_at = now()
   WHERE id = p_invite_id
  RETURNING * INTO invite_row;

  RETURN jsonb_build_object(
    'invite_id', invite_row.id, 'status', invite_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.respond_guild_invite(uuid, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_guild_invite(uuid, uuid, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_guild(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  membership public.guild_members;
  member_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO membership FROM public.guild_members
   WHERE character_id = p_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Você não faz parte de uma guilda'; END IF;

  SELECT count(*) INTO member_count FROM public.guild_members
   WHERE guild_id = membership.guild_id;

  IF membership.role = 'leader' AND member_count > 1 THEN
    RAISE EXCEPTION 'Transfira a liderança antes de sair da guilda';
  END IF;

  DELETE FROM public.guild_members WHERE character_id = p_character_id;
  IF member_count = 1 THEN
    DELETE FROM public.guilds WHERE id = membership.guild_id;
  END IF;

  RETURN jsonb_build_object('guild_id', membership.guild_id, 'status', 'left');
END; $$;
REVOKE ALL ON FUNCTION public.leave_guild(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_guild(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_guild_leadership(
  p_character_id uuid,
  p_new_leader_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  membership public.guild_members;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO membership FROM public.guild_members
   WHERE character_id = p_character_id FOR UPDATE;
  IF NOT FOUND OR membership.role <> 'leader' THEN
    RAISE EXCEPTION 'Somente o líder pode transferir a liderança';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.guild_members
     WHERE character_id = p_new_leader_character_id
       AND guild_id = membership.guild_id
  ) THEN
    RAISE EXCEPTION 'O novo líder precisa ser membro da guilda';
  END IF;

  UPDATE public.guild_members SET role = 'officer'
   WHERE character_id = p_character_id;
  UPDATE public.guild_members SET role = 'leader'
   WHERE character_id = p_new_leader_character_id;
  UPDATE public.guilds
     SET leader_character_id = p_new_leader_character_id
   WHERE id = membership.guild_id;

  RETURN jsonb_build_object(
    'guild_id', membership.guild_id,
    'leader_character_id', p_new_leader_character_id);
END; $$;
REVOKE ALL ON FUNCTION public.transfer_guild_leadership(uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_guild_leadership(uuid, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.set_guild_member_role(
  p_character_id uuid,
  p_target_character_id uuid,
  p_role text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  membership public.guild_members;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_role NOT IN ('officer', 'member') THEN
    RAISE EXCEPTION 'Papel inválido';
  END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO membership FROM public.guild_members
   WHERE character_id = p_character_id;
  IF NOT FOUND OR membership.role <> 'leader' THEN
    RAISE EXCEPTION 'Somente o líder pode mudar papéis';
  END IF;
  UPDATE public.guild_members SET role = p_role
   WHERE character_id = p_target_character_id
     AND guild_id = membership.guild_id
     AND role <> 'leader';
  IF NOT FOUND THEN RAISE EXCEPTION 'Membro não encontrado'; END IF;
  RETURN jsonb_build_object(
    'character_id', p_target_character_id, 'role', p_role);
END; $$;
REVOKE ALL ON FUNCTION public.set_guild_member_role(uuid, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_guild_member_role(uuid, uuid, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.kick_guild_member(
  p_character_id uuid,
  p_target_character_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  membership public.guild_members;
  target_membership public.guild_members;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO membership FROM public.guild_members
   WHERE character_id = p_character_id;
  IF NOT FOUND OR membership.role NOT IN ('leader', 'officer') THEN
    RAISE EXCEPTION 'Somente líder ou oficial pode remover membros';
  END IF;
  SELECT * INTO target_membership FROM public.guild_members
   WHERE character_id = p_target_character_id
     AND guild_id = membership.guild_id
   FOR UPDATE;
  IF NOT FOUND OR target_membership.role = 'leader'
     OR (membership.role = 'officer' AND target_membership.role = 'officer')
     OR p_target_character_id = p_character_id THEN
    RAISE EXCEPTION 'Este membro não pode ser removido por você';
  END IF;
  DELETE FROM public.guild_members
   WHERE character_id = p_target_character_id;
  RETURN jsonb_build_object(
    'character_id', p_target_character_id, 'status', 'removed');
END; $$;
REVOKE ALL ON FUNCTION public.kick_guild_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kick_guild_member(uuid, uuid) TO authenticated;

-- 10. Trocas: propor / aceitar (atômico) / recusar / cancelar -------------------
CREATE OR REPLACE FUNCTION public.create_trade_offer(
  p_from_character_id uuid,
  p_to_character_id uuid,
  p_from_coins bigint DEFAULT 0,
  p_to_coins bigint DEFAULT 0,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_message text DEFAULT ''
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  target public.characters;
  from_location text;
  to_location text;
  item_entry jsonb;
  entry_side text;
  entry_item text;
  entry_quantity integer;
  owner_character uuid;
  available integer;
  offer_row public.trade_offers;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_from_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO target FROM public.characters
   WHERE id = p_to_character_id;
  IF NOT FOUND OR target.owner_id = uid THEN
    RAISE EXCEPTION 'Personagem não encontrado para troca';
  END IF;
  IF COALESCE(p_from_coins, 0) < 0 OR COALESCE(p_to_coins, 0) < 0 THEN
    RAISE EXCEPTION 'Quantia inválida';
  END IF;
  IF jsonb_typeof(COALESCE(p_items, '[]'::jsonb)) <> 'array'
     OR jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) > 20 THEN
    RAISE EXCEPTION 'Lista de itens inválida';
  END IF;
  IF COALESCE(p_from_coins, 0) = 0 AND COALESCE(p_to_coins, 0) = 0
     AND jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'A troca precisa oferecer ou pedir algo';
  END IF;

  SELECT location_id INTO from_location FROM public.character_locations
   WHERE character_id = p_from_character_id;
  SELECT location_id INTO to_location FROM public.character_locations
   WHERE character_id = p_to_character_id;
  IF from_location IS NULL OR from_location IS DISTINCT FROM to_location THEN
    RAISE EXCEPTION 'Vocês precisam estar no mesmo local para trocar';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.trade_offers
     WHERE status = 'pending'
       AND LEAST(from_character_id, to_character_id)
           = LEAST(p_from_character_id, p_to_character_id)
       AND GREATEST(from_character_id, to_character_id)
           = GREATEST(p_from_character_id, p_to_character_id)
  ) THEN
    RAISE EXCEPTION 'Já existe uma troca pendente entre vocês';
  END IF;

  IF COALESCE(p_from_coins, 0) > COALESCE((
    SELECT amount FROM public.character_wallets
     WHERE character_id = p_from_character_id), 0) THEN
    RAISE EXCEPTION 'Saldo insuficiente para oferecer essas moedas';
  END IF;

  FOR item_entry IN
    SELECT value FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    entry_side := item_entry ->> 'side';
    entry_item := item_entry ->> 'item_id';
    entry_quantity := NULLIF(item_entry ->> 'quantity', '')::integer;
    IF entry_side NOT IN ('from', 'to')
       OR entry_item IS NULL
       OR entry_quantity IS NULL
       OR entry_quantity < 1 OR entry_quantity > 999 THEN
      RAISE EXCEPTION 'Item da troca inválido';
    END IF;
    IF (
      SELECT count(*) FROM jsonb_array_elements(p_items) e
       WHERE e ->> 'side' = entry_side AND e ->> 'item_id' = entry_item
    ) > 1 THEN
      RAISE EXCEPTION 'Item repetido na troca';
    END IF;
    owner_character := CASE
      WHEN entry_side = 'from' THEN p_from_character_id
      ELSE p_to_character_id END;
    SELECT quantity - CASE WHEN equipped THEN 1 ELSE 0 END
      INTO available
      FROM public.character_inventory
     WHERE character_id = owner_character AND item_id = entry_item;
    IF available IS NULL OR available < entry_quantity THEN
      RAISE EXCEPTION 'Quantidade indisponível para a troca (item equipado não entra)';
    END IF;
  END LOOP;

  INSERT INTO public.trade_offers(
    from_character_id, to_character_id, from_coins, to_coins, message)
  VALUES (
    p_from_character_id, p_to_character_id,
    COALESCE(p_from_coins, 0), COALESCE(p_to_coins, 0),
    left(btrim(COALESCE(p_message, '')), 300))
  RETURNING * INTO offer_row;

  INSERT INTO public.trade_offer_items(offer_id, side, item_id, quantity)
  SELECT offer_row.id,
         e ->> 'side',
         e ->> 'item_id',
         (e ->> 'quantity')::integer
    FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) e;

  RETURN jsonb_build_object(
    'offer_id', offer_row.id, 'status', offer_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.create_trade_offer(uuid, uuid, bigint, bigint, jsonb, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_trade_offer(uuid, uuid, bigint, bigint, jsonb, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_trade_offer(
  p_character_id uuid,
  p_offer_id uuid,
  p_accept boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  offer_row public.trade_offers;
  from_location text;
  to_location text;
  from_balance bigint;
  to_balance bigint;
  item_row record;
  source_character uuid;
  dest_character uuid;
  available integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT * INTO offer_row FROM public.trade_offers
   WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND
     OR offer_row.to_character_id <> p_character_id
     OR offer_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Proposta de troca não encontrada';
  END IF;

  IF offer_row.expires_at < now() THEN
    UPDATE public.trade_offers
       SET status = 'expired', resolved_at = now()
     WHERE id = p_offer_id;
    RAISE EXCEPTION 'Esta proposta de troca expirou';
  END IF;

  IF NOT p_accept THEN
    UPDATE public.trade_offers
       SET status = 'declined', resolved_at = now()
     WHERE id = p_offer_id
    RETURNING * INTO offer_row;
    RETURN jsonb_build_object(
      'offer_id', offer_row.id, 'status', offer_row.status);
  END IF;

  SELECT location_id INTO from_location FROM public.character_locations
   WHERE character_id = offer_row.from_character_id;
  SELECT location_id INTO to_location FROM public.character_locations
   WHERE character_id = offer_row.to_character_id;
  IF from_location IS NULL OR from_location IS DISTINCT FROM to_location THEN
    RAISE EXCEPTION 'Vocês precisam estar no mesmo local para concluir a troca';
  END IF;

  -- Carteiras travadas em ordem estável para evitar deadlock.
  INSERT INTO public.character_wallets(character_id, amount)
  VALUES (offer_row.from_character_id, 0), (offer_row.to_character_id, 0)
  ON CONFLICT (character_id) DO NOTHING;

  SELECT amount INTO from_balance FROM public.character_wallets
   WHERE character_id = LEAST(offer_row.from_character_id, offer_row.to_character_id)
   FOR UPDATE;
  SELECT amount INTO to_balance FROM public.character_wallets
   WHERE character_id = GREATEST(offer_row.from_character_id, offer_row.to_character_id)
   FOR UPDATE;
  IF offer_row.from_character_id > offer_row.to_character_id THEN
    SELECT to_balance, from_balance INTO from_balance, to_balance;
  END IF;

  IF from_balance < offer_row.from_coins
     OR to_balance < offer_row.to_coins THEN
    RAISE EXCEPTION 'Saldo insuficiente para concluir a troca';
  END IF;

  -- Revalida itens travando as linhas envolvidas.
  FOR item_row IN
    SELECT * FROM public.trade_offer_items
     WHERE offer_id = p_offer_id
     ORDER BY side, item_id
  LOOP
    source_character := CASE
      WHEN item_row.side = 'from' THEN offer_row.from_character_id
      ELSE offer_row.to_character_id END;
    SELECT quantity - CASE WHEN equipped THEN 1 ELSE 0 END
      INTO available
      FROM public.character_inventory
     WHERE character_id = source_character AND item_id = item_row.item_id
     FOR UPDATE;
    IF available IS NULL OR available < item_row.quantity THEN
      RAISE EXCEPTION 'Quantidade indisponível para concluir a troca';
    END IF;
  END LOOP;

  -- Moedas.
  UPDATE public.character_wallets
     SET amount = amount - offer_row.from_coins + offer_row.to_coins,
         updated_at = now()
   WHERE character_id = offer_row.from_character_id;
  UPDATE public.character_wallets
     SET amount = amount - offer_row.to_coins + offer_row.from_coins,
         updated_at = now()
   WHERE character_id = offer_row.to_character_id;

  IF offer_row.from_coins > 0 THEN
    INSERT INTO public.character_transactions(
      from_character_id, to_character_id, amount, kind)
    VALUES (offer_row.from_character_id, offer_row.to_character_id,
            offer_row.from_coins, 'troca');
  END IF;
  IF offer_row.to_coins > 0 THEN
    INSERT INTO public.character_transactions(
      from_character_id, to_character_id, amount, kind)
    VALUES (offer_row.to_character_id, offer_row.from_character_id,
            offer_row.to_coins, 'troca');
  END IF;

  -- Itens.
  FOR item_row IN
    SELECT * FROM public.trade_offer_items
     WHERE offer_id = p_offer_id
     ORDER BY side, item_id
  LOOP
    source_character := CASE
      WHEN item_row.side = 'from' THEN offer_row.from_character_id
      ELSE offer_row.to_character_id END;
    dest_character := CASE
      WHEN item_row.side = 'from' THEN offer_row.to_character_id
      ELSE offer_row.from_character_id END;

    UPDATE public.character_inventory
       SET quantity = quantity - item_row.quantity
     WHERE character_id = source_character AND item_id = item_row.item_id;
    DELETE FROM public.character_inventory
     WHERE character_id = source_character
       AND item_id = item_row.item_id
       AND quantity <= 0;

    INSERT INTO public.character_inventory(
      character_id, item_id, quantity, equipped)
    VALUES (dest_character, item_row.item_id, item_row.quantity, false)
    ON CONFLICT (character_id, item_id) DO UPDATE SET
      quantity = public.character_inventory.quantity + EXCLUDED.quantity;

    INSERT INTO public.character_transactions(
      from_character_id, to_character_id, amount, item_id, kind)
    VALUES (source_character, dest_character, 0, item_row.item_id, 'troca');
  END LOOP;

  UPDATE public.trade_offers
     SET status = 'completed', resolved_at = now()
   WHERE id = p_offer_id
  RETURNING * INTO offer_row;

  RETURN jsonb_build_object(
    'offer_id', offer_row.id, 'status', offer_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.respond_trade_offer(uuid, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_trade_offer(uuid, uuid, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_trade_offer(
  p_character_id uuid,
  p_offer_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  offer_row public.trade_offers;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.eldoria_own_character(p_character_id) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  UPDATE public.trade_offers
     SET status = 'cancelled', resolved_at = now()
   WHERE id = p_offer_id
     AND from_character_id = p_character_id
     AND status = 'pending'
  RETURNING * INTO offer_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Proposta de troca não encontrada'; END IF;
  RETURN jsonb_build_object(
    'offer_id', offer_row.id, 'status', offer_row.status);
END; $$;
REVOKE ALL ON FUNCTION public.cancel_trade_offer(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_trade_offer(uuid, uuid) TO authenticated;

-- 11. Realtime social (polling continua como fallback) --------------------------
DO $$
DECLARE
  table_name text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH table_name IN ARRAY ARRAY[
      'friendships', 'guild_invites', 'trade_offers'
    ] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public' AND tablename = table_name
      ) THEN
        EXECUTE format(
          'ALTER PUBLICATION supabase_realtime ADD TABLE public.%I',
          table_name);
      END IF;
    END LOOP;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
