-- Eldoria — Fase 07: Economia expandida
-- Schema: recompensas de combate, loot, compras de NPCs e integração entre combate e carteira/inventário.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar drizzle/ e supabase/migrations/ à mão).
-- Este arquivo é idempotente: pode ser executado mais de uma vez com segurança.

-- 1. Recompensas de combate -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  coins bigint NOT NULL DEFAULT 0 CHECK (coins >= 0),
  item_id text REFERENCES public.items(id),
  claimed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_rewards_combat ON public.combat_rewards(combat_id);
CREATE INDEX IF NOT EXISTS combat_rewards_character ON public.combat_rewards(character_id);

ALTER TABLE public.combat_rewards ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_rewards TO authenticated;
GRANT ALL ON public.combat_rewards TO service_role;

DROP POLICY IF EXISTS combat_rewards_read ON public.combat_rewards;
CREATE POLICY combat_rewards_read ON public.combat_rewards FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_rewards FROM authenticated, anon;

-- 2. Loot dropado por combate ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_loot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.items(id),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  dropped_by_character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_loot_combat ON public.combat_loot(combat_id);

ALTER TABLE public.combat_loot ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_loot TO authenticated;
GRANT ALL ON public.combat_loot TO service_role;

DROP POLICY IF EXISTS combat_loot_read ON public.combat_loot;
CREATE POLICY combat_loot_read ON public.combat_loot FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combat_loot.combat_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_loot FROM authenticated, anon;

-- 3. NPCs vendedores ----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.npc_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  location_id text NOT NULL REFERENCES public.locations(id),
  description text NOT NULL CHECK (char_length(description) <= 800),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS npc_vendors_location ON public.npc_vendors(location_id);

ALTER TABLE public.npc_vendors ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.npc_vendors TO authenticated;
GRANT ALL ON public.npc_vendors TO service_role;

DROP POLICY IF EXISTS npc_vendors_read ON public.npc_vendors;
CREATE POLICY npc_vendors_read ON public.npc_vendors FOR SELECT TO authenticated USING (true);

-- 4. Itens à venda pelos NPCs -------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.vendor_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.npc_vendors(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.items(id),
  price bigint NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock integer NOT NULL DEFAULT -1 CHECK (stock >= -1), -- -1 = ilimitado
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vendor_items_vendor ON public.vendor_items(vendor_id);

ALTER TABLE public.vendor_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.vendor_items TO authenticated;
GRANT ALL ON public.vendor_items TO service_role;

DROP POLICY IF EXISTS vendor_items_read ON public.vendor_items;
CREATE POLICY vendor_items_read ON public.vendor_items FOR SELECT TO authenticated USING (true);

-- 5. Operações transacionais --------------------------------------------------------

-- Reivindicar recompensa de combate (moeda e/ou item).
CREATE OR REPLACE FUNCTION public.claim_combat_reward(
  p_reward_id uuid,
  p_character_id uuid
) RETURNS public.combat_rewards
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  reward_row public.combat_rewards;
  wallet_row public.character_wallets;
  inventory_row public.character_inventory;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- A recompensa deve pertencer ao personagem da conta autenticada e não ter sido reclamada.
  SELECT * INTO reward_row FROM public.combat_rewards
   WHERE id = p_reward_id AND character_id = p_character_id AND NOT claimed FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recompensa não encontrada ou já reclamada'; END IF;

  -- O personagem deve pertencer à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  -- Crédito de moeda.
  IF reward_row.coins > 0 THEN
    SELECT * INTO wallet_row FROM public.character_wallets WHERE character_id = p_character_id FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO public.character_wallets(character_id, amount)
      VALUES (p_character_id, reward_row.coins)
      RETURNING * INTO wallet_row;
    ELSE
      UPDATE public.character_wallets
         SET amount = amount + reward_row.coins, updated_at = now()
       WHERE character_id = p_character_id
      RETURNING * INTO wallet_row;
    END IF;
  END IF;

  -- Crédito de item.
  IF reward_row.item_id IS NOT NULL THEN
    SELECT * INTO inventory_row FROM public.character_inventory
     WHERE character_id = p_character_id AND item_id = reward_row.item_id FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO public.character_inventory(character_id, item_id, quantity)
      VALUES (p_character_id, reward_row.item_id, 1);
    ELSE
      UPDATE public.character_inventory
         SET quantity = quantity + 1
       WHERE character_id = p_character_id AND item_id = reward_row.item_id;
    END IF;
  END IF;

  -- Marca como reclamada.
  UPDATE public.combat_rewards
     SET claimed = true
   WHERE id = p_reward_id
   RETURNING * INTO reward_row;

  INSERT INTO public.character_transactions(from_character_id, to_character_id, amount, kind)
  VALUES (NULL, p_character_id, reward_row.coins, 'recompensa');

  RETURN reward_row;
END; $$;
REVOKE ALL ON FUNCTION public.claim_combat_reward(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_combat_reward(uuid, uuid) TO authenticated;

-- Comprar item de um NPC vendedor.
CREATE OR REPLACE FUNCTION public.purchase_from_vendor(
  p_character_id uuid,
  p_vendor_item_id uuid,
  p_quantity integer
) RETURNS public.character_wallets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  vendor_item_row public.vendor_items;
  wallet_row public.character_wallets;
  total_cost bigint;
  inventory_row public.character_inventory;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_quantity <= 0 THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;

  -- O comprador pertence à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  -- O item do vendedor deve existir.
  SELECT * INTO vendor_item_row FROM public.vendor_items WHERE id = p_vendor_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado neste vendedor'; END IF;

  -- Verifica estoque (se não for ilimitado).
  IF vendor_item_row.stock > -1 AND vendor_item_row.stock < p_quantity THEN
    RAISE EXCEPTION 'Estoque insuficiente';
  END IF;

  total_cost := vendor_item_row.price * p_quantity;

  -- Verifica saldo.
  SELECT * INTO wallet_row FROM public.character_wallets WHERE character_id = p_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada'; END IF;
  IF wallet_row.amount < total_cost THEN RAISE EXCEPTION 'Saldo insuficiente'; END IF;

  -- Debita moeda.
  UPDATE public.character_wallets
     SET amount = amount - total_cost, updated_at = now()
   WHERE character_id = p_character_id;

  -- Reduz estoque (se não for ilimitado).
  IF vendor_item_row.stock > -1 THEN
    UPDATE public.vendor_items
       SET stock = stock - p_quantity
     WHERE id = p_vendor_item_id;
  END IF;

  -- Adiciona item ao inventário do comprador.
  SELECT * INTO inventory_row FROM public.character_inventory
   WHERE character_id = p_character_id AND item_id = vendor_item_row.item_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.character_inventory(character_id, item_id, quantity)
    VALUES (p_character_id, vendor_item_row.item_id, p_quantity);
  ELSE
    UPDATE public.character_inventory
       SET quantity = quantity + p_quantity
     WHERE character_id = p_character_id AND item_id = vendor_item_row.item_id;
  END IF;

  -- Registro da transação.
  INSERT INTO public.character_transactions(from_character_id, to_character_id, amount, kind)
  VALUES (NULL, p_character_id, total_cost, 'compra');

  -- Retorna a carteira atualizada do comprador.
  SELECT * INTO wallet_row FROM public.character_wallets WHERE character_id = p_character_id;
  RETURN wallet_row;
END; $$;
REVOKE ALL ON FUNCTION public.purchase_from_vendor(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_from_vendor(uuid, uuid, integer) TO authenticated;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';
