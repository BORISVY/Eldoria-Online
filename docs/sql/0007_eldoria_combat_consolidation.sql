-- Eldoria — Consolidação do combate 1v1
-- Aplicar DEPOIS de 0002 (mundo) e 0004 (combate), pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão (ver AGENTS.md).
-- Idempotente: pode ser executado mais de uma vez. Não usa characters.max_hp
-- (coluna inexistente): o HP máximo é derivado no backend de classe + nível.

BEGIN;
LOCK TABLE public.combats, public.combat_participants,
  public.combat_actions, public.combat_log IN EXCLUSIVE MODE;

-- 1. Colunas de turno/rodada/versão e snapshots ----------------------------
ALTER TABLE public.combats
  ADD COLUMN IF NOT EXISTS current_turn_character_id uuid
    REFERENCES public.characters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS current_round integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS version bigint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.combat_participants
  ADD COLUMN IF NOT EXISTS character_name text,
  ADD COLUMN IF NOT EXISTS class_id text,
  ADD COLUMN IF NOT EXISTS level integer,
  ADD COLUMN IF NOT EXISTS turn_order integer;

ALTER TABLE public.combat_actions
  ADD COLUMN IF NOT EXISTS round_number integer,
  ADD COLUMN IF NOT EXISTS turn_version bigint;

-- Backfill de snapshots a partir do personagem atual (combates legados).
UPDATE public.combat_participants cp
   SET character_name = left(COALESCE(NULLIF(cp.character_name, ''), c.name, 'Aventureiro'), 60),
       class_id = left(COALESCE(NULLIF(cp.class_id, ''), c.class_id, 'warrior'), 40),
       level = COALESCE(cp.level, GREATEST(1, LEAST(60, c.level)))
  FROM public.characters c
 WHERE c.id = cp.character_id;

-- Saneia HP legado antes das constraints.
UPDATE public.combat_participants
   SET current_hp = LEAST(current_hp, max_hp),
       is_alive = (LEAST(current_hp, max_hp) > 0 AND is_alive);

-- Remove participantes duplicados legados, mantendo o registro mais antigo.
DELETE FROM public.combat_participants cp
 USING public.combat_participants keep
 WHERE cp.combat_id = keep.combat_id
   AND cp.character_id = keep.character_id
   AND (cp.joined_at, cp.id) > (keep.joined_at, keep.id);

-- Ordem de turno determinística: iniciativa desc, character_id asc.
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY combat_id
           ORDER BY initiative DESC, character_id ASC
         )::integer AS rn
    FROM public.combat_participants
)
UPDATE public.combat_participants cp
   SET turn_order = ranked.rn
  FROM ranked
 WHERE ranked.id = cp.id
   AND cp.turn_order IS DISTINCT FROM ranked.rn;

-- Encerra combates ativos legados inválidos/terminais para não travar os
-- personagens (o 0004 não encerrava 1v1 por morte/fuga e permitia duplicados).
WITH stats AS (
  SELECT cb.id,
         count(cp.id) AS participant_count,
         count(cp.id) FILTER (WHERE cp.is_alive AND NOT cp.is_fled) AS active_count,
         (array_agg(cp.character_id) FILTER (WHERE cp.is_alive AND NOT cp.is_fled))[1]
           AS sole_active_id,
         bool_or(cp.is_fled AND cp.is_alive) AS someone_fled_alive
    FROM public.combats cb
    LEFT JOIN public.combat_participants cp ON cp.combat_id = cb.id
   WHERE cb.status = 'active'
   GROUP BY cb.id
)
UPDATE public.combats cb
   SET status = CASE
                  WHEN stats.participant_count = 2 AND stats.active_count = 1
                       AND stats.someone_fled_alive THEN 'fled'
                  ELSE 'completed'
                END,
       winner_character_id = CASE
                               WHEN stats.participant_count = 2 AND stats.active_count = 1
                                 THEN stats.sole_active_id
                               ELSE NULL
                             END,
       current_turn_character_id = NULL,
       version = cb.version + 1,
       ended_at = COALESCE(cb.ended_at, now()),
       updated_at = now()
  FROM stats
 WHERE cb.id = stats.id
   AND (stats.participant_count <> 2 OR stats.active_count <> 2);

-- Se um personagem legado ficou em vários combates ativos válidos, mantém o
-- mais antigo e encerra os demais sem vencedor.
UPDATE public.combats cb
   SET status = 'completed',
       winner_character_id = NULL,
       current_turn_character_id = NULL,
       version = cb.version + 1,
       ended_at = COALESCE(cb.ended_at, now()),
       updated_at = now()
 WHERE cb.status = 'active'
   AND EXISTS (
     SELECT 1
       FROM public.combat_participants mine
       JOIN public.combat_participants other_participant
         ON other_participant.character_id = mine.character_id
        AND other_participant.combat_id <> cb.id
       JOIN public.combats earlier
         ON earlier.id = other_participant.combat_id
        AND earlier.status = 'active'
        AND (earlier.started_at, earlier.id) < (cb.started_at, cb.id)
      WHERE mine.combat_id = cb.id
   );

-- Combate ativo legado sem turno explícito: primeiro participante ativo.
UPDATE public.combats cb
   SET current_turn_character_id = first_active.character_id,
       current_round = GREATEST(1, cb.current_round),
       version = GREATEST(1, cb.version),
       updated_at = now()
  FROM (
    SELECT DISTINCT ON (cp.combat_id) cp.combat_id, cp.character_id
      FROM public.combat_participants cp
     WHERE cp.is_alive AND NOT cp.is_fled
     ORDER BY cp.combat_id, cp.turn_order ASC, cp.character_id ASC
  ) first_active
 WHERE cb.id = first_active.combat_id
   AND cb.status = 'active'
   AND NOT EXISTS (
     SELECT 1 FROM public.combat_participants current_participant
      WHERE current_participant.combat_id = cb.id
        AND current_participant.character_id = cb.current_turn_character_id
        AND current_participant.is_alive
        AND NOT current_participant.is_fled
   );

UPDATE public.combat_actions
   SET damage = COALESCE(damage, 0),
       healed = COALESCE(healed, 0);

ALTER TABLE public.combat_participants
  ALTER COLUMN character_name SET NOT NULL,
  ALTER COLUMN class_id SET NOT NULL,
  ALTER COLUMN level SET NOT NULL,
  ALTER COLUMN turn_order SET NOT NULL;
ALTER TABLE public.combat_actions
  ALTER COLUMN damage SET NOT NULL,
  ALTER COLUMN healed SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'combats_current_round_positive' AND conrelid = 'public.combats'::regclass) THEN
    ALTER TABLE public.combats
      ADD CONSTRAINT combats_current_round_positive CHECK (current_round > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'combats_version_positive' AND conrelid = 'public.combats'::regclass) THEN
    ALTER TABLE public.combats
      ADD CONSTRAINT combats_version_positive CHECK (version > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'combat_participants_hp_within_max' AND conrelid = 'public.combat_participants'::regclass) THEN
    ALTER TABLE public.combat_participants
      ADD CONSTRAINT combat_participants_hp_within_max CHECK (current_hp <= max_hp);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'combat_participants_snapshot_valid' AND conrelid = 'public.combat_participants'::regclass) THEN
    ALTER TABLE public.combat_participants
      ADD CONSTRAINT combat_participants_snapshot_valid CHECK (
        char_length(character_name) BETWEEN 1 AND 60
        AND char_length(class_id) BETWEEN 1 AND 40
        AND level BETWEEN 1 AND 60
        AND turn_order > 0
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS combat_participants_unique_character
  ON public.combat_participants(combat_id, character_id);
CREATE UNIQUE INDEX IF NOT EXISTS combat_participants_unique_turn_order
  ON public.combat_participants(combat_id, turn_order);
CREATE INDEX IF NOT EXISTS combat_participants_active_character
  ON public.combat_participants(character_id, combat_id)
  WHERE is_alive AND NOT is_fled;
CREATE INDEX IF NOT EXISTS combats_active_turn
  ON public.combats(current_turn_character_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS combat_actions_combat_created
  ON public.combat_actions(combat_id, created_at, id);
CREATE INDEX IF NOT EXISTS combat_log_combat_created
  ON public.combat_log(combat_id, created_at, id);

-- 2. Regra de HP e autorização de leitura ----------------------------------
-- HP máximo determinístico por classe e nível. Espelhado em
-- src/features/combat/rules.ts (maxHpFor) apenas para exibição/testes;
-- o banco é a autoridade.
CREATE OR REPLACE FUNCTION public.eldoria_combat_max_hp(p_class_id text, p_level integer)
RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE lower(COALESCE(p_class_id, ''))
    WHEN 'warrior' THEN 42 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 6
    WHEN 'paladin' THEN 40 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 6
    WHEN 'archer'  THEN 34 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 5
    WHEN 'rogue'   THEN 32 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 5
    WHEN 'mage'    THEN 28 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 4
    ELSE 32 + (GREATEST(1, LEAST(60, COALESCE(p_level, 1))) - 1) * 5
  END;
$$;
REVOKE ALL ON FUNCTION public.eldoria_combat_max_hp(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eldoria_combat_max_hp(text, integer) TO authenticated, service_role;

-- Helper SECURITY DEFINER evita recursão de RLS ao liberar a leitura dos
-- dois participantes para qualquer dono de personagem participante.
CREATE OR REPLACE FUNCTION public.is_combat_participant_owner(p_combat_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
     WHERE cp.combat_id = p_combat_id
       AND c.owner_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.is_combat_participant_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_combat_participant_owner(uuid) TO authenticated, service_role;

ALTER TABLE public.combats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.combats, public.combat_participants,
  public.combat_actions, public.combat_log TO authenticated;
GRANT ALL ON public.combats, public.combat_participants,
  public.combat_actions, public.combat_log TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combats,
  public.combat_participants, public.combat_actions, public.combat_log
  FROM authenticated, anon;
REVOKE SELECT ON public.combats, public.combat_participants,
  public.combat_actions, public.combat_log FROM anon, PUBLIC;

-- Remove qualquer policy anterior (inclusive nomes criados pelo Lovable),
-- pois policies permissivas se combinam com OR.
DO $$
DECLARE
  policy_row record;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename IN ('combats', 'combat_participants', 'combat_actions', 'combat_log')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I',
                   policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  END LOOP;
END $$;

DROP POLICY IF EXISTS combats_read ON public.combats;
CREATE POLICY combats_read ON public.combats FOR SELECT TO authenticated
  USING (public.is_combat_participant_owner(id));

DROP POLICY IF EXISTS combat_participants_read ON public.combat_participants;
CREATE POLICY combat_participants_read ON public.combat_participants
  FOR SELECT TO authenticated
  USING (public.is_combat_participant_owner(combat_id));

DROP POLICY IF EXISTS combat_actions_read ON public.combat_actions;
CREATE POLICY combat_actions_read ON public.combat_actions
  FOR SELECT TO authenticated
  USING (public.is_combat_participant_owner(combat_id));

DROP POLICY IF EXISTS combat_log_read ON public.combat_log;
CREATE POLICY combat_log_read ON public.combat_log
  FOR SELECT TO authenticated
  USING (public.is_combat_participant_owner(combat_id));

-- 3. Lobby seguro: local, combate ativo e oponentes elegíveis -------------
-- Retorna somente dados públicos mínimos dos oponentes (sem owner_id).
CREATE OR REPLACE FUNCTION public.get_combat_lobby(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  hero_location_id text;
  hero_location_name text;
  active_combat_id uuid;
  opponents jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  SELECT * INTO hero
    FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT cl.location_id, l.name INTO hero_location_id, hero_location_name
    FROM public.character_locations cl
    JOIN public.locations l ON l.id = cl.location_id
   WHERE cl.character_id = p_character_id;

  SELECT cb.id INTO active_combat_id
    FROM public.combat_participants cp
    JOIN public.combats cb ON cb.id = cp.combat_id
   WHERE cp.character_id = p_character_id
     AND cb.status = 'active'
   ORDER BY cb.started_at DESC, cb.id DESC
   LIMIT 1;

  IF hero_location_id IS NULL OR active_combat_id IS NOT NULL THEN
    opponents := '[]'::jsonb;
  ELSE
    SELECT COALESCE(jsonb_agg(
             jsonb_build_object(
               'id', candidate.id,
               'name', candidate.name,
               'level', candidate.level,
               'class_id', candidate.class_id
             ) ORDER BY candidate.name ASC, candidate.id ASC
           ), '[]'::jsonb)
      INTO opponents
      FROM (
        SELECT c.id, c.name, c.level, c.class_id
          FROM public.character_locations cl
          JOIN public.characters c ON c.id = cl.character_id
         WHERE cl.location_id = hero_location_id
           AND c.id <> p_character_id
           AND c.owner_id <> uid
           AND NOT EXISTS (
             SELECT 1
               FROM public.combat_participants cp
               JOIN public.combats cb ON cb.id = cp.combat_id
              WHERE cp.character_id = c.id
                AND cb.status = 'active'
           )
         ORDER BY c.name ASC, c.id ASC
         LIMIT 50
      ) candidate;
  END IF;

  RETURN jsonb_build_object(
    'character', jsonb_build_object(
      'id', hero.id,
      'name', hero.name,
      'level', hero.level,
      'class_id', hero.class_id,
      'location_id', hero_location_id,
      'location_name', hero_location_name
    ),
    'active_combat_id', active_combat_id,
    'opponents', opponents
  );
END; $$;
REVOKE ALL ON FUNCTION public.get_combat_lobby(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_combat_lobby(uuid) TO authenticated;

-- 4. Estado completo e autorizado do combate -------------------------------
CREATE OR REPLACE FUNCTION public.get_combat_state(p_combat_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.is_combat_participant_owner(p_combat_id) THEN
    RAISE EXCEPTION 'Combate não encontrado';
  END IF;

  -- Uma única query: combate/participantes/ações/log vêm do mesmo snapshot.
  SELECT jsonb_build_object(
           'combat', to_jsonb(cb) || jsonb_build_object('location_name', l.name),
           'participants', COALESCE((
             SELECT jsonb_agg(to_jsonb(participant) ORDER BY participant.turn_order ASC)
               FROM (
                 SELECT cp.id, cp.combat_id, cp.character_id, cp.character_name,
                        cp.class_id, cp.level, cp.current_hp, cp.max_hp, cp.initiative,
                        cp.turn_order, cp.is_alive, cp.is_fled, cp.joined_at
                   FROM public.combat_participants cp
                  WHERE cp.combat_id = cb.id
               ) participant
           ), '[]'::jsonb),
           'actions', COALESCE((
             SELECT jsonb_agg(to_jsonb(action) ORDER BY action.created_at ASC, action.id ASC)
               FROM (
                 SELECT ca.id, ca.combat_id, ca.character_id, ca.action_type,
                        ca.target_character_id, ca.damage, ca.healed,
                        ca.round_number, ca.turn_version, ca.created_at
                   FROM public.combat_actions ca
                  WHERE ca.combat_id = cb.id
                  ORDER BY ca.created_at DESC, ca.id DESC
                  LIMIT 200
               ) action
           ), '[]'::jsonb),
           'logs', COALESCE((
             SELECT jsonb_agg(to_jsonb(log_entry) ORDER BY log_entry.created_at ASC, log_entry.id ASC)
               FROM (
                 SELECT cl.id, cl.combat_id, cl.message, cl.created_at
                   FROM public.combat_log cl
                  WHERE cl.combat_id = cb.id
                  ORDER BY cl.created_at DESC, cl.id DESC
                  LIMIT 200
               ) log_entry
           ), '[]'::jsonb)
         )
    INTO payload
    FROM public.combats cb
    LEFT JOIN public.locations l ON l.id = cb.location_id
   WHERE cb.id = p_combat_id;

  IF payload IS NULL THEN RAISE EXCEPTION 'Combate não encontrado'; END IF;
  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_combat_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_combat_state(uuid) TO authenticated;

-- 5. Iniciar combate 1v1 ----------------------------------------------------
-- Assinatura preservada de 0004. O local informado é apenas conferido:
-- a autoridade é character_locations dos dois personagens.
CREATE OR REPLACE FUNCTION public.start_combat(
  p_character_id uuid,
  p_opponent_character_id uuid,
  p_location_id text
) RETURNS public.combats
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  attacker public.characters;
  defender public.characters;
  attacker_location text;
  defender_location text;
  location_name text;
  combat_row public.combats;
  attacker_max_hp integer;
  defender_max_hp integer;
  attacker_init integer;
  defender_init integer;
  attacker_order integer;
  defender_order integer;
  first_character_id uuid;
  first_name text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_character_id IS NULL OR p_opponent_character_id IS NULL THEN
    RAISE EXCEPTION 'Personagem e oponente são obrigatórios';
  END IF;
  IF p_character_id = p_opponent_character_id THEN
    RAISE EXCEPTION 'Não é possível combater contra si mesmo';
  END IF;

  -- Trava os dois personagens em ordem determinística: serializa inícios
  -- concorrentes envolvendo qualquer um deles e evita deadlock.
  PERFORM 1 FROM public.characters
   WHERE id IN (p_character_id, p_opponent_character_id)
   ORDER BY id
   FOR UPDATE;

  SELECT * INTO attacker FROM public.characters WHERE id = p_character_id;
  IF NOT FOUND OR attacker.owner_id <> uid THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT * INTO defender FROM public.characters WHERE id = p_opponent_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oponente não encontrado'; END IF;
  IF defender.owner_id = uid THEN
    RAISE EXCEPTION 'Escolha um oponente de outra conta';
  END IF;

  PERFORM 1 FROM public.character_locations
   WHERE character_id IN (p_character_id, p_opponent_character_id)
   ORDER BY character_id
   FOR UPDATE;

  SELECT location_id INTO attacker_location
    FROM public.character_locations WHERE character_id = p_character_id;
  SELECT location_id INTO defender_location
    FROM public.character_locations WHERE character_id = p_opponent_character_id;

  IF attacker_location IS NULL OR defender_location IS NULL THEN
    RAISE EXCEPTION 'Um dos personagens ainda não está posicionado no mundo';
  END IF;
  IF attacker_location <> defender_location THEN
    RAISE EXCEPTION 'O oponente não está no mesmo local';
  END IF;
  IF p_location_id IS NOT NULL AND p_location_id <> '' AND p_location_id <> attacker_location THEN
    RAISE EXCEPTION 'O local informado não corresponde à posição real do personagem';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.combat_participants cp
      JOIN public.combats cb ON cb.id = cp.combat_id
     WHERE cp.character_id IN (p_character_id, p_opponent_character_id)
       AND cb.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Um dos personagens já está em um combate ativo';
  END IF;

  SELECT name INTO location_name FROM public.locations WHERE id = attacker_location;

  attacker_max_hp := public.eldoria_combat_max_hp(attacker.class_id, attacker.level);
  defender_max_hp := public.eldoria_combat_max_hp(defender.class_id, defender.level);
  attacker_init := 1 + floor(random() * 20)::integer;
  defender_init := 1 + floor(random() * 20)::integer;

  IF attacker_init > defender_init
     OR (attacker_init = defender_init AND attacker.id < defender.id) THEN
    attacker_order := 1;
    defender_order := 2;
    first_character_id := attacker.id;
    first_name := attacker.name;
  ELSE
    attacker_order := 2;
    defender_order := 1;
    first_character_id := defender.id;
    first_name := defender.name;
  END IF;

  INSERT INTO public.combats(
    location_id, status, current_turn_character_id, current_round, version, updated_at
  ) VALUES (
    attacker_location, 'active', first_character_id, 1, 1, now()
  ) RETURNING * INTO combat_row;

  INSERT INTO public.combat_participants(
    combat_id, character_id, character_name, class_id, level,
    current_hp, max_hp, initiative, turn_order, is_alive, is_fled
  ) VALUES
    (combat_row.id, attacker.id, left(attacker.name, 60), left(attacker.class_id, 40),
     GREATEST(1, LEAST(60, attacker.level)), attacker_max_hp, attacker_max_hp,
     attacker_init, attacker_order, true, false),
    (combat_row.id, defender.id, left(defender.name, 60), left(defender.class_id, 40),
     GREATEST(1, LEAST(60, defender.level)), defender_max_hp, defender_max_hp,
     defender_init, defender_order, true, false);

  INSERT INTO public.combat_log(combat_id, message)
  VALUES (
    combat_row.id,
    format('Combate iniciado entre %s e %s em %s. %s age primeiro.',
           attacker.name, defender.name, COALESCE(location_name, attacker_location), first_name)
  );

  RETURN combat_row;
END; $$;
REVOKE ALL ON FUNCTION public.start_combat(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_combat(uuid, uuid, text) TO authenticated;

-- 6. Executar ação ----------------------------------------------------------
-- Assinatura preservada de 0004. Somente attack/heal/flee nesta consolidação.
-- Heal aceita target NULL (UI antiga) ou o próprio personagem.
-- Attack aceita target NULL como o único oponente, ou o oponente explícito.
DROP FUNCTION IF EXISTS public.execute_combat_action(uuid, uuid, text, uuid);
CREATE FUNCTION public.execute_combat_action(
  p_combat_id uuid,
  p_character_id uuid,
  p_action_type text,
  p_target_character_id uuid,
  p_expected_version bigint DEFAULT NULL
) RETURNS public.combat_actions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  combat_row public.combats;
  actor public.combat_participants;
  opponent public.combat_participants;
  action_row public.combat_actions;
  participant_count integer;
  damage_amount integer := 0;
  healed_amount integer := 0;
  rolled_heal integer := 0;
  target_id uuid;
  log_msg text;
  next_round integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_action_type IS NULL OR p_action_type NOT IN ('attack', 'heal', 'flee') THEN
    RAISE EXCEPTION 'Tipo de ação inválido';
  END IF;

  -- A linha do combate serializa ações concorrentes dos dois jogadores.
  SELECT * INTO combat_row
    FROM public.combats
   WHERE id = p_combat_id
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Combate não encontrado'; END IF;
  IF combat_row.status <> 'active' THEN
    RAISE EXCEPTION 'Este combate já foi finalizado';
  END IF;
  IF p_expected_version IS NOT NULL AND p_expected_version <> combat_row.version THEN
    RAISE EXCEPTION 'O estado do combate mudou; atualize e tente novamente';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  PERFORM 1 FROM public.combat_participants
   WHERE combat_id = p_combat_id
   ORDER BY turn_order ASC, character_id ASC
   FOR UPDATE;

  SELECT count(*) INTO participant_count
    FROM public.combat_participants WHERE combat_id = p_combat_id;
  IF participant_count <> 2 THEN
    RAISE EXCEPTION 'Este combate não é um duelo 1v1 válido';
  END IF;

  SELECT * INTO actor
    FROM public.combat_participants
   WHERE combat_id = p_combat_id AND character_id = p_character_id;
  IF NOT FOUND OR NOT actor.is_alive OR actor.is_fled THEN
    RAISE EXCEPTION 'Personagem não pode agir neste combate';
  END IF;

  SELECT * INTO opponent
    FROM public.combat_participants
   WHERE combat_id = p_combat_id AND character_id <> p_character_id;
  IF NOT FOUND OR NOT opponent.is_alive OR opponent.is_fled THEN
    RAISE EXCEPTION 'Oponente não pode continuar neste combate';
  END IF;

  -- Fuga/desistência é permitida fora do turno para não travar o duelo
  -- quando o oponente abandona; ataque e cura exigem o turno do ator.
  IF p_action_type <> 'flee'
     AND combat_row.current_turn_character_id IS DISTINCT FROM p_character_id THEN
    RAISE EXCEPTION 'Não é o turno de %', actor.character_name;
  END IF;

  IF p_action_type = 'attack' THEN
    IF p_target_character_id IS NOT NULL
       AND p_target_character_id <> opponent.character_id THEN
      RAISE EXCEPTION 'Ataque só pode mirar o oponente';
    END IF;
    target_id := opponent.character_id;
    damage_amount := 6 + floor(random() * 6)::integer;

    UPDATE public.combat_participants
       SET current_hp = GREATEST(0, current_hp - damage_amount),
           is_alive = (current_hp - damage_amount > 0)
     WHERE combat_id = p_combat_id AND character_id = opponent.character_id
    RETURNING * INTO opponent;

    IF opponent.current_hp = 0 THEN
      log_msg := format('%s derrotou %s com %s de dano.',
                        actor.character_name, opponent.character_name, damage_amount);
    ELSE
      log_msg := format('%s atacou %s causando %s de dano.',
                        actor.character_name, opponent.character_name, damage_amount);
    END IF;
  ELSIF p_action_type = 'heal' THEN
    IF p_target_character_id IS NOT NULL
       AND p_target_character_id <> p_character_id THEN
      RAISE EXCEPTION 'Cura só pode mirar o próprio personagem';
    END IF;
    IF actor.current_hp >= actor.max_hp THEN
      RAISE EXCEPTION '%s já está com a vida cheia', actor.character_name;
    END IF;
    target_id := p_character_id;
    rolled_heal := 9 + floor(random() * 6)::integer;
    healed_amount := LEAST(rolled_heal, actor.max_hp - actor.current_hp);

    UPDATE public.combat_participants
       SET current_hp = current_hp + healed_amount
     WHERE combat_id = p_combat_id AND character_id = p_character_id
    RETURNING * INTO actor;

    log_msg := format('%s curou %s de vida.', actor.character_name, healed_amount);
  ELSE -- flee
    IF p_target_character_id IS NOT NULL
       AND p_target_character_id <> p_character_id THEN
      RAISE EXCEPTION 'Fuga não aceita alvo';
    END IF;
    target_id := NULL;

    UPDATE public.combat_participants
       SET is_fled = true
     WHERE combat_id = p_combat_id AND character_id = p_character_id
    RETURNING * INTO actor;

    log_msg := format('%s fugiu do combate. %s venceu.',
                      actor.character_name, opponent.character_name);
  END IF;

  INSERT INTO public.combat_actions(
    combat_id, character_id, action_type, target_character_id,
    damage, healed, round_number, turn_version
  ) VALUES (
    p_combat_id, p_character_id, p_action_type, target_id,
    damage_amount, healed_amount, combat_row.current_round, combat_row.version
  ) RETURNING * INTO action_row;

  INSERT INTO public.combat_log(combat_id, message) VALUES (p_combat_id, log_msg);

  IF p_action_type = 'flee' THEN
    UPDATE public.combats
       SET status = 'fled',
           winner_character_id = opponent.character_id,
           current_turn_character_id = NULL,
           version = version + 1,
           ended_at = now(),
           updated_at = now()
     WHERE id = p_combat_id;
  ELSIF p_action_type = 'attack' AND opponent.current_hp = 0 THEN
    UPDATE public.combats
       SET status = 'completed',
           winner_character_id = actor.character_id,
           current_turn_character_id = NULL,
           version = version + 1,
           ended_at = now(),
           updated_at = now()
     WHERE id = p_combat_id;
  ELSE
    next_round := combat_row.current_round
      + CASE WHEN opponent.turn_order = 1 THEN 1 ELSE 0 END;
    UPDATE public.combats
       SET current_turn_character_id = opponent.character_id,
           current_round = next_round,
           version = version + 1,
           updated_at = now()
     WHERE id = p_combat_id;
  END IF;

  RETURN action_row;
END; $$;
REVOKE ALL ON FUNCTION public.execute_combat_action(uuid, uuid, text, uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_combat_action(uuid, uuid, text, uuid, bigint) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
