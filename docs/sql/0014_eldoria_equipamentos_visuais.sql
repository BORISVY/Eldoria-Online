-- Eldoria — Equipamentos visuais (paper-doll)
-- Aplicar DEPOIS de 0002–0013 pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão.
-- Idempotente e transacional.
--
-- Cada item equipável declara seu slot em items.equipment_slot e cada
-- linha de inventário equipada guarda o slot ocupado. O backend valida
-- posse, slot do item e unicidade por slot; o cliente nunca escreve
-- inventário diretamente. Nenhum stat novo é inventado: equipamento é
-- visual/organizacional nesta fase e não altera dano/defesa.

BEGIN;

LOCK TABLE public.items, public.character_inventory,
  public.character_wallets IN EXCLUSIVE MODE;

-- 1. Slots -------------------------------------------------------------------
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS equipment_slot text;
ALTER TABLE public.items
  DROP CONSTRAINT IF EXISTS items_equipment_slot_check;
ALTER TABLE public.items
  ADD CONSTRAINT items_equipment_slot_check
  CHECK (
    equipment_slot IS NULL
    OR equipment_slot IN (
      'head', 'chest', 'legs', 'feet', 'main_hand', 'off_hand',
      'cape', 'ring', 'mount', 'bag'
    )
  );

ALTER TABLE public.character_inventory
  ADD COLUMN IF NOT EXISTS equipped_slot text;
ALTER TABLE public.character_inventory
  DROP CONSTRAINT IF EXISTS character_inventory_equipped_slot_check;
ALTER TABLE public.character_inventory
  ADD CONSTRAINT character_inventory_equipped_slot_check
  CHECK (
    equipped_slot IS NULL
    OR equipped_slot IN (
      'head', 'chest', 'legs', 'feet', 'main_hand', 'off_hand',
      'cape', 'ring', 'mount', 'bag'
    )
  );

-- Itens já conhecidos ganham slot; os demais continuam não equipáveis.
UPDATE public.items SET equipment_slot = 'main_hand'
 WHERE id = 'adaga-de-ferro';
UPDATE public.items SET equipment_slot = 'chest'
 WHERE id = 'gibao-de-couro';

-- Backfill do que já estava equipado pelo modelo antigo (equipped boolean).
UPDATE public.character_inventory ci
   SET equipped_slot = i.equipment_slot
  FROM public.items i
 WHERE i.id = ci.item_id
   AND ci.equipped
   AND ci.equipped_slot IS NULL
   AND i.equipment_slot IS NOT NULL;

-- Equipado sem slot válido volta para a mochila (estado coerente).
UPDATE public.character_inventory
   SET equipped = false
 WHERE equipped AND equipped_slot IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS character_inventory_one_per_slot
  ON public.character_inventory(character_id, equipped_slot)
  WHERE equipped_slot IS NOT NULL;

-- 2. Novos itens equipáveis no catálogo e na Mira -----------------------------
INSERT INTO public.items(id, name, description, kind, value, weight, equipment_slot) VALUES
  ('elmo-de-ferro', 'Elmo de ferro', 'Elmo simples de ferro batido, comum na guarda das estradas.', 'armadura', 55, 2.20, 'head'),
  ('calcas-de-couro', 'Calças de couro', 'Calças reforçadas para trilhas, montaria e trabalho pesado.', 'armadura', 38, 1.40, 'legs'),
  ('botas-de-viagem', 'Botas de viagem', 'Botas gastas e confortáveis, feitas para longas estradas.', 'armadura', 30, 1.10, 'feet'),
  ('escudo-de-madeira', 'Escudo de madeira', 'Escudo redondo de tábuas reforçadas com aro de ferro.', 'armadura', 48, 3.40, 'off_hand'),
  ('capa-do-viajante', 'Capa do viajante', 'Capa pesada que protege do vento e da chuva das Marcas.', 'outro', 26, 1.00, 'cape'),
  ('anel-de-bronze', 'Anel de bronze', 'Anel simples de bronze, marca de viajantes e mensageiros.', 'joia', 42, 0.05, 'ring')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  kind = EXCLUDED.kind,
  value = EXCLUDED.value,
  weight = EXCLUDED.weight,
  equipment_slot = EXCLUDED.equipment_slot;

-- IDs determinísticos; reaplicar atualiza preço, mas não repõe estoque gasto.
INSERT INTO public.vendor_items(id, vendor_id, item_id, price, stock) VALUES
  ('00000000-0000-4000-8000-000000001411', '00000000-0000-4000-8000-000000000901', 'elmo-de-ferro', 55, 2),
  ('00000000-0000-4000-8000-000000001412', '00000000-0000-4000-8000-000000000901', 'calcas-de-couro', 38, 3),
  ('00000000-0000-4000-8000-000000001413', '00000000-0000-4000-8000-000000000901', 'botas-de-viagem', 30, 4),
  ('00000000-0000-4000-8000-000000001414', '00000000-0000-4000-8000-000000000901', 'escudo-de-madeira', 48, 2),
  ('00000000-0000-4000-8000-000000001415', '00000000-0000-4000-8000-000000000901', 'capa-do-viajante', 26, 5),
  ('00000000-0000-4000-8000-000000001416', '00000000-0000-4000-8000-000000000901', 'anel-de-bronze', 42, 3)
ON CONFLICT (id) DO UPDATE SET
  vendor_id = EXCLUDED.vendor_id,
  item_id = EXCLUDED.item_id,
  price = EXCLUDED.price;

-- 3. Estado do paper-doll ------------------------------------------------------
-- Capacidade é derivada da força real (20 + força × 2 kg); sem atributos
-- inicializados, usa força 10. Peso total soma quantidade × peso do item.
CREATE OR REPLACE FUNCTION public.get_equipment(p_character_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  hero public.characters;
  payload jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  SELECT * INTO hero
    FROM public.characters
   WHERE id = p_character_id AND owner_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT jsonb_build_object(
    'character', jsonb_build_object(
      'id', hero.id,
      'name', hero.name,
      'level', hero.level,
      'class_id', hero.class_id,
      'race', hero.race,
      'appearance', hero.appearance
    ),
    'coins', COALESCE((
      SELECT w.amount FROM public.character_wallets w
       WHERE w.character_id = p_character_id
    ), 0),
    'capacity_kg', 20 + COALESCE((
      SELECT a.strength FROM public.character_attributes a
       WHERE a.character_id = p_character_id
    ), 10) * 2,
    'total_weight_kg', COALESCE((
      SELECT round(sum(ci.quantity * i.weight)::numeric, 2)
        FROM public.character_inventory ci
        JOIN public.items i ON i.id = ci.item_id
       WHERE ci.character_id = p_character_id
    ), 0),
    'items', COALESCE((
      SELECT jsonb_agg(item_payload ORDER BY item_name)
        FROM (
          SELECT i.name AS item_name, jsonb_build_object(
            'inventory_id', ci.id,
            'item_id', i.id,
            'name', i.name,
            'description', i.description,
            'kind', i.kind,
            'value', i.value,
            'weight', i.weight,
            'equipment_slot', i.equipment_slot,
            'quantity', ci.quantity,
            'equipped', ci.equipped,
            'equipped_slot', ci.equipped_slot
          ) AS item_payload
            FROM public.character_inventory ci
            JOIN public.items i ON i.id = ci.item_id
           WHERE ci.character_id = p_character_id
        ) inventory_rows
    ), '[]'::jsonb)
  ) INTO payload;

  RETURN payload;
END; $$;
REVOKE ALL ON FUNCTION public.get_equipment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_equipment(uuid) TO authenticated;

-- 4. Equipar / desequipar validados -------------------------------------------
CREATE OR REPLACE FUNCTION public.equip_item(
  p_character_id uuid,
  p_item_id text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  item_row public.items;
  inventory_row public.character_inventory;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
     FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  SELECT * INTO item_row FROM public.items WHERE id = p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item desconhecido'; END IF;
  IF item_row.equipment_slot IS NULL THEN
    RAISE EXCEPTION 'Este item não pode ser equipado';
  END IF;

  SELECT * INTO inventory_row
    FROM public.character_inventory
   WHERE character_id = p_character_id AND item_id = p_item_id
   FOR UPDATE;
  IF NOT FOUND OR inventory_row.quantity < 1 THEN
    RAISE EXCEPTION 'Você não possui este item';
  END IF;

  -- Um item por slot: o anterior volta para a mochila.
  UPDATE public.character_inventory
     SET equipped = false, equipped_slot = NULL
   WHERE character_id = p_character_id
     AND equipped_slot = item_row.equipment_slot
     AND id <> inventory_row.id;

  UPDATE public.character_inventory
     SET equipped = true, equipped_slot = item_row.equipment_slot
   WHERE id = inventory_row.id
  RETURNING * INTO inventory_row;

  RETURN jsonb_build_object(
    'item_id', inventory_row.item_id,
    'equipped', true,
    'equipped_slot', inventory_row.equipped_slot
  );
END; $$;
REVOKE ALL ON FUNCTION public.equip_item(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_item(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.unequip_item(
  p_character_id uuid,
  p_slot text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  inventory_row public.character_inventory;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_slot NOT IN (
    'head', 'chest', 'legs', 'feet', 'main_hand', 'off_hand',
    'cape', 'ring', 'mount', 'bag'
  ) THEN
    RAISE EXCEPTION 'Slot inválido';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.characters c
     WHERE c.id = p_character_id AND c.owner_id = uid
     FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  UPDATE public.character_inventory
     SET equipped = false, equipped_slot = NULL
   WHERE character_id = p_character_id AND equipped_slot = p_slot
  RETURNING * INTO inventory_row;

  RETURN jsonb_build_object(
    'item_id', inventory_row.item_id,
    'equipped', false,
    'equipped_slot', NULL
  );
END; $$;
REVOKE ALL ON FUNCTION public.unequip_item(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unequip_item(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
