-- Eldoria — Missões determinísticas mínimas
-- Aplicar DEPOIS de 0002–0011, pelo Lovable/SQL editor.
-- Idempotente/transacional. Backend é autoridade: o cliente nunca informa
-- progresso, conclusão ou recompensa; eventos reais (vitória PvE, movimento
-- e inventário) atualizam o estado por triggers.

BEGIN;
LOCK TABLE public.characters, public.combats, public.character_locations,
  public.character_inventory, public.character_wallets,
  public.character_attributes, public.character_transactions
  IN EXCLUSIVE MODE;

-- 1. Catálogo e estado por personagem ---------------------------------------
CREATE TABLE IF NOT EXISTS public.quests (
  id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 60),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 80),
  description text NOT NULL CHECK (char_length(description) <= 800),
  giver_name text NOT NULL DEFAULT '' CHECK (char_length(giver_name) <= 60),
  start_location_id text NOT NULL REFERENCES public.locations(id),
  required_level integer NOT NULL DEFAULT 1 CHECK (required_level BETWEEN 1 AND 60),
  objective_type text NOT NULL
    CHECK (objective_type IN ('defeat_monster', 'visit_location', 'deliver_item')),
  target_monster_id text REFERENCES public.monsters(id),
  target_location_id text REFERENCES public.locations(id),
  target_item_id text REFERENCES public.items(id),
  objective_quantity integer NOT NULL DEFAULT 1
    CHECK (objective_quantity BETWEEN 1 AND 100),
  reward_coins bigint NOT NULL DEFAULT 0 CHECK (reward_coins BETWEEN 0 AND 100000),
  reward_xp integer NOT NULL DEFAULT 0 CHECK (reward_xp BETWEEN 0 AND 100000),
  reward_item_id text REFERENCES public.items(id),
  reward_item_quantity integer NOT NULL DEFAULT 0
    CHECK (reward_item_quantity BETWEEN 0 AND 100),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quests_objective_coherent CHECK (
    (objective_type = 'defeat_monster'
      AND target_monster_id IS NOT NULL
      AND target_location_id IS NULL AND target_item_id IS NULL)
    OR (objective_type = 'visit_location'
      AND target_location_id IS NOT NULL
      AND target_monster_id IS NULL AND target_item_id IS NULL
      AND objective_quantity = 1
      AND target_location_id <> start_location_id)
    OR (objective_type = 'deliver_item'
      AND target_item_id IS NOT NULL
      AND target_monster_id IS NULL AND target_location_id IS NULL)
  ),
  CONSTRAINT quests_reward_item_coherent CHECK (
    (reward_item_id IS NULL AND reward_item_quantity = 0)
    OR (reward_item_id IS NOT NULL AND reward_item_quantity >= 1)
  )
);
CREATE INDEX IF NOT EXISTS quests_active_sort
  ON public.quests(sort_order, required_level, title) WHERE is_active;
CREATE INDEX IF NOT EXISTS quests_start_location
  ON public.quests(start_location_id) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.character_quests (
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  quest_id text NOT NULL REFERENCES public.quests(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'claimed', 'abandoned')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  claimed_at timestamptz,
  abandoned_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (character_id, quest_id)
);
CREATE INDEX IF NOT EXISTS character_quests_character_status
  ON public.character_quests(character_id, status, updated_at DESC);

-- Recibos de eventos já contabilizados (ex.: uma vitória PvE). A PK impede
-- contar o mesmo combate duas vezes, mesmo em retry/reaplicação de trigger.
CREATE TABLE IF NOT EXISTS public.quest_progress_events (
  event_key text PRIMARY KEY CHECK (char_length(event_key) BETWEEN 3 AND 200),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  quest_id text NOT NULL REFERENCES public.quests(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quest_progress_events_character
  ON public.quest_progress_events(character_id, created_at DESC);

-- 2. Seed idempotente (locais/monstros/itens reais) ---------------------------
INSERT INTO public.quests(
  id, title, description, giver_name, start_location_id, required_level,
  objective_type, target_monster_id, target_location_id, target_item_id,
  objective_quantity, reward_coins, reward_xp, reward_item_id,
  reward_item_quantity, sort_order, is_active)
VALUES
  ('primeira-cacada', 'A Primeira Caçada',
   'Mira pede que você prove seu valor derrotando um Lobo Sussurrante na Floresta Sussurrante.',
   'Mira, a fornecedora', 'praca-do-juramento', 1,
   'defeat_monster', 'lobo-sussurrante', NULL, NULL,
   1, 30, 40, 'pocao-de-cura-menor', 1, 10, true),
  ('sussurros-na-mata', 'Sussurros na Mata',
   'Os caçadores da praça querem a trilha livre: derrote três Lobos Sussurrantes.',
   'Caçadores da Praça', 'praca-do-juramento', 1,
   'defeat_monster', 'lobo-sussurrante', NULL, NULL,
   3, 60, 80, NULL, 0, 20, true),
  ('estrada-ao-porto', 'Estrada ao Porto',
   'Leve notícias da capital até o Porto de Brumavale, passando pelo Portão Leste.',
   'Mensageiro da Praça', 'praca-do-juramento', 1,
   'visit_location', NULL, 'porto-de-brumavale', NULL,
   1, 25, 30, NULL, 0, 30, true),
  ('suprimentos-da-mira', 'Suprimentos da Mira',
   'Mira precisa de dois Pães de viagem para a próxima caravana. Entregue-os a ela na praça.',
   'Mira, a fornecedora', 'praca-do-juramento', 1,
   'deliver_item', NULL, NULL, 'pao-de-viagem',
   2, 20, 25, 'tocha-de-piche', 1, 40, true),
  ('ossos-de-aether', 'Ossos de Aether',
   'Esqueletos de Aether guardam as ruínas. Derrote dois deles para abrir caminho aos exploradores.',
   'Exploradores das Marcas', 'praca-do-juramento', 2,
   'defeat_monster', 'esqueleto-de-aether', NULL, NULL,
   2, 80, 100, 'antidoto-simples', 1, 50, true),
  ('eco-na-caverna', 'Eco na Caverna',
   'Do Acampamento Cinza, atravesse o Lago Vitrificado e alcance a Caverna dos Ecos.',
   'Caçadores de recompensas', 'acampamento-cinza', 2,
   'visit_location', NULL, 'caverna-dos-ecos', NULL,
   1, 100, 120, 'pocao-de-cura-menor', 2, 60, true),
  ('guardiao-dos-ecos', 'O Guardião dos Ecos',
   'Enfrente o Guardião dos Ecos na caverna e volte com a história — se voltar.',
   'Caçadores de recompensas', 'acampamento-cinza', 4,
   'defeat_monster', 'guardiao-dos-ecos', NULL, NULL,
   1, 200, 250, 'gibao-de-couro', 1, 70, true)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  giver_name = EXCLUDED.giver_name,
  start_location_id = EXCLUDED.start_location_id,
  required_level = EXCLUDED.required_level,
  objective_type = EXCLUDED.objective_type,
  target_monster_id = EXCLUDED.target_monster_id,
  target_location_id = EXCLUDED.target_location_id,
  target_item_id = EXCLUDED.target_item_id,
  objective_quantity = EXCLUDED.objective_quantity,
  reward_coins = EXCLUDED.reward_coins,
  reward_xp = EXCLUDED.reward_xp,
  reward_item_id = EXCLUDED.reward_item_id,
  reward_item_quantity = EXCLUDED.reward_item_quantity,
  sort_order = EXCLUDED.sort_order,
  is_active = true,
  updated_at = now();

-- 3. RLS: leitura mínima, nenhuma escrita direta do cliente -------------------
ALTER TABLE public.quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_progress_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.quests, public.character_quests,
  public.quest_progress_events TO authenticated;
GRANT ALL ON public.quests, public.character_quests,
  public.quest_progress_events TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.quests,
  public.character_quests, public.quest_progress_events
  FROM authenticated, anon;
REVOKE SELECT ON public.quests, public.character_quests,
  public.quest_progress_events FROM anon, PUBLIC;

DROP POLICY IF EXISTS quests_read_active ON public.quests;
CREATE POLICY quests_read_active ON public.quests
  FOR SELECT TO authenticated USING (is_active);
DROP POLICY IF EXISTS character_quests_read_own ON public.character_quests;
CREATE POLICY character_quests_read_own ON public.character_quests
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = character_id AND c.owner_id = auth.uid()));
DROP POLICY IF EXISTS quest_progress_events_read_own
  ON public.quest_progress_events;
CREATE POLICY quest_progress_events_read_own ON public.quest_progress_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = character_id AND c.owner_id = auth.uid()));

-- 4. Helpers internos ----------------------------------------------------------
-- Concede XP com level up determinístico (mesma regra do SQL 0010).
CREATE OR REPLACE FUNCTION public.eldoria_grant_experience(
  p_character_id uuid, p_xp integer)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hero public.characters;
  attrs public.character_attributes;
  growth record;
  new_level integer;
  levels_gained integer := 0;
BEGIN
  IF p_xp IS NULL OR p_xp <= 0 THEN RETURN 0; END IF;
  SELECT * INTO hero FROM public.characters WHERE id = p_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem não encontrado'; END IF;
  attrs := public.ensure_character_attributes(hero.id);
  SELECT * INTO attrs FROM public.character_attributes
   WHERE character_id = hero.id FOR UPDATE;
  UPDATE public.character_attributes
     SET experience = experience + p_xp, updated_at = now()
   WHERE character_id = hero.id RETURNING * INTO attrs;
  new_level := hero.level;
  WHILE new_level < 60
    AND attrs.experience >= public.eldoria_xp_required_for_level(new_level + 1) LOOP
    new_level := new_level + 1;
    levels_gained := levels_gained + 1;
  END LOOP;
  IF levels_gained > 0 THEN
    SELECT * INTO growth FROM public.eldoria_class_attribute_growth(hero.class_id);
    UPDATE public.characters SET level = new_level WHERE id = hero.id;
    UPDATE public.character_attributes SET
      strength = LEAST(40, strength + growth.strength * levels_gained),
      dexterity = LEAST(40, dexterity + growth.dexterity * levels_gained),
      constitution = LEAST(40, constitution + growth.constitution * levels_gained),
      intelligence = LEAST(40, intelligence + growth.intelligence * levels_gained),
      wisdom = LEAST(40, wisdom + growth.wisdom * levels_gained),
      charisma = LEAST(40, charisma + growth.charisma * levels_gained),
      updated_at = now()
     WHERE character_id = hero.id;
  END IF;
  RETURN levels_gained;
END; $$;
REVOKE ALL ON FUNCTION public.eldoria_grant_experience(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_grant_experience(uuid, integer)
  TO service_role;

-- Visão de uma missão para um personagem (estado derivado incluído).
CREATE OR REPLACE FUNCTION public.eldoria_quest_view(
  p_character_id uuid, p_quest_id text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hero public.characters;
  quest public.quests;
  state public.character_quests;
  hero_location text;
  derived_status text;
  block_reason text;
BEGIN
  SELECT * INTO hero FROM public.characters WHERE id = p_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem não encontrado'; END IF;
  SELECT * INTO quest FROM public.quests WHERE id = p_quest_id AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missão não encontrada'; END IF;
  SELECT * INTO state FROM public.character_quests
   WHERE character_id = p_character_id AND quest_id = p_quest_id;
  SELECT location_id INTO hero_location FROM public.character_locations
   WHERE character_id = p_character_id;
  hero_location := COALESCE(hero_location, 'praca-do-juramento');

  derived_status := COALESCE(state.status, 'available');
  block_reason := CASE
    WHEN derived_status IN ('active', 'completed', 'claimed') THEN NULL
    WHEN hero.level < quest.required_level
      THEN format('Nível %s necessário', quest.required_level)
    WHEN hero_location <> quest.start_location_id
      THEN 'Vá até o local onde a missão é oferecida'
    ELSE NULL
  END;

  RETURN jsonb_build_object(
    'id', quest.id,
    'title', quest.title,
    'description', quest.description,
    'giver_name', quest.giver_name,
    'start_location_id', quest.start_location_id,
    'start_location_name',
      (SELECT name FROM public.locations WHERE id = quest.start_location_id),
    'required_level', quest.required_level,
    'objective_type', quest.objective_type,
    'objective_quantity', quest.objective_quantity,
    'progress', LEAST(COALESCE(state.progress, 0), quest.objective_quantity),
    'status', derived_status,
    'target_monster_id', quest.target_monster_id,
    'target_monster_name',
      (SELECT name FROM public.monsters WHERE id = quest.target_monster_id),
    'target_location_id', quest.target_location_id,
    'target_location_name',
      (SELECT name FROM public.locations WHERE id = quest.target_location_id),
    'target_item_id', quest.target_item_id,
    'target_item_name',
      (SELECT name FROM public.items WHERE id = quest.target_item_id),
    'reward_coins', quest.reward_coins,
    'reward_xp', quest.reward_xp,
    'reward_item_id', quest.reward_item_id,
    'reward_item_name',
      (SELECT name FROM public.items WHERE id = quest.reward_item_id),
    'reward_item_quantity', quest.reward_item_quantity,
    'can_accept', derived_status IN ('available', 'abandoned')
      AND block_reason IS NULL,
    'accept_block_reason', block_reason,
    'accepted_at', state.accepted_at,
    'completed_at', state.completed_at,
    'claimed_at', state.claimed_at,
    'abandoned_at', state.abandoned_at,
    'sort_order', quest.sort_order
  );
END; $$;
REVOKE ALL ON FUNCTION public.eldoria_quest_view(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_quest_view(uuid, text)
  TO service_role;

-- Sincroniza missões de entrega com o inventário real (ida e volta enquanto
-- não resgatada: gastar o item antes do resgate reabre o objetivo).
CREATE OR REPLACE FUNCTION public.eldoria_sync_deliver_quests(
  p_character_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.character_quests cq
     SET progress = LEAST(q.objective_quantity, COALESCE(inv.quantity, 0)),
         status = CASE
           WHEN COALESCE(inv.quantity, 0) >= q.objective_quantity
             THEN 'completed' ELSE 'active' END,
         completed_at = CASE
           WHEN COALESCE(inv.quantity, 0) >= q.objective_quantity
             THEN COALESCE(cq.completed_at, now()) ELSE NULL END,
         updated_at = now()
    FROM public.quests q
    LEFT JOIN public.character_inventory inv
      ON inv.character_id = cq.character_id AND inv.item_id = q.target_item_id
   WHERE cq.quest_id = q.id
     AND cq.character_id = p_character_id
     AND q.objective_type = 'deliver_item'
     AND cq.status IN ('active', 'completed');
END; $$;
REVOKE ALL ON FUNCTION public.eldoria_sync_deliver_quests(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_sync_deliver_quests(uuid)
  TO service_role;

-- 5. RPCs públicas --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_quests(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  hero_location text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  PERFORM public.eldoria_sync_deliver_quests(p_character_id);
  SELECT location_id INTO hero_location FROM public.character_locations
   WHERE character_id = p_character_id;
  hero_location := COALESCE(hero_location, 'praca-do-juramento');

  RETURN jsonb_build_object(
    'character', jsonb_build_object(
      'id', hero.id, 'name', hero.name, 'level', hero.level),
    'location', jsonb_build_object(
      'id', hero_location,
      'name', (SELECT name FROM public.locations WHERE id = hero_location)),
    'quests', COALESCE((
      SELECT jsonb_agg(
        public.eldoria_quest_view(p_character_id, q.id)
        ORDER BY q.sort_order, q.required_level, q.title)
        FROM public.quests q WHERE q.is_active
    ), '[]'::jsonb)
  );
END; $$;
REVOKE ALL ON FUNCTION public.get_quests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_quests(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_quest(
  p_character_id uuid, p_quest_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  quest public.quests;
  state public.character_quests;
  hero_location text;
  initial_progress integer := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters
   WHERE id = p_character_id AND owner_id = uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO quest FROM public.quests
   WHERE id = p_quest_id AND is_active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missão não encontrada'; END IF;
  IF hero.level < quest.required_level THEN
    RAISE EXCEPTION 'Nível % necessário para esta missão', quest.required_level;
  END IF;
  SELECT location_id INTO hero_location FROM public.character_locations
   WHERE character_id = p_character_id;
  hero_location := COALESCE(hero_location, 'praca-do-juramento');
  IF hero_location <> quest.start_location_id THEN
    RAISE EXCEPTION 'Você precisa estar no local onde a missão é oferecida';
  END IF;

  SELECT * INTO state FROM public.character_quests
   WHERE character_id = p_character_id AND quest_id = p_quest_id FOR UPDATE;
  IF FOUND AND state.status = 'active' THEN
    RAISE EXCEPTION 'Esta missão já está ativa';
  END IF;
  IF FOUND AND state.status = 'completed' THEN
    RAISE EXCEPTION 'Esta missão já foi concluída; resgate a recompensa';
  END IF;
  IF FOUND AND state.status = 'claimed' THEN
    RAISE EXCEPTION 'Esta missão já foi resgatada';
  END IF;

  IF quest.objective_type = 'deliver_item' THEN
    SELECT LEAST(quest.objective_quantity, COALESCE(quantity, 0))
      INTO initial_progress
      FROM public.character_inventory
     WHERE character_id = p_character_id AND item_id = quest.target_item_id;
    initial_progress := COALESCE(initial_progress, 0);
  END IF;

  INSERT INTO public.character_quests(
    character_id, quest_id, status, progress, accepted_at,
    completed_at, claimed_at, abandoned_at, updated_at)
  VALUES (
    p_character_id, p_quest_id,
    CASE WHEN initial_progress >= quest.objective_quantity
      THEN 'completed' ELSE 'active' END,
    initial_progress, now(),
    CASE WHEN initial_progress >= quest.objective_quantity
      THEN now() ELSE NULL END,
    NULL, NULL, now())
  ON CONFLICT (character_id, quest_id) DO UPDATE SET
    status = EXCLUDED.status,
    progress = EXCLUDED.progress,
    accepted_at = now(),
    completed_at = EXCLUDED.completed_at,
    claimed_at = NULL,
    abandoned_at = NULL,
    updated_at = now();

  RETURN public.eldoria_quest_view(p_character_id, p_quest_id);
END; $$;
REVOKE ALL ON FUNCTION public.accept_quest(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_quest(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.abandon_quest(
  p_character_id uuid, p_quest_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  state public.character_quests;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.characters
                  WHERE id = p_character_id AND owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO state FROM public.character_quests
   WHERE character_id = p_character_id AND quest_id = p_quest_id FOR UPDATE;
  IF NOT FOUND OR state.status <> 'active' THEN
    RAISE EXCEPTION 'Somente missões ativas podem ser abandonadas';
  END IF;
  UPDATE public.character_quests
     SET status = 'abandoned', progress = 0, abandoned_at = now(),
         completed_at = NULL, updated_at = now()
   WHERE character_id = p_character_id AND quest_id = p_quest_id;
  RETURN public.eldoria_quest_view(p_character_id, p_quest_id);
END; $$;
REVOKE ALL ON FUNCTION public.abandon_quest(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abandon_quest(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_quest(
  p_character_id uuid, p_quest_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  quest public.quests;
  state public.character_quests;
  inventory_row public.character_inventory;
  levels_gained integer := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  PERFORM 1 FROM public.characters
   WHERE id = p_character_id AND owner_id = uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  SELECT * INTO quest FROM public.quests
   WHERE id = p_quest_id AND is_active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missão não encontrada'; END IF;

  PERFORM public.eldoria_sync_deliver_quests(p_character_id);
  SELECT * INTO state FROM public.character_quests
   WHERE character_id = p_character_id AND quest_id = p_quest_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missão não aceita'; END IF;
  IF state.status = 'claimed' THEN
    RAISE EXCEPTION 'Esta recompensa já foi resgatada';
  END IF;
  IF state.status <> 'completed'
     OR state.progress < quest.objective_quantity THEN
    RAISE EXCEPTION 'Esta missão ainda não foi concluída';
  END IF;

  -- Marca resgatada antes de consumir/entregar itens: o trigger de
  -- inventário não reabre missão já resgatada e retry não duplica.
  UPDATE public.character_quests
     SET status = 'claimed', claimed_at = now(), updated_at = now()
   WHERE character_id = p_character_id AND quest_id = p_quest_id
     AND status = 'completed';
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta recompensa já foi resgatada'; END IF;

  IF quest.objective_type = 'deliver_item' THEN
    SELECT * INTO inventory_row FROM public.character_inventory
     WHERE character_id = p_character_id AND item_id = quest.target_item_id
     FOR UPDATE;
    IF NOT FOUND OR inventory_row.quantity < quest.objective_quantity THEN
      RAISE EXCEPTION 'Você não tem os itens exigidos para a entrega';
    END IF;
    IF inventory_row.quantity = quest.objective_quantity THEN
      DELETE FROM public.character_inventory WHERE id = inventory_row.id;
    ELSE
      UPDATE public.character_inventory
         SET quantity = quantity - quest.objective_quantity
       WHERE id = inventory_row.id;
    END IF;
  END IF;

  IF quest.reward_coins > 0 THEN
    INSERT INTO public.character_wallets(character_id, amount)
    VALUES (p_character_id, quest.reward_coins)
    ON CONFLICT (character_id) DO UPDATE
      SET amount = public.character_wallets.amount + EXCLUDED.amount,
          updated_at = now();
  END IF;

  IF quest.reward_item_id IS NOT NULL THEN
    INSERT INTO public.character_inventory(character_id, item_id, quantity)
    VALUES (p_character_id, quest.reward_item_id, quest.reward_item_quantity)
    ON CONFLICT (character_id, item_id) DO UPDATE
      SET quantity = public.character_inventory.quantity + EXCLUDED.quantity;
  END IF;

  IF quest.reward_xp > 0 THEN
    levels_gained := public.eldoria_grant_experience(
      p_character_id, quest.reward_xp);
  END IF;

  INSERT INTO public.character_transactions(
    from_character_id, to_character_id, amount, item_id, kind)
  VALUES (NULL, p_character_id, quest.reward_coins,
          quest.reward_item_id, 'recompensa');

  RETURN jsonb_build_object(
    'quest', public.eldoria_quest_view(p_character_id, p_quest_id),
    'reward', jsonb_build_object(
      'coins', quest.reward_coins,
      'xp', quest.reward_xp,
      'levels_gained', levels_gained,
      'item_id', quest.reward_item_id,
      'item_name', (SELECT name FROM public.items
                     WHERE id = quest.reward_item_id),
      'item_quantity', quest.reward_item_quantity)
  );
END; $$;
REVOKE ALL ON FUNCTION public.claim_quest(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_quest(uuid, text) TO authenticated;

-- 6. Progresso por eventos reais ----------------------------------------------
-- Vitória PvE por morte (nunca fuga): +1 nas missões ativas daquele monstro.
CREATE OR REPLACE FUNCTION public.advance_quests_on_combat_completion()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  loser public.combat_participants;
  quest_row record;
  inserted_key text;
BEGIN
  IF OLD.status <> 'active' OR NEW.status <> 'completed'
     OR NEW.combat_kind <> 'pve' OR NEW.monster_id IS NULL
     OR NEW.winner_character_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT * INTO loser FROM public.combat_participants
   WHERE combat_id = NEW.id AND participant_kind = 'monster';
  IF loser.id IS NULL OR loser.is_alive OR loser.is_fled THEN
    RETURN NEW;
  END IF;

  FOR quest_row IN
    SELECT cq.quest_id, q.objective_quantity
      FROM public.character_quests cq
      JOIN public.quests q ON q.id = cq.quest_id
     WHERE cq.character_id = NEW.winner_character_id
       AND cq.status = 'active'
       AND q.is_active
       AND q.objective_type = 'defeat_monster'
       AND q.target_monster_id = NEW.monster_id
     FOR UPDATE OF cq
  LOOP
    inserted_key := NULL;
    INSERT INTO public.quest_progress_events(event_key, character_id, quest_id)
    VALUES ('combat:' || NEW.id::text || ':' || quest_row.quest_id,
            NEW.winner_character_id, quest_row.quest_id)
    ON CONFLICT (event_key) DO NOTHING
    RETURNING event_key INTO inserted_key;
    IF inserted_key IS NOT NULL THEN
      UPDATE public.character_quests
         SET progress = LEAST(quest_row.objective_quantity, progress + 1),
             status = CASE
               WHEN progress + 1 >= quest_row.objective_quantity
                 THEN 'completed' ELSE 'active' END,
             completed_at = CASE
               WHEN progress + 1 >= quest_row.objective_quantity
                 THEN COALESCE(completed_at, now()) ELSE completed_at END,
             updated_at = now()
       WHERE character_id = NEW.winner_character_id
         AND quest_id = quest_row.quest_id
         AND status = 'active';
    END IF;
  END LOOP;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.advance_quests_on_combat_completion()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS combats_advance_quests ON public.combats;
CREATE TRIGGER combats_advance_quests
  AFTER UPDATE OF status, winner_character_id ON public.combats
  FOR EACH ROW EXECUTE FUNCTION public.advance_quests_on_combat_completion();

-- Chegada a um local conclui missões de visita ativas daquele destino.
CREATE OR REPLACE FUNCTION public.advance_quests_on_arrival()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.character_quests cq
     SET progress = q.objective_quantity,
         status = 'completed',
         completed_at = COALESCE(cq.completed_at, now()),
         updated_at = now()
    FROM public.quests q
   WHERE cq.quest_id = q.id
     AND cq.character_id = NEW.character_id
     AND cq.status = 'active'
     AND q.is_active
     AND q.objective_type = 'visit_location'
     AND q.target_location_id = NEW.location_id;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.advance_quests_on_arrival()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS character_locations_advance_quests
  ON public.character_locations;
CREATE TRIGGER character_locations_advance_quests
  AFTER INSERT OR UPDATE OF location_id ON public.character_locations
  FOR EACH ROW EXECUTE FUNCTION public.advance_quests_on_arrival();

-- Inventário real sincroniza missões de entrega.
CREATE OR REPLACE FUNCTION public.sync_quests_on_inventory_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.eldoria_sync_deliver_quests(
    COALESCE(NEW.character_id, OLD.character_id));
  RETURN COALESCE(NEW, OLD);
END; $$;
REVOKE ALL ON FUNCTION public.sync_quests_on_inventory_change()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS character_inventory_sync_quests
  ON public.character_inventory;
CREATE TRIGGER character_inventory_sync_quests
  AFTER INSERT OR UPDATE OR DELETE ON public.character_inventory
  FOR EACH ROW EXECUTE FUNCTION public.sync_quests_on_inventory_change();

NOTIFY pgrst, 'reload schema';
COMMIT;
