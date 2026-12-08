-- Eldoria — Atributos, progressão e monstros PvE mínimos
-- Aplicar DEPOIS de 0002–0009, pelo Lovable/SQL editor.
-- Idempotente/transacional. Backend é autoridade: cliente não escreve
-- atributos, XP, monstros, participantes, ações ou recompensas.

BEGIN;
LOCK TABLE public.characters, public.combats, public.combat_participants,
  public.combat_actions, public.combat_rewards, public.combat_loot
  IN EXCLUSIVE MODE;

-- 1. Atributos/progressão e catálogo de monstros ---------------------------
CREATE TABLE IF NOT EXISTS public.character_attributes (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  strength integer NOT NULL CHECK (strength BETWEEN 1 AND 40),
  dexterity integer NOT NULL CHECK (dexterity BETWEEN 1 AND 40),
  constitution integer NOT NULL CHECK (constitution BETWEEN 1 AND 40),
  intelligence integer NOT NULL CHECK (intelligence BETWEEN 1 AND 40),
  wisdom integer NOT NULL CHECK (wisdom BETWEEN 1 AND 40),
  charisma integer NOT NULL CHECK (charisma BETWEEN 1 AND 40),
  experience bigint NOT NULL DEFAULT 0 CHECK (experience >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.monsters (
  id text PRIMARY KEY CHECK (char_length(id) BETWEEN 3 AND 60),
  location_id text NOT NULL REFERENCES public.locations(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text NOT NULL CHECK (char_length(description) <= 500),
  level integer NOT NULL CHECK (level BETWEEN 1 AND 60),
  max_hp integer NOT NULL CHECK (max_hp BETWEEN 1 AND 10000),
  strength integer NOT NULL CHECK (strength BETWEEN 1 AND 40),
  dexterity integer NOT NULL CHECK (dexterity BETWEEN 1 AND 40),
  constitution integer NOT NULL CHECK (constitution BETWEEN 1 AND 40),
  intelligence integer NOT NULL CHECK (intelligence BETWEEN 1 AND 40),
  wisdom integer NOT NULL CHECK (wisdom BETWEEN 1 AND 40),
  charisma integer NOT NULL CHECK (charisma BETWEEN 1 AND 40),
  xp_reward integer NOT NULL CHECK (xp_reward BETWEEN 0 AND 100000),
  coins_reward bigint NOT NULL DEFAULT 0 CHECK (coins_reward BETWEEN 0 AND 100000),
  loot_item_id text REFERENCES public.items(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS monsters_location_active
  ON public.monsters(location_id, level) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.combat_xp_awards (
  combat_id uuid PRIMARY KEY REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  xp integer NOT NULL CHECK (xp >= 0),
  levels_gained integer NOT NULL DEFAULT 0 CHECK (levels_gained >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_xp_awards_character
  ON public.combat_xp_awards(character_id, created_at DESC);

-- 2. Participante monstro no mesmo motor 1v1 --------------------------------
ALTER TABLE public.combats
  ADD COLUMN IF NOT EXISTS combat_kind text NOT NULL DEFAULT 'pvp',
  ADD COLUMN IF NOT EXISTS monster_id text REFERENCES public.monsters(id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='combats_kind_valid' AND conrelid='public.combats'::regclass) THEN
    ALTER TABLE public.combats ADD CONSTRAINT combats_kind_valid CHECK (combat_kind IN ('pvp','pve'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='combats_monster_kind_coherent' AND conrelid='public.combats'::regclass) THEN
    ALTER TABLE public.combats ADD CONSTRAINT combats_monster_kind_coherent
      CHECK ((combat_kind='pve' AND monster_id IS NOT NULL) OR (combat_kind='pvp' AND monster_id IS NULL));
  END IF;
END $$;

ALTER TABLE public.combat_participants
  ALTER COLUMN character_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS participant_kind text NOT NULL DEFAULT 'character',
  ADD COLUMN IF NOT EXISTS monster_id text REFERENCES public.monsters(id),
  ADD COLUMN IF NOT EXISTS strength integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS dexterity integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS constitution integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS intelligence integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS wisdom integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS charisma integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS xp_reward integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coins_reward bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loot_item_id text REFERENCES public.items(id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='combat_participants_kind_coherent' AND conrelid='public.combat_participants'::regclass) THEN
    ALTER TABLE public.combat_participants ADD CONSTRAINT combat_participants_kind_coherent CHECK (
      (participant_kind='character' AND character_id IS NOT NULL AND monster_id IS NULL)
      OR (participant_kind='monster' AND character_id IS NULL AND monster_id IS NOT NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='combat_participants_attributes_valid' AND conrelid='public.combat_participants'::regclass) THEN
    ALTER TABLE public.combat_participants ADD CONSTRAINT combat_participants_attributes_valid CHECK (
      strength BETWEEN 1 AND 40 AND dexterity BETWEEN 1 AND 40
      AND constitution BETWEEN 1 AND 40 AND intelligence BETWEEN 1 AND 40
      AND wisdom BETWEEN 1 AND 40 AND charisma BETWEEN 1 AND 40
      AND xp_reward >= 0 AND coins_reward >= 0
    );
  END IF;
END $$;

ALTER TABLE public.combat_actions
  ALTER COLUMN character_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS participant_id uuid REFERENCES public.combat_participants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_participant_id uuid REFERENCES public.combat_participants(id) ON DELETE SET NULL;
ALTER TABLE public.combat_loot
  ALTER COLUMN dropped_by_character_id DROP NOT NULL;

-- 3. Regras determinísticas de atributos/XP ----------------------------------
CREATE OR REPLACE FUNCTION public.eldoria_attribute_modifier(p_value integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT GREATEST(-2, LEAST(6, floor((GREATEST(1,LEAST(40,COALESCE(p_value,10))) - 10) / 2.0)::integer));
$$;

CREATE OR REPLACE FUNCTION public.eldoria_xp_required_for_level(p_level integer)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT (100::bigint * (GREATEST(1,LEAST(60,COALESCE(p_level,1))) - 1)
          * (GREATEST(1,LEAST(60,COALESCE(p_level,1))) - 1));
$$;

CREATE OR REPLACE FUNCTION public.eldoria_class_attributes(p_class_id text, p_level integer)
RETURNS TABLE(strength integer, dexterity integer, constitution integer,
              intelligence integer, wisdom integer, charisma integer)
LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  WITH params AS (SELECT GREATEST(1,LEAST(60,COALESCE(p_level,1))) - 1 AS steps)
  SELECT
    LEAST(40, base.strength + growth.strength * params.steps),
    LEAST(40, base.dexterity + growth.dexterity * params.steps),
    LEAST(40, base.constitution + growth.constitution * params.steps),
    LEAST(40, base.intelligence + growth.intelligence * params.steps),
    LEAST(40, base.wisdom + growth.wisdom * params.steps),
    LEAST(40, base.charisma + growth.charisma * params.steps)
  FROM params,
  LATERAL (SELECT * FROM (VALUES
    ('warrior',16,12,15,8,10,10), ('paladin',14,10,14,9,14,14),
    ('archer',11,16,12,10,13,10), ('rogue',10,16,11,13,10,14),
    ('mage',8,11,10,16,14,10)
  ) AS v(class_id,strength,dexterity,constitution,intelligence,wisdom,charisma)
  WHERE v.class_id = CASE WHEN lower(COALESCE(p_class_id,'')) IN ('warrior','paladin','archer','rogue','mage')
                          THEN lower(p_class_id) ELSE 'warrior' END) base,
  LATERAL (SELECT * FROM (VALUES
    ('warrior',2,0,1,0,0,0), ('paladin',1,0,1,0,1,0),
    ('archer',0,2,0,0,1,0), ('rogue',0,2,0,1,0,0),
    ('mage',0,0,0,2,1,0)
  ) AS v(class_id,strength,dexterity,constitution,intelligence,wisdom,charisma)
  WHERE v.class_id = base.class_id) growth;
$$;

CREATE OR REPLACE FUNCTION public.eldoria_class_attribute_growth(p_class_id text)
RETURNS TABLE(strength integer, dexterity integer, constitution integer,
              intelligence integer, wisdom integer, charisma integer)
LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT v.strength,v.dexterity,v.constitution,v.intelligence,v.wisdom,v.charisma
  FROM (VALUES
    ('warrior',2,0,1,0,0,0), ('paladin',1,0,1,0,1,0),
    ('archer',0,2,0,0,1,0), ('rogue',0,2,0,1,0,0),
    ('mage',0,0,0,2,1,0)
  ) AS v(class_id,strength,dexterity,constitution,intelligence,wisdom,charisma)
  WHERE v.class_id = CASE WHEN lower(COALESCE(p_class_id,'')) IN ('warrior','paladin','archer','rogue','mage')
                          THEN lower(p_class_id) ELSE 'warrior' END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_character_attributes(p_character_id uuid)
RETURNS public.character_attributes
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE hero public.characters; result public.character_attributes;
BEGIN
  SELECT * INTO hero FROM public.characters WHERE id=p_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem não encontrado'; END IF;
  INSERT INTO public.character_attributes(
    character_id,strength,dexterity,constitution,intelligence,wisdom,charisma,experience)
  SELECT hero.id,a.strength,a.dexterity,a.constitution,a.intelligence,a.wisdom,a.charisma,
         public.eldoria_xp_required_for_level(hero.level)
    FROM public.eldoria_class_attributes(hero.class_id,hero.level) a
  ON CONFLICT (character_id) DO NOTHING;
  SELECT * INTO result FROM public.character_attributes WHERE character_id=p_character_id;
  RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.assign_character_attributes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.ensure_character_attributes(NEW.id);
  RETURN NEW;
END; $$;

-- Backfill idempotente (não sobrescreve progressão já existente).
INSERT INTO public.character_attributes(
  character_id,strength,dexterity,constitution,intelligence,wisdom,charisma,experience)
SELECT c.id,a.strength,a.dexterity,a.constitution,a.intelligence,a.wisdom,a.charisma,
       public.eldoria_xp_required_for_level(c.level)
  FROM public.characters c
  CROSS JOIN LATERAL public.eldoria_class_attributes(c.class_id,c.level) a
ON CONFLICT (character_id) DO NOTHING;

DROP TRIGGER IF EXISTS characters_assign_attributes ON public.characters;
CREATE TRIGGER characters_assign_attributes AFTER INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.assign_character_attributes();

-- Snapshot de atributos para participantes legados ainda em combate.
UPDATE public.combat_participants cp
   SET strength=a.strength, dexterity=a.dexterity, constitution=a.constitution,
       intelligence=a.intelligence, wisdom=a.wisdom, charisma=a.charisma
  FROM public.character_attributes a
 WHERE a.character_id=cp.character_id AND cp.participant_kind='character';

-- 4. Seed de monstros (locais reais, fora dos pontos seguros iniciais) -------
INSERT INTO public.monsters(
  id,location_id,name,description,level,max_hp,strength,dexterity,constitution,
  intelligence,wisdom,charisma,xp_reward,coins_reward,loot_item_id,is_active)
VALUES
  ('lobo-sussurrante','floresta-sussurrante','Lobo Sussurrante','Um lobo magro que repete o nome de quem entra na mata.',1,30,13,14,11,4,12,6,45,12,NULL,true),
  ('esqueleto-de-aether','ruinas-de-aether','Esqueleto de Aether','Ossos de um guarda imperial ainda preso ao juramento.',2,38,14,11,13,6,8,5,70,20,NULL,true),
  ('caranguejo-de-ferro','praia-dos-naufragios','Caranguejo de Ferro','Pinças cobertas por placas de navios naufragados.',2,44,15,9,15,3,9,5,75,24,NULL,true),
  ('serpente-vitrificada','lago-vitrificado','Serpente Vitrificada','Escamas de vidro negro deslizam sob a superfície imóvel.',3,52,15,15,13,7,12,8,110,35,'pocao-de-cura-menor',true),
  ('espectro-do-farol','farol-partido','Espectro do Farol','A luz partida ganhou forma e fome.',4,58,12,16,12,15,14,12,150,50,'pocao-de-cura-menor',true),
  ('guardiao-dos-ecos','caverna-dos-ecos','Guardião dos Ecos','Cada golpe retorna como uma voz antiga da caverna.',5,78,18,12,17,12,15,10,220,80,'pocao-de-cura-menor',true)
ON CONFLICT (id) DO UPDATE SET
  location_id=EXCLUDED.location_id, name=EXCLUDED.name, description=EXCLUDED.description,
  level=EXCLUDED.level, max_hp=EXCLUDED.max_hp, strength=EXCLUDED.strength,
  dexterity=EXCLUDED.dexterity, constitution=EXCLUDED.constitution,
  intelligence=EXCLUDED.intelligence, wisdom=EXCLUDED.wisdom, charisma=EXCLUDED.charisma,
  xp_reward=EXCLUDED.xp_reward, coins_reward=EXCLUDED.coins_reward,
  loot_item_id=EXCLUDED.loot_item_id, is_active=true, updated_at=now();

-- 5. RLS: leitura mínima, nenhuma escrita direta do cliente ------------------
ALTER TABLE public.character_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monsters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_xp_awards ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_attributes, public.monsters, public.combat_xp_awards TO authenticated;
GRANT ALL ON public.character_attributes, public.monsters, public.combat_xp_awards TO service_role;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.character_attributes, public.monsters, public.combat_xp_awards FROM authenticated,anon;
REVOKE SELECT ON public.character_attributes, public.monsters, public.combat_xp_awards FROM anon,PUBLIC;

DROP POLICY IF EXISTS character_attributes_read_own ON public.character_attributes;
CREATE POLICY character_attributes_read_own ON public.character_attributes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id=character_id AND c.owner_id=auth.uid()));
DROP POLICY IF EXISTS monsters_read_active ON public.monsters;
CREATE POLICY monsters_read_active ON public.monsters FOR SELECT TO authenticated USING (is_active);
DROP POLICY IF EXISTS combat_xp_awards_read_own ON public.combat_xp_awards;
CREATE POLICY combat_xp_awards_read_own ON public.combat_xp_awards FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id=character_id AND c.owner_id=auth.uid()));

REVOKE ALL ON FUNCTION public.eldoria_attribute_modifier(integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.eldoria_xp_required_for_level(integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.eldoria_class_attributes(text,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.eldoria_class_attribute_growth(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ensure_character_attributes(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.assign_character_attributes() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_attribute_modifier(integer) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.eldoria_xp_required_for_level(integer) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.eldoria_class_attributes(text,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.eldoria_class_attribute_growth(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.ensure_character_attributes(uuid) TO service_role;

-- 6. Progressão do personagem -------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_character_progression(p_character_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); hero public.characters; attrs public.character_attributes;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters WHERE id=p_character_id AND owner_id=uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;
  attrs := public.ensure_character_attributes(p_character_id);
  RETURN jsonb_build_object(
    'character_id',hero.id,'level',hero.level,'experience',attrs.experience,
    'xp_for_current_level',public.eldoria_xp_required_for_level(hero.level),
    'xp_for_next_level',CASE WHEN hero.level>=60 THEN NULL
                             ELSE public.eldoria_xp_required_for_level(hero.level+1) END,
    'attributes',jsonb_build_object(
      'strength',attrs.strength,'dexterity',attrs.dexterity,'constitution',attrs.constitution,
      'intelligence',attrs.intelligence,'wisdom',attrs.wisdom,'charisma',attrs.charisma));
END; $$;
REVOKE ALL ON FUNCTION public.get_character_progression(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_character_progression(uuid) TO authenticated;

-- 7. Lobby com progressão e monstros do local ---------------------------------
CREATE OR REPLACE FUNCTION public.get_combat_lobby(p_character_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid:=auth.uid(); hero public.characters; attrs public.character_attributes;
  hero_location_id text; hero_location_name text; active_combat_id uuid;
  opponents jsonb; local_monsters jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero FROM public.characters WHERE id=p_character_id AND owner_id=uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;
  attrs := public.ensure_character_attributes(p_character_id);
  SELECT cl.location_id,l.name INTO hero_location_id,hero_location_name
    FROM public.character_locations cl JOIN public.locations l ON l.id=cl.location_id
   WHERE cl.character_id=p_character_id;
  SELECT cb.id INTO active_combat_id
    FROM public.combat_participants cp JOIN public.combats cb ON cb.id=cp.combat_id
   WHERE cp.character_id=p_character_id AND cb.status='active'
   ORDER BY cb.started_at DESC,cb.id DESC LIMIT 1;

  IF hero_location_id IS NULL OR active_combat_id IS NOT NULL THEN
    opponents:='[]'::jsonb; local_monsters:='[]'::jsonb;
  ELSE
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id',candidate.id,'name',candidate.name,'level',candidate.level,'class_id',candidate.class_id)
      ORDER BY candidate.name,candidate.id),'[]'::jsonb) INTO opponents
    FROM (SELECT c.id,c.name,c.level,c.class_id
            FROM public.character_locations cl JOIN public.characters c ON c.id=cl.character_id
           WHERE cl.location_id=hero_location_id AND c.id<>p_character_id AND c.owner_id<>uid
             AND NOT EXISTS (SELECT 1 FROM public.combat_participants cp
                              JOIN public.combats cb ON cb.id=cp.combat_id
                             WHERE cp.character_id=c.id AND cb.status='active')
           ORDER BY c.name,c.id LIMIT 50) candidate;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id',m.id,'name',m.name,'description',m.description,'level',m.level,'max_hp',m.max_hp,
      'xp_reward',m.xp_reward,'coins_reward',m.coins_reward)
      ORDER BY m.level,m.name,m.id),'[]'::jsonb) INTO local_monsters
      FROM public.monsters m WHERE m.location_id=hero_location_id AND m.is_active;
  END IF;

  RETURN jsonb_build_object(
    'character',jsonb_build_object(
      'id',hero.id,'name',hero.name,'level',hero.level,'class_id',hero.class_id,
      'location_id',hero_location_id,'location_name',hero_location_name,
      'experience',attrs.experience,
      'xp_for_current_level',public.eldoria_xp_required_for_level(hero.level),
      'xp_for_next_level',CASE WHEN hero.level>=60 THEN NULL ELSE public.eldoria_xp_required_for_level(hero.level+1) END,
      'attributes',jsonb_build_object('strength',attrs.strength,'dexterity',attrs.dexterity,
        'constitution',attrs.constitution,'intelligence',attrs.intelligence,
        'wisdom',attrs.wisdom,'charisma',attrs.charisma)),
    'active_combat_id',active_combat_id,'opponents',opponents,'monsters',local_monsters);
END; $$;
REVOKE ALL ON FUNCTION public.get_combat_lobby(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_combat_lobby(uuid) TO authenticated;

-- 8. Estado com tipo/atributos/XP/recompensa do próprio jogador --------------
CREATE OR REPLACE FUNCTION public.get_combat_state(p_combat_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT public.is_combat_participant_owner(p_combat_id) THEN RAISE EXCEPTION 'Combate não encontrado'; END IF;
  SELECT jsonb_build_object(
    'combat',to_jsonb(cb)||jsonb_build_object('location_name',l.name),
    'participants',COALESCE((SELECT jsonb_agg(to_jsonb(participant) ORDER BY participant.turn_order)
      FROM (SELECT cp.id,cp.combat_id,cp.character_id,cp.participant_kind,cp.monster_id,
                   cp.character_name,cp.class_id,cp.level,cp.current_hp,cp.max_hp,cp.initiative,
                   cp.turn_order,cp.is_alive,cp.is_fled,cp.joined_at,
                   cp.strength,cp.dexterity,cp.constitution,cp.intelligence,cp.wisdom,cp.charisma,
                   cp.xp_reward,cp.coins_reward
              FROM public.combat_participants cp WHERE cp.combat_id=cb.id) participant),'[]'::jsonb),
    'actions',COALESCE((SELECT jsonb_agg(to_jsonb(action) ORDER BY action.created_at,action.id)
      FROM (SELECT ca.id,ca.combat_id,ca.character_id,ca.participant_id,ca.action_type,
                   ca.target_character_id,ca.target_participant_id,ca.damage,ca.healed,
                   ca.round_number,ca.turn_version,ca.created_at
              FROM public.combat_actions ca WHERE ca.combat_id=cb.id
             ORDER BY ca.created_at DESC,ca.id DESC LIMIT 200) action),'[]'::jsonb),
    'logs',COALESCE((SELECT jsonb_agg(to_jsonb(log_entry) ORDER BY log_entry.created_at,log_entry.id)
      FROM (SELECT cl.id,cl.combat_id,cl.message,cl.created_at
              FROM public.combat_log cl WHERE cl.combat_id=cb.id
             ORDER BY cl.created_at DESC,cl.id DESC LIMIT 200) log_entry),'[]'::jsonb),
    'xp_award',(SELECT to_jsonb(xa) FROM public.combat_xp_awards xa
                  JOIN public.characters c ON c.id=xa.character_id
                 WHERE xa.combat_id=cb.id AND c.owner_id=uid),
    'reward',(SELECT to_jsonb(cr) FROM public.combat_rewards cr
                JOIN public.characters c ON c.id=cr.character_id
               WHERE cr.combat_id=cb.id AND c.owner_id=uid)
  ) INTO payload
  FROM public.combats cb LEFT JOIN public.locations l ON l.id=cb.location_id
  WHERE cb.id=p_combat_id;
  IF payload IS NULL THEN RAISE EXCEPTION 'Combate não encontrado'; END IF;
  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_combat_state(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_combat_state(uuid) TO authenticated;

-- 9. Iniciar PvP com snapshot de atributos ------------------------------------
CREATE OR REPLACE FUNCTION public.start_combat(
  p_character_id uuid,p_opponent_character_id uuid,p_location_id text)
RETURNS public.combats LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid:=auth.uid(); attacker public.characters; defender public.characters;
  attacker_attrs public.character_attributes; defender_attrs public.character_attributes;
  attacker_location text; defender_location text; location_name text; combat_row public.combats;
  attacker_max_hp integer; defender_max_hp integer; attacker_init integer; defender_init integer;
  attacker_order integer; defender_order integer; first_character_id uuid; first_name text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_character_id IS NULL OR p_opponent_character_id IS NULL THEN RAISE EXCEPTION 'Personagem e oponente são obrigatórios'; END IF;
  IF p_character_id=p_opponent_character_id THEN RAISE EXCEPTION 'Não é possível combater contra si mesmo'; END IF;
  PERFORM 1 FROM public.characters WHERE id IN (p_character_id,p_opponent_character_id) ORDER BY id FOR UPDATE;
  SELECT * INTO attacker FROM public.characters WHERE id=p_character_id;
  IF NOT FOUND OR attacker.owner_id<>uid THEN RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;
  SELECT * INTO defender FROM public.characters WHERE id=p_opponent_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oponente não encontrado'; END IF;
  IF defender.owner_id=uid THEN RAISE EXCEPTION 'Escolha um oponente de outra conta'; END IF;
  attacker_attrs:=public.ensure_character_attributes(attacker.id);
  defender_attrs:=public.ensure_character_attributes(defender.id);
  PERFORM 1 FROM public.character_locations
   WHERE character_id IN (p_character_id,p_opponent_character_id) ORDER BY character_id FOR UPDATE;
  SELECT location_id INTO attacker_location FROM public.character_locations WHERE character_id=p_character_id;
  SELECT location_id INTO defender_location FROM public.character_locations WHERE character_id=p_opponent_character_id;
  IF attacker_location IS NULL OR defender_location IS NULL THEN RAISE EXCEPTION 'Um dos personagens ainda não está posicionado no mundo'; END IF;
  IF attacker_location<>defender_location THEN RAISE EXCEPTION 'O oponente não está no mesmo local'; END IF;
  IF p_location_id IS NOT NULL AND p_location_id<>'' AND p_location_id<>attacker_location THEN
    RAISE EXCEPTION 'O local informado não corresponde à posição real do personagem'; END IF;
  IF EXISTS (SELECT 1 FROM public.combat_participants cp JOIN public.combats cb ON cb.id=cp.combat_id
              WHERE cp.character_id IN (p_character_id,p_opponent_character_id) AND cb.status='active') THEN
    RAISE EXCEPTION 'Um dos personagens já está em um combate ativo'; END IF;
  SELECT name INTO location_name FROM public.locations WHERE id=attacker_location;
  attacker_max_hp:=public.eldoria_combat_max_hp(attacker.class_id,attacker.level)
    + GREATEST(0,attacker_attrs.constitution-10);
  defender_max_hp:=public.eldoria_combat_max_hp(defender.class_id,defender.level)
    + GREATEST(0,defender_attrs.constitution-10);
  attacker_init:=1+floor(random()*20)::integer+public.eldoria_attribute_modifier(attacker_attrs.dexterity);
  defender_init:=1+floor(random()*20)::integer+public.eldoria_attribute_modifier(defender_attrs.dexterity);
  IF attacker_init>defender_init OR (attacker_init=defender_init AND attacker.id<defender.id) THEN
    attacker_order:=1; defender_order:=2; first_character_id:=attacker.id; first_name:=attacker.name;
  ELSE
    attacker_order:=2; defender_order:=1; first_character_id:=defender.id; first_name:=defender.name;
  END IF;
  INSERT INTO public.combats(location_id,status,combat_kind,monster_id,current_turn_character_id,current_round,version,updated_at)
  VALUES(attacker_location,'active','pvp',NULL,first_character_id,1,1,now()) RETURNING * INTO combat_row;
  INSERT INTO public.combat_participants(
    combat_id,character_id,participant_kind,monster_id,character_name,class_id,level,
    current_hp,max_hp,initiative,turn_order,is_alive,is_fled,
    strength,dexterity,constitution,intelligence,wisdom,charisma)
  VALUES
    (combat_row.id,attacker.id,'character',NULL,left(attacker.name,60),left(attacker.class_id,40),
     GREATEST(1,LEAST(60,attacker.level)),attacker_max_hp,attacker_max_hp,attacker_init,attacker_order,true,false,
     attacker_attrs.strength,attacker_attrs.dexterity,attacker_attrs.constitution,
     attacker_attrs.intelligence,attacker_attrs.wisdom,attacker_attrs.charisma),
    (combat_row.id,defender.id,'character',NULL,left(defender.name,60),left(defender.class_id,40),
     GREATEST(1,LEAST(60,defender.level)),defender_max_hp,defender_max_hp,defender_init,defender_order,true,false,
     defender_attrs.strength,defender_attrs.dexterity,defender_attrs.constitution,
     defender_attrs.intelligence,defender_attrs.wisdom,defender_attrs.charisma);
  INSERT INTO public.combat_log(combat_id,message) VALUES(combat_row.id,
    format('Combate iniciado entre %s e %s em %s. %s age primeiro.',
      attacker.name,defender.name,COALESCE(location_name,attacker_location),first_name));
  RETURN combat_row;
END; $$;
REVOKE ALL ON FUNCTION public.start_combat(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.start_combat(uuid,uuid,text) TO authenticated;

-- 10. Iniciar PvE: jogador age primeiro; monstro revida no mesmo RPC ---------
CREATE OR REPLACE FUNCTION public.start_monster_combat(p_character_id uuid,p_monster_id text)
RETURNS public.combats LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid:=auth.uid(); hero public.characters; attrs public.character_attributes;
  monster public.monsters; hero_location text; location_name text; combat_row public.combats;
  hero_max_hp integer; hero_init integer; monster_init integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_character_id IS NULL OR p_monster_id IS NULL OR p_monster_id='' THEN RAISE EXCEPTION 'Personagem e monstro são obrigatórios'; END IF;
  SELECT * INTO hero FROM public.characters WHERE id=p_character_id FOR UPDATE;
  IF NOT FOUND OR hero.owner_id<>uid THEN RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;
  attrs:=public.ensure_character_attributes(hero.id);
  SELECT location_id INTO hero_location FROM public.character_locations
   WHERE character_id=p_character_id FOR UPDATE;
  IF hero_location IS NULL THEN RAISE EXCEPTION 'Este personagem ainda não está posicionado no mundo'; END IF;
  SELECT * INTO monster FROM public.monsters WHERE id=p_monster_id AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Monstro não encontrado'; END IF;
  IF monster.location_id<>hero_location THEN RAISE EXCEPTION 'Este monstro não está neste local'; END IF;
  IF EXISTS (SELECT 1 FROM public.combat_participants cp JOIN public.combats cb ON cb.id=cp.combat_id
              WHERE cp.character_id=p_character_id AND cb.status='active') THEN
    RAISE EXCEPTION 'Este personagem já está em um combate ativo'; END IF;
  SELECT name INTO location_name FROM public.locations WHERE id=hero_location;
  hero_max_hp:=public.eldoria_combat_max_hp(hero.class_id,hero.level)+GREATEST(0,attrs.constitution-10);
  hero_init:=20+public.eldoria_attribute_modifier(attrs.dexterity);
  monster_init:=10+public.eldoria_attribute_modifier(monster.dexterity);
  INSERT INTO public.combats(location_id,status,combat_kind,monster_id,current_turn_character_id,current_round,version,updated_at)
  VALUES(hero_location,'active','pve',monster.id,hero.id,1,1,now()) RETURNING * INTO combat_row;
  INSERT INTO public.combat_participants(
    combat_id,character_id,participant_kind,monster_id,character_name,class_id,level,
    current_hp,max_hp,initiative,turn_order,is_alive,is_fled,
    strength,dexterity,constitution,intelligence,wisdom,charisma,xp_reward,coins_reward,loot_item_id)
  VALUES
    (combat_row.id,hero.id,'character',NULL,left(hero.name,60),left(hero.class_id,40),
     GREATEST(1,LEAST(60,hero.level)),hero_max_hp,hero_max_hp,hero_init,1,true,false,
     attrs.strength,attrs.dexterity,attrs.constitution,attrs.intelligence,attrs.wisdom,attrs.charisma,0,0,NULL),
    (combat_row.id,NULL,'monster',monster.id,left(monster.name,60),'monster',monster.level,
     monster.max_hp,monster.max_hp,monster_init,2,true,false,
     monster.strength,monster.dexterity,monster.constitution,monster.intelligence,
     monster.wisdom,monster.charisma,monster.xp_reward,monster.coins_reward,monster.loot_item_id);
  INSERT INTO public.combat_log(combat_id,message) VALUES(combat_row.id,
    format('%s encontrou %s em %s. %s age primeiro.',hero.name,monster.name,
      COALESCE(location_name,hero_location),hero.name));
  RETURN combat_row;
END; $$;
REVOKE ALL ON FUNCTION public.start_monster_combat(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.start_monster_combat(uuid,text) TO authenticated;

-- 11. Dano/cura por atributos e retaliação determinística do monstro ---------
CREATE OR REPLACE FUNCTION public.eldoria_primary_attribute(p_class_id text,p_strength integer,
  p_dexterity integer,p_intelligence integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE lower(COALESCE(p_class_id,''))
    WHEN 'archer' THEN p_dexterity WHEN 'rogue' THEN p_dexterity
    WHEN 'mage' THEN p_intelligence ELSE p_strength END;
$$;
REVOKE ALL ON FUNCTION public.eldoria_primary_attribute(text,integer,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_primary_attribute(text,integer,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.execute_combat_action(
  p_combat_id uuid,p_character_id uuid,p_action_type text,
  p_target_character_id uuid,p_expected_version bigint DEFAULT NULL)
RETURNS public.combat_actions LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid:=auth.uid(); combat_row public.combats; actor public.combat_participants;
  opponent public.combat_participants; action_row public.combat_actions;
  participant_count integer; damage_amount integer:=0; healed_amount integer:=0;
  rolled_heal integer:=0; target_id uuid; log_msg text; next_round integer;
  monster_damage integer:=0; monster_log text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_action_type IS NULL OR p_action_type NOT IN ('attack','heal','flee') THEN RAISE EXCEPTION 'Tipo de ação inválido'; END IF;
  SELECT * INTO combat_row FROM public.combats WHERE id=p_combat_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Combate não encontrado'; END IF;
  IF combat_row.status<>'active' THEN RAISE EXCEPTION 'Este combate já foi finalizado'; END IF;
  IF p_expected_version IS NOT NULL AND p_expected_version<>combat_row.version THEN
    RAISE EXCEPTION 'O estado do combate mudou; atualize e tente novamente'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id=p_character_id AND c.owner_id=uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;
  PERFORM 1 FROM public.combat_participants WHERE combat_id=p_combat_id ORDER BY turn_order,id FOR UPDATE;
  SELECT count(*) INTO participant_count FROM public.combat_participants WHERE combat_id=p_combat_id;
  IF participant_count<>2 THEN RAISE EXCEPTION 'Este combate não é um duelo 1v1 válido'; END IF;
  SELECT * INTO actor FROM public.combat_participants
   WHERE combat_id=p_combat_id AND character_id=p_character_id AND participant_kind='character';
  IF NOT FOUND OR NOT actor.is_alive OR actor.is_fled THEN RAISE EXCEPTION 'Personagem não pode agir neste combate'; END IF;
  SELECT * INTO opponent FROM public.combat_participants
   WHERE combat_id=p_combat_id AND id<>actor.id;
  IF NOT FOUND OR NOT opponent.is_alive OR opponent.is_fled THEN RAISE EXCEPTION 'Oponente não pode continuar neste combate'; END IF;
  IF p_action_type<>'flee' AND combat_row.current_turn_character_id IS DISTINCT FROM p_character_id THEN
    RAISE EXCEPTION 'Não é o turno de %',actor.character_name; END IF;

  IF p_action_type='attack' THEN
    IF p_target_character_id IS NOT NULL AND p_target_character_id IS DISTINCT FROM opponent.character_id THEN
      RAISE EXCEPTION 'Ataque só pode mirar o oponente'; END IF;
    target_id:=opponent.character_id;
    damage_amount:=GREATEST(1,6+floor(random()*6)::integer
      + public.eldoria_attribute_modifier(public.eldoria_primary_attribute(
          actor.class_id,actor.strength,actor.dexterity,actor.intelligence))
      - GREATEST(0,public.eldoria_attribute_modifier(opponent.constitution)/2));
    UPDATE public.combat_participants
       SET current_hp=GREATEST(0,current_hp-damage_amount),
           is_alive=(current_hp-damage_amount>0)
     WHERE id=opponent.id RETURNING * INTO opponent;
    log_msg:=CASE WHEN opponent.current_hp=0
      THEN format('%s derrotou %s com %s de dano.',actor.character_name,opponent.character_name,damage_amount)
      ELSE format('%s atacou %s causando %s de dano.',actor.character_name,opponent.character_name,damage_amount) END;
  ELSIF p_action_type='heal' THEN
    IF p_target_character_id IS NOT NULL AND p_target_character_id<>p_character_id THEN
      RAISE EXCEPTION 'Cura só pode mirar o próprio personagem'; END IF;
    IF actor.current_hp>=actor.max_hp THEN RAISE EXCEPTION '%s já está com a vida cheia',actor.character_name; END IF;
    target_id:=p_character_id;
    rolled_heal:=GREATEST(1,9+floor(random()*6)::integer
      + public.eldoria_attribute_modifier(actor.wisdom));
    healed_amount:=LEAST(rolled_heal,actor.max_hp-actor.current_hp);
    UPDATE public.combat_participants SET current_hp=current_hp+healed_amount
     WHERE id=actor.id RETURNING * INTO actor;
    log_msg:=format('%s curou %s de vida.',actor.character_name,healed_amount);
  ELSE
    IF p_target_character_id IS NOT NULL AND p_target_character_id<>p_character_id THEN
      RAISE EXCEPTION 'Fuga não aceita alvo'; END IF;
    target_id:=NULL;
    UPDATE public.combat_participants SET is_fled=true WHERE id=actor.id RETURNING * INTO actor;
    log_msg:=format('%s fugiu do combate.%s',actor.character_name,
      CASE WHEN opponent.participant_kind='character'
           THEN format(' %s venceu.',opponent.character_name) ELSE '' END);
  END IF;

  INSERT INTO public.combat_actions(
    combat_id,character_id,participant_id,action_type,target_character_id,target_participant_id,
    damage,healed,round_number,turn_version)
  VALUES(p_combat_id,p_character_id,actor.id,p_action_type,target_id,
    CASE WHEN p_action_type='attack' THEN opponent.id WHEN p_action_type='heal' THEN actor.id ELSE NULL END,
    damage_amount,healed_amount,combat_row.current_round,combat_row.version)
  RETURNING * INTO action_row;
  INSERT INTO public.combat_log(combat_id,message) VALUES(p_combat_id,log_msg);

  -- PvE: se o monstro sobreviveu a ataque/cura, ele revida uma vez.
  IF combat_row.combat_kind='pve' AND p_action_type IN ('attack','heal')
     AND opponent.participant_kind='monster' AND opponent.is_alive THEN
    monster_damage:=GREATEST(1,5+floor(random()*6)::integer
      + public.eldoria_attribute_modifier(opponent.strength)
      - GREATEST(0,public.eldoria_attribute_modifier(actor.constitution)/2));
    UPDATE public.combat_participants
       SET current_hp=GREATEST(0,current_hp-monster_damage),
           is_alive=(current_hp-monster_damage>0)
     WHERE id=actor.id RETURNING * INTO actor;
    INSERT INTO public.combat_actions(
      combat_id,character_id,participant_id,action_type,target_character_id,target_participant_id,
      damage,healed,round_number,turn_version)
    VALUES(p_combat_id,NULL,opponent.id,'attack',actor.character_id,actor.id,
      monster_damage,0,combat_row.current_round,combat_row.version);
    monster_log:=CASE WHEN actor.current_hp=0
      THEN format('%s derrotou %s com %s de dano.',opponent.character_name,actor.character_name,monster_damage)
      ELSE format('%s atacou %s causando %s de dano.',opponent.character_name,actor.character_name,monster_damage) END;
    INSERT INTO public.combat_log(combat_id,message) VALUES(p_combat_id,monster_log);
  END IF;

  IF p_action_type='flee' THEN
    UPDATE public.combats SET status='fled',winner_character_id=opponent.character_id,
      current_turn_character_id=NULL,version=version+1,ended_at=now(),updated_at=now()
     WHERE id=p_combat_id;
  ELSIF p_action_type='attack' AND opponent.current_hp=0 THEN
    UPDATE public.combats SET status='completed',winner_character_id=actor.character_id,
      current_turn_character_id=NULL,version=version+1,ended_at=now(),updated_at=now()
     WHERE id=p_combat_id;
  ELSIF combat_row.combat_kind='pve' AND actor.current_hp=0 THEN
    UPDATE public.combats SET status='completed',winner_character_id=NULL,
      current_turn_character_id=NULL,version=version+1,ended_at=now(),updated_at=now()
     WHERE id=p_combat_id;
  ELSIF combat_row.combat_kind='pve' THEN
    UPDATE public.combats SET current_turn_character_id=actor.character_id,
      current_round=current_round+1,version=version+1,updated_at=now()
     WHERE id=p_combat_id;
  ELSE
    next_round:=combat_row.current_round+CASE WHEN opponent.turn_order=1 THEN 1 ELSE 0 END;
    UPDATE public.combats SET current_turn_character_id=opponent.character_id,
      current_round=next_round,version=version+1,updated_at=now()
     WHERE id=p_combat_id;
  END IF;
  RETURN action_row;
END; $$;
REVOKE ALL ON FUNCTION public.execute_combat_action(uuid,uuid,text,uuid,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.execute_combat_action(uuid,uuid,text,uuid,bigint) TO authenticated;

-- 12. Recompensa PvP/PvE e XP idempotentes (só morte, nunca fuga) -------------
CREATE OR REPLACE FUNCTION public.create_combat_reward_on_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE winner public.combat_participants; loser public.combat_participants;
  reward_item text; reward_coins bigint;
BEGIN
  IF OLD.status<>'active' OR NEW.status<>'completed' OR NEW.winner_character_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO winner FROM public.combat_participants
   WHERE combat_id=NEW.id AND character_id=NEW.winner_character_id AND participant_kind='character';
  SELECT * INTO loser FROM public.combat_participants
   WHERE combat_id=NEW.id AND id<>winner.id;
  IF winner.id IS NULL OR loser.id IS NULL OR loser.is_alive OR loser.is_fled THEN RETURN NEW; END IF;
  IF loser.participant_kind='monster' THEN
    reward_coins:=loser.coins_reward; reward_item:=loser.loot_item_id;
  ELSE
    reward_coins:=public.eldoria_combat_reward_coins(winner.level,loser.level);
    reward_item:=CASE WHEN loser.level>=5 THEN 'pocao-de-cura-menor' ELSE NULL END;
  END IF;
  INSERT INTO public.combat_rewards(combat_id,character_id,coins,item_id)
  VALUES(NEW.id,winner.character_id,reward_coins,reward_item)
  ON CONFLICT (combat_id,character_id) DO NOTHING;
  IF reward_item IS NOT NULL THEN
    INSERT INTO public.combat_loot(combat_id,item_id,quantity,dropped_by_character_id)
    VALUES(NEW.id,reward_item,1,loser.character_id)
    ON CONFLICT (combat_id) DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.create_combat_reward_on_completion() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS combats_create_reward ON public.combats;
CREATE TRIGGER combats_create_reward AFTER UPDATE OF status,winner_character_id ON public.combats
  FOR EACH ROW EXECUTE FUNCTION public.create_combat_reward_on_completion();

CREATE OR REPLACE FUNCTION public.grant_combat_xp_on_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  winner public.combat_participants; loser public.combat_participants;
  hero public.characters; attrs public.character_attributes; growth record;
  xp_amount integer; inserted_id uuid; new_level integer; levels_gained integer:=0;
BEGIN
  IF OLD.status<>'active' OR NEW.status<>'completed' OR NEW.winner_character_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO winner FROM public.combat_participants
   WHERE combat_id=NEW.id AND character_id=NEW.winner_character_id AND participant_kind='character';
  SELECT * INTO loser FROM public.combat_participants WHERE combat_id=NEW.id AND id<>winner.id;
  IF winner.id IS NULL OR loser.id IS NULL OR loser.is_alive OR loser.is_fled THEN RETURN NEW; END IF;
  xp_amount:=CASE WHEN loser.participant_kind='monster' THEN loser.xp_reward
    ELSE LEAST(500,25+loser.level*10+GREATEST(0,loser.level-winner.level)*5) END;
  INSERT INTO public.combat_xp_awards(combat_id,character_id,xp,levels_gained)
  VALUES(NEW.id,winner.character_id,xp_amount,0)
  ON CONFLICT (combat_id) DO NOTHING RETURNING combat_id INTO inserted_id;
  IF inserted_id IS NULL THEN RETURN NEW; END IF;

  SELECT * INTO hero FROM public.characters WHERE id=winner.character_id FOR UPDATE;
  attrs:=public.ensure_character_attributes(hero.id);
  SELECT * INTO attrs FROM public.character_attributes WHERE character_id=hero.id FOR UPDATE;
  UPDATE public.character_attributes SET experience=experience+xp_amount,updated_at=now()
   WHERE character_id=hero.id RETURNING * INTO attrs;
  new_level:=hero.level;
  WHILE new_level<60 AND attrs.experience>=public.eldoria_xp_required_for_level(new_level+1) LOOP
    new_level:=new_level+1; levels_gained:=levels_gained+1;
  END LOOP;
  IF levels_gained>0 THEN
    SELECT * INTO growth FROM public.eldoria_class_attribute_growth(hero.class_id);
    UPDATE public.characters SET level=new_level WHERE id=hero.id;
    UPDATE public.character_attributes SET
      strength=LEAST(40,strength+growth.strength*levels_gained),
      dexterity=LEAST(40,dexterity+growth.dexterity*levels_gained),
      constitution=LEAST(40,constitution+growth.constitution*levels_gained),
      intelligence=LEAST(40,intelligence+growth.intelligence*levels_gained),
      wisdom=LEAST(40,wisdom+growth.wisdom*levels_gained),
      charisma=LEAST(40,charisma+growth.charisma*levels_gained),
      updated_at=now()
     WHERE character_id=hero.id;
    UPDATE public.combat_xp_awards SET levels_gained=levels_gained WHERE combat_id=NEW.id;
    INSERT INTO public.combat_log(combat_id,message) VALUES(NEW.id,
      format('%s ganhou %s de XP e subiu para o nível %s.',winner.character_name,xp_amount,new_level));
  ELSE
    INSERT INTO public.combat_log(combat_id,message) VALUES(NEW.id,
      format('%s ganhou %s de XP.',winner.character_name,xp_amount));
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.grant_combat_xp_on_completion() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS combats_grant_xp ON public.combats;
CREATE TRIGGER combats_grant_xp AFTER UPDATE OF status,winner_character_id ON public.combats
  FOR EACH ROW EXECUTE FUNCTION public.grant_combat_xp_on_completion();

NOTIFY pgrst, 'reload schema';
COMMIT;
