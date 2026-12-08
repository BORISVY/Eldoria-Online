-- Eldoria — Economia expandida jogável
-- Aplicar DEPOIS de 0002–0008 pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão.
-- Transacional e idempotente: seed determinístico, loja local validada no
-- backend e recompensa de combate gerada uma única vez.
--
-- Decisão de design: fuga NÃO gera recompensa (evita farm por desistência
-- combinada). Só vitória por morte (status completed) gera recompensa.
-- Combates concluídos antes deste SQL não recebem recompensa retroativa.

BEGIN;

-- 1. Saneamento para índices únicos/idempotência ------------------------------
-- Inventário: uma linha por personagem+item (quantidade somada).
WITH grouped AS (
  SELECT character_id, item_id, sum(quantity)::integer AS quantity,
         bool_or(equipped) AS equipped, min(acquired_at) AS acquired_at,
         (array_agg(id ORDER BY acquired_at, id))[1] AS keep_id
    FROM public.character_inventory
   GROUP BY character_id, item_id
)
UPDATE public.character_inventory ci
   SET quantity = grouped.quantity,
       equipped = grouped.equipped,
       acquired_at = grouped.acquired_at
  FROM grouped
 WHERE ci.id = grouped.keep_id;

DELETE FROM public.character_inventory ci
 USING public.character_inventory keep
 WHERE ci.character_id = keep.character_id
   AND ci.item_id = keep.item_id
   AND (ci.acquired_at, ci.id) > (keep.acquired_at, keep.id);

-- Recompensa: no máximo uma por combate+personagem. Se houver duplicadas,
-- uma já resgatada prevalece sobre pendentes para impedir resgate duplo.
DELETE FROM public.combat_rewards reward
 USING public.combat_rewards keep
 WHERE reward.combat_id = keep.combat_id
   AND reward.character_id = keep.character_id
   AND (keep.claimed, keep.created_at, keep.id) > (reward.claimed, reward.created_at, reward.id)
   AND NOT (reward.claimed AND NOT keep.claimed);

-- Loot registrado: no máximo um por combate.
DELETE FROM public.combat_loot loot
 USING public.combat_loot keep
 WHERE loot.combat_id = keep.combat_id
   AND (loot.created_at, loot.id) > (keep.created_at, keep.id);

-- Loja: uma linha por vendedor+item, somando estoque finito.
WITH grouped AS (
  SELECT vendor_id, item_id,
         CASE WHEN bool_or(stock = -1) THEN -1 ELSE sum(stock)::integer END AS stock,
         (array_agg(id ORDER BY created_at, id))[1] AS keep_id
    FROM public.vendor_items
   GROUP BY vendor_id, item_id
)
UPDATE public.vendor_items vi
   SET stock = grouped.stock
  FROM grouped
 WHERE vi.id = grouped.keep_id;

DELETE FROM public.vendor_items vi
 USING public.vendor_items keep
 WHERE vi.vendor_id = keep.vendor_id
   AND vi.item_id = keep.item_id
   AND (vi.created_at, vi.id) > (keep.created_at, keep.id);

CREATE UNIQUE INDEX IF NOT EXISTS character_inventory_character_item_unique
  ON public.character_inventory(character_id, item_id);
CREATE UNIQUE INDEX IF NOT EXISTS combat_rewards_combat_character_unique
  ON public.combat_rewards(combat_id, character_id);
CREATE UNIQUE INDEX IF NOT EXISTS combat_loot_combat_unique
  ON public.combat_loot(combat_id);
CREATE UNIQUE INDEX IF NOT EXISTS vendor_items_vendor_item_unique
  ON public.vendor_items(vendor_id, item_id);
CREATE INDEX IF NOT EXISTS combat_rewards_pending_character
  ON public.combat_rewards(character_id, created_at DESC) WHERE NOT claimed;
CREATE INDEX IF NOT EXISTS npc_vendors_location_name
  ON public.npc_vendors(location_id, name);

-- 2. Seed idempotente ----------------------------------------------------------
INSERT INTO public.items(id, name, description, kind, value, weight) VALUES
  ('pocao-de-cura-menor', 'Poção de cura menor', 'Um frasco avermelhado que restaura o fôlego de aventureiros feridos.', 'poção', 12, 0.30),
  ('pao-de-viagem', 'Pão de viagem', 'Pão denso assado para durar vários dias na estrada.', 'comida', 4, 0.40),
  ('tocha-de-piche', 'Tocha de piche', 'Ilumina corredores e cavernas por algumas horas.', 'outro', 6, 0.80),
  ('corda-de-canamo', 'Corda de cânhamo', 'Dez metros de corda resistente para escaladas e amarrações.', 'material', 8, 1.50),
  ('antidoto-simples', 'Antídoto simples', 'Mistura amarga usada contra venenos comuns.', 'poção', 18, 0.30),
  ('adaga-de-ferro', 'Adaga de ferro', 'Lâmina curta e confiável, comum entre viajantes das Marcas.', 'arma', 35, 0.70),
  ('gibao-de-couro', 'Gibão de couro', 'Proteção leve de couro curtido para quem precisa se mover rápido.', 'armadura', 45, 3.00),
  ('mapa-das-marcas', 'Mapa das Marcas', 'Mapa gasto das estradas entre a capital, a floresta e a costa.', 'livro', 20, 0.20)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  kind = EXCLUDED.kind,
  value = EXCLUDED.value,
  weight = EXCLUDED.weight;

-- Vendedor na localização inicial real de todo personagem.
INSERT INTO public.npc_vendors(id, name, location_id, description) VALUES
  ('00000000-0000-4000-8000-000000000901', 'Mira, a fornecedora',
   'praca-do-juramento',
   'Mira vende suprimentos básicos aos aventureiros que chegam à Praça do Juramento.')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  location_id = EXCLUDED.location_id,
  description = EXCLUDED.description;

-- IDs determinísticos; reaplicar atualiza preço, mas não repõe estoque gasto.
INSERT INTO public.vendor_items(id, vendor_id, item_id, price, stock) VALUES
  ('00000000-0000-4000-8000-000000000911', '00000000-0000-4000-8000-000000000901', 'pocao-de-cura-menor', 12, -1),
  ('00000000-0000-4000-8000-000000000912', '00000000-0000-4000-8000-000000000901', 'pao-de-viagem', 4, -1),
  ('00000000-0000-4000-8000-000000000913', '00000000-0000-4000-8000-000000000901', 'tocha-de-piche', 6, 20),
  ('00000000-0000-4000-8000-000000000914', '00000000-0000-4000-8000-000000000901', 'corda-de-canamo', 8, 12),
  ('00000000-0000-4000-8000-000000000915', '00000000-0000-4000-8000-000000000901', 'antidoto-simples', 18, 8),
  ('00000000-0000-4000-8000-000000000916', '00000000-0000-4000-8000-000000000901', 'adaga-de-ferro', 35, 3),
  ('00000000-0000-4000-8000-000000000917', '00000000-0000-4000-8000-000000000901', 'gibao-de-couro', 45, 2),
  ('00000000-0000-4000-8000-000000000918', '00000000-0000-4000-8000-000000000901', 'mapa-das-marcas', 20, 5)
ON CONFLICT (id) DO UPDATE SET
  vendor_id = EXCLUDED.vendor_id,
  item_id = EXCLUDED.item_id,
  price = EXCLUDED.price;

-- 3. RLS e escrita direta ------------------------------------------------------
ALTER TABLE public.character_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combat_loot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.npc_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.character_wallets, public.items,
  public.character_inventory, public.character_transactions,
  public.combat_rewards, public.combat_loot, public.npc_vendors,
  public.vendor_items TO authenticated;
GRANT ALL ON public.character_wallets, public.items,
  public.character_inventory, public.character_transactions,
  public.combat_rewards, public.combat_loot, public.npc_vendors,
  public.vendor_items TO service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.character_wallets,
  public.items, public.character_inventory, public.character_transactions,
  public.combat_rewards, public.combat_loot, public.npc_vendors,
  public.vendor_items FROM authenticated, anon;
REVOKE SELECT ON public.character_wallets, public.items,
  public.character_inventory, public.character_transactions,
  public.combat_rewards, public.combat_loot, public.npc_vendors,
  public.vendor_items FROM anon, PUBLIC;

-- Policies permissivas se combinam com OR: remover as anteriores destas tabelas.
DO $$
DECLARE policy_row record;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename IN ('character_wallets', 'items', 'character_inventory',
         'character_transactions', 'combat_rewards', 'combat_loot',
         'npc_vendors', 'vendor_items')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I',
      policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  END LOOP;
END $$;

CREATE POLICY character_wallets_read ON public.character_wallets
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = character_id AND c.owner_id = auth.uid()));
CREATE POLICY items_read ON public.items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY character_inventory_read ON public.character_inventory
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = character_id AND c.owner_id = auth.uid()));
CREATE POLICY character_transactions_read ON public.character_transactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.characters c
             WHERE c.id = to_character_id AND c.owner_id = auth.uid())
    OR (from_character_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.characters c
       WHERE c.id = from_character_id AND c.owner_id = auth.uid()))
  );
CREATE POLICY combat_rewards_read ON public.combat_rewards
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = character_id AND c.owner_id = auth.uid()));
CREATE POLICY combat_loot_read ON public.combat_loot
  FOR SELECT TO authenticated
  USING (public.is_combat_participant_owner(combat_id));
CREATE POLICY npc_vendors_read ON public.npc_vendors
  FOR SELECT TO authenticated USING (true);
CREATE POLICY vendor_items_read ON public.vendor_items
  FOR SELECT TO authenticated USING (true);

-- 4. Loja/recompensas do local atual -------------------------------------------
CREATE OR REPLACE FUNCTION public.get_local_economy(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  character_row public.characters;
  location_row public.locations;
  balance bigint;
  result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  SELECT * INTO character_row FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT l.* INTO location_row
    FROM public.character_locations cl
    JOIN public.locations l ON l.id = cl.location_id
   WHERE cl.character_id = p_character_id;
  IF NOT FOUND THEN
    SELECT * INTO location_row FROM public.locations WHERE id = 'praca-do-juramento';
  END IF;

  SELECT COALESCE(amount, 0) INTO balance
    FROM public.character_wallets WHERE character_id = p_character_id;
  balance := COALESCE(balance, 0);

  SELECT jsonb_build_object(
    'character', jsonb_build_object(
      'id', character_row.id, 'name', character_row.name, 'level', character_row.level),
    'location', jsonb_build_object('id', location_row.id, 'name', location_row.name),
    'balance', balance,
    'vendors', COALESCE((
      SELECT jsonb_agg(vendor_json ORDER BY vendor_name)
        FROM (
          SELECT v.name AS vendor_name, jsonb_build_object(
            'id', v.id, 'name', v.name, 'description', v.description,
            'location_id', v.location_id,
            'items', COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'id', vi.id, 'item_id', i.id, 'name', i.name,
                'description', i.description, 'kind', i.kind,
                'price', vi.price, 'stock', vi.stock
              ) ORDER BY i.name)
                FROM public.vendor_items vi
                JOIN public.items i ON i.id = vi.item_id
               WHERE vi.vendor_id = v.id
            ), '[]'::jsonb)
          ) AS vendor_json
            FROM public.npc_vendors v
           WHERE v.location_id = location_row.id
        ) vendors
    ), '[]'::jsonb),
    'pending_rewards', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'combat_id', r.combat_id, 'coins', r.coins,
        'item_id', r.item_id, 'item_name', i.name, 'created_at', r.created_at
      ) ORDER BY r.created_at DESC)
        FROM public.combat_rewards r
        LEFT JOIN public.items i ON i.id = r.item_id
       WHERE r.character_id = p_character_id AND NOT r.claimed
    ), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.get_local_economy(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_local_economy(uuid) TO authenticated;

-- 5. Compra atômica e local -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_from_vendor(
  p_character_id uuid,
  p_vendor_item_id uuid,
  p_quantity integer
) RETURNS public.character_wallets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  character_location text;
  vendor_location text;
  item_row public.vendor_items;
  wallet_row public.character_wallets;
  total_cost bigint;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 100 THEN
    RAISE EXCEPTION 'Quantidade inválida';
  END IF;

  PERFORM 1 FROM public.characters
   WHERE id = p_character_id AND owner_id = uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT location_id INTO character_location
    FROM public.character_locations
   WHERE character_id = p_character_id FOR UPDATE;
  character_location := COALESCE(character_location, 'praca-do-juramento');

  SELECT vi.* INTO item_row
    FROM public.vendor_items vi
   WHERE vi.id = p_vendor_item_id
   FOR UPDATE OF vi;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado neste vendedor'; END IF;

  SELECT location_id INTO vendor_location
    FROM public.npc_vendors WHERE id = item_row.vendor_id;
  IF vendor_location IS DISTINCT FROM character_location THEN
    RAISE EXCEPTION 'Este vendedor não está no seu local atual';
  END IF;

  IF item_row.stock <> -1 AND item_row.stock < p_quantity THEN
    RAISE EXCEPTION 'Estoque insuficiente';
  END IF;

  total_cost := item_row.price * p_quantity::bigint;

  INSERT INTO public.character_wallets(character_id, amount)
  VALUES (p_character_id, 0)
  ON CONFLICT (character_id) DO NOTHING;

  UPDATE public.character_wallets
     SET amount = amount - total_cost, updated_at = now()
   WHERE character_id = p_character_id AND amount >= total_cost
  RETURNING * INTO wallet_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Saldo insuficiente'; END IF;

  IF item_row.stock <> -1 THEN
    UPDATE public.vendor_items
       SET stock = stock - p_quantity
     WHERE id = p_vendor_item_id AND stock >= p_quantity;
    IF NOT FOUND THEN RAISE EXCEPTION 'Estoque insuficiente'; END IF;
  END IF;

  INSERT INTO public.character_inventory(character_id, item_id, quantity)
  VALUES (p_character_id, item_row.item_id, p_quantity)
  ON CONFLICT (character_id, item_id) DO UPDATE
    SET quantity = public.character_inventory.quantity + EXCLUDED.quantity;

  INSERT INTO public.character_transactions(
    from_character_id, to_character_id, amount, item_id, kind)
  VALUES (NULL, p_character_id, total_cost, item_row.item_id, 'compra');

  RETURN wallet_row;
END; $$;
REVOKE ALL ON FUNCTION public.purchase_from_vendor(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_from_vendor(uuid, uuid, integer) TO authenticated;

-- 6. Resgate único ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_combat_reward(
  p_reward_id uuid,
  p_character_id uuid
) RETURNS public.combat_rewards
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  reward_row public.combat_rewards;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  SELECT * INTO reward_row FROM public.combat_rewards
   WHERE id = p_reward_id AND character_id = p_character_id
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recompensa não encontrada'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.characters c
                  WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;
  IF reward_row.claimed THEN
    RAISE EXCEPTION 'Esta recompensa já foi reclamada';
  END IF;

  UPDATE public.combat_rewards SET claimed = true
   WHERE id = p_reward_id AND NOT claimed
  RETURNING * INTO reward_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta recompensa já foi reclamada'; END IF;

  INSERT INTO public.character_wallets(character_id, amount)
  VALUES (p_character_id, reward_row.coins)
  ON CONFLICT (character_id) DO UPDATE
    SET amount = public.character_wallets.amount + EXCLUDED.amount,
        updated_at = now();

  IF reward_row.item_id IS NOT NULL THEN
    INSERT INTO public.character_inventory(character_id, item_id, quantity)
    VALUES (p_character_id, reward_row.item_id, 1)
    ON CONFLICT (character_id, item_id) DO UPDATE
      SET quantity = public.character_inventory.quantity + 1;
  END IF;

  INSERT INTO public.character_transactions(
    from_character_id, to_character_id, amount, item_id, kind)
  VALUES (NULL, p_character_id, reward_row.coins, reward_row.item_id, 'recompensa');

  RETURN reward_row;
END; $$;
REVOKE ALL ON FUNCTION public.claim_combat_reward(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_combat_reward(uuid, uuid) TO authenticated;

-- add_coins é administrativa; cliente autenticado não pode cunhar moeda.
REVOKE ALL ON FUNCTION public.add_coins(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_coins(uuid, bigint) TO service_role;

-- 7. Geração idempotente da recompensa -------------------------------------------
-- Espelhado em src/features/economy_expanded/rules.ts para testes/exibição.
CREATE OR REPLACE FUNCTION public.eldoria_combat_reward_coins(
  p_winner_level integer,
  p_loser_level integer
) RETURNS bigint
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT LEAST(250::bigint,
    10::bigint
    + GREATEST(1, LEAST(60, COALESCE(p_loser_level, 1)))::bigint * 5
    + GREATEST(0,
        GREATEST(1, LEAST(60, COALESCE(p_loser_level, 1)))
        - GREATEST(1, LEAST(60, COALESCE(p_winner_level, 1))))::bigint * 2);
$$;
REVOKE ALL ON FUNCTION public.eldoria_combat_reward_coins(integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eldoria_combat_reward_coins(integer, integer)
  TO service_role;

CREATE OR REPLACE FUNCTION public.create_combat_reward_on_completion()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  winner public.combat_participants;
  loser public.combat_participants;
  reward_item text;
BEGIN
  -- Só a transição active -> completed (morte). Fuga usa status fled.
  IF OLD.status <> 'active' OR NEW.status <> 'completed'
     OR NEW.winner_character_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO winner FROM public.combat_participants
   WHERE combat_id = NEW.id AND character_id = NEW.winner_character_id;
  SELECT * INTO loser FROM public.combat_participants
   WHERE combat_id = NEW.id AND character_id <> NEW.winner_character_id;
  IF winner.character_id IS NULL OR loser.character_id IS NULL
     OR loser.is_alive OR loser.is_fled THEN
    RETURN NEW;
  END IF;

  -- Loot simples e determinístico: oponente nível 5+ deixa uma poção menor.
  reward_item := CASE WHEN loser.level >= 5 THEN 'pocao-de-cura-menor' ELSE NULL END;

  INSERT INTO public.combat_rewards(combat_id, character_id, coins, item_id)
  VALUES (
    NEW.id,
    winner.character_id,
    public.eldoria_combat_reward_coins(winner.level, loser.level),
    reward_item
  )
  ON CONFLICT (combat_id, character_id) DO NOTHING;

  IF reward_item IS NOT NULL THEN
    INSERT INTO public.combat_loot(
      combat_id, item_id, quantity, dropped_by_character_id)
    VALUES (NEW.id, reward_item, 1, loser.character_id)
    ON CONFLICT (combat_id) DO NOTHING;
  END IF;

  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.create_combat_reward_on_completion()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS combats_create_reward ON public.combats;
CREATE TRIGGER combats_create_reward
  AFTER UPDATE OF status, winner_character_id ON public.combats
  FOR EACH ROW EXECUTE FUNCTION public.create_combat_reward_on_completion();

NOTIFY pgrst, 'reload schema';

COMMIT;
