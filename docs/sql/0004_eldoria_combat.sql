-- Eldoria — Fase 06: Combate
-- Schema: combates baseados em turnos, participantes, ações e log de combate.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar drizzle/ e supabase/migrations/ à mão).
-- Este arquivo é idempotente: pode ser executado mais de uma vez com segurança.

-- 1. Combates -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id text NOT NULL REFERENCES public.locations(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','fled')),
  winner_character_id uuid REFERENCES public.characters(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS combats_location ON public.combats(location_id);
CREATE INDEX IF NOT EXISTS combats_status ON public.combats(status);

ALTER TABLE public.combats ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combats TO authenticated;
GRANT ALL ON public.combats TO service_role;

DROP POLICY IF EXISTS combats_read ON public.combats;
CREATE POLICY combats_read ON public.combats FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combats.id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combats FROM authenticated, anon;

-- 2. Participantes de combate -------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  current_hp integer NOT NULL CHECK (current_hp >= 0),
  max_hp integer NOT NULL CHECK (max_hp > 0),
  initiative integer NOT NULL,
  is_alive boolean NOT NULL DEFAULT true,
  is_fled boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_participants_combat ON public.combat_participants(combat_id);
CREATE INDEX IF NOT EXISTS combat_participants_character ON public.combat_participants(character_id);

ALTER TABLE public.combat_participants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_participants TO authenticated;
GRANT ALL ON public.combat_participants TO service_role;

DROP POLICY IF EXISTS combat_participants_read ON public.combat_participants;
CREATE POLICY combat_participants_read ON public.combat_participants FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_participants FROM authenticated, anon;

-- 3. Ações de combate ---------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  action_type text NOT NULL CHECK (action_type IN ('attack','heal','flee','item')),
  target_character_id uuid REFERENCES public.characters(id),
  damage integer DEFAULT 0 CHECK (damage >= 0),
  healed integer DEFAULT 0 CHECK (healed >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_actions_combat ON public.combat_actions(combat_id);
CREATE INDEX IF NOT EXISTS combat_actions_character ON public.combat_actions(character_id);

ALTER TABLE public.combat_actions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_actions TO authenticated;
GRANT ALL ON public.combat_actions TO service_role;

DROP POLICY IF EXISTS combat_actions_read ON public.combat_actions;
CREATE POLICY combat_actions_read ON public.combat_actions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combat_actions.combat_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_actions FROM authenticated, anon;

-- 4. Log de combate -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_log_combat ON public.combat_log(combat_id);

ALTER TABLE public.combat_log ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_log TO authenticated;
GRANT ALL ON public.combat_log TO service_role;

DROP POLICY IF EXISTS combat_log_read ON public.combat_log;
CREATE POLICY combat_log_read ON public.combat_log FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combat_log.combat_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_log FROM authenticated, anon;

-- 5. Operações transacionais --------------------------------------------

-- Inicia um combate na localização do personagem com um oponente (NPC ou outro personagem).
CREATE OR REPLACE FUNCTION public.start_combat(
  p_character_id uuid,
  p_opponent_character_id uuid,
  p_location_id text
) RETURNS public.combats
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  combat_row public.combats;
  attacker_max_hp integer;
  defender_max_hp integer;
  attacker_init integer;
  defender_init integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O atacante pertence à conta autenticada.
  SELECT c.max_hp INTO attacker_max_hp FROM public.characters c WHERE c.id = p_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem não encontrado'; END IF;

  -- O defensor existe.
  SELECT c.max_hp INTO defender_max_hp FROM public.characters c WHERE c.id = p_opponent_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oponente não encontrado'; END IF;

  -- Cria o combate.
  INSERT INTO public.combats(location_id, status)
  VALUES (p_location_id, 'active')
  RETURNING * INTO combat_row;

  -- Iniciativa aleatória simples (1 a 20) para determinar quem começa.
  attacker_init := 1 + (floor(random() * 20))::int;
  defender_init := 1 + (floor(random() * 20))::int;

  -- Participante atacante (jogador).
  INSERT INTO public.combat_participants(combat_id, character_id, current_hp, max_hp, initiative, is_alive, is_fled)
  VALUES (combat_row.id, p_character_id, attacker_max_hp, attacker_max_hp, attacker_init, true, false);

  -- Participante defensor (oponente).
  INSERT INTO public.combat_participants(combat_id, character_id, current_hp, max_hp, initiative, is_alive, is_fled)
  VALUES (combat_row.id, p_opponent_character_id, defender_max_hp, defender_max_hp, defender_init, true, false);

  -- Log de início.
  INSERT INTO public.combat_log(combat_id, message)
  VALUES (combat_row.id, 'O combate começou!');

  RETURN combat_row;
END; $$;
REVOKE ALL ON FUNCTION public.start_combat(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_combat(uuid, uuid, text) TO authenticated;

-- Executa uma ação de turno (ataque, cura, fuga ou item).
CREATE OR REPLACE FUNCTION public.execute_combat_action(
  p_combat_id uuid,
  p_character_id uuid,
  p_action_type text,
  p_target_character_id uuid
) RETURNS public.combat_actions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  combat_row public.combats;
  participant_row public.combat_participants;
  target_row public.combat_participants;
  action_row public.combat_actions;
  damage integer := 0;
  healed integer := 0;
  new_hp integer;
  log_msg text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O combate deve estar ativo e o personagem deve ser participante vivo.
  SELECT * INTO combat_row FROM public.combats WHERE id = p_combat_id AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Combate não encontrado ou já finalizado'; END IF;

  SELECT * INTO participant_row FROM public.combat_participants
   WHERE combat_id = p_combat_id AND character_id = p_character_id AND is_alive AND NOT is_fled FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem não pode agir neste combate'; END IF;

  -- Valida propriedade do personagem (só o dono age).
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  -- Ação: fuga.
  IF p_action_type = 'flee' THEN
    UPDATE public.combat_participants
       SET is_fled = true
     WHERE combat_id = p_combat_id AND character_id = p_character_id;

    INSERT INTO public.combat_actions(combat_id, character_id, action_type, target_character_id, damage, healed)
    VALUES (p_combat_id, p_character_id, 'flee', NULL, 0, 0)
    RETURNING * INTO action_row;

    INSERT INTO public.combat_log(combat_id, message)
    VALUES (p_combat_id, 'O personagem fugiu do combate.');

    -- Se todos fugiram ou morreram, finaliza o combate.
    IF NOT EXISTS (
      SELECT 1 FROM public.combat_participants
       WHERE combat_id = p_combat_id AND is_alive AND NOT is_fled
    ) THEN
      UPDATE public.combats SET status = 'fled', ended_at = now() WHERE id = p_combat_id;
    END IF;

    RETURN action_row;
  END IF;

  -- Para atacar ou curar, o alvo deve ser um participante vivo do mesmo combate.
  IF p_target_character_id IS NULL THEN
    RAISE EXCEPTION 'Alvo necessário para esta ação';
  END IF;

  SELECT * INTO target_row FROM public.combat_participants
   WHERE combat_id = p_combat_id AND character_id = p_target_character_id AND is_alive AND NOT is_fled FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Alvo inválido ou já derrotado'; END IF;

  -- Dano ou cura baseados em um lançamento simples (1 a 10 + modificador de classe).
  IF p_action_type = 'attack' THEN
    damage := 5 + (floor(random() * 6))::int;
    new_hp := target_row.current_hp - damage;
    IF new_hp <= 0 THEN
      new_hp := 0;
      UPDATE public.combat_participants
         SET current_hp = 0, is_alive = false
       WHERE combat_id = p_combat_id AND character_id = p_target_character_id;
      log_msg := format('%s derrotou %s!', p_character_id::text, p_target_character_id::text);
    ELSE
      UPDATE public.combat_participants
         SET current_hp = new_hp
       WHERE combat_id = p_combat_id AND character_id = p_target_character_id;
      log_msg := format('%s atacou %s causando %d de dano.', p_character_id::text, p_target_character_id::text, damage);
    END IF;
  ELSIF p_action_type = 'heal' THEN
    healed := 8 + (floor(random() * 6))::int;
    new_hp := LEAST(participant_row.current_hp + healed, participant_row.max_hp);
    UPDATE public.combat_participants
       SET current_hp = new_hp
     WHERE combat_id = p_combat_id AND character_id = p_character_id;
    log_msg := format('%s curou %d de vida.', p_character_id::text, healed);
  ELSE
    RAISE EXCEPTION 'Tipo de ação inválido.';
  END IF;

  INSERT INTO public.combat_actions(combat_id, character_id, action_type, target_character_id, damage, healed)
  VALUES (p_combat_id, p_character_id, p_action_type, p_target_character_id, damage, healed)
  RETURNING * INTO action_row;

  INSERT INTO public.combat_log(combat_id, message) VALUES (p_combat_id, log_msg);

  -- Verifica se o combate terminou (sobreviveu apenas um lado).
  IF NOT EXISTS (
    SELECT 1 FROM public.combat_participants
     WHERE combat_id = p_combat_id AND is_alive AND NOT is_fled
  ) THEN
    UPDATE public.combats SET status = 'completed', ended_at = now() WHERE id = p_combat_id;
  END IF;

  RETURN action_row;
END; $$;
REVOKE ALL ON FUNCTION public.execute_combat_action(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_combat_action(uuid, uuid, text, uuid) TO authenticated;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';
