-- Eldoria — Fase 05: Economia e recursos
-- Schema: moeda (carteiras), itens, inventário e transações entre personagens.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar drizzle/ e supabase/migrations/ à mão).
-- Este arquivo é idempotente: pode ser executado mais de uma vez com segurança.

-- 1. Carteiras de moeda -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_wallets (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_wallets_amount ON public.character_wallets(amount);

ALTER TABLE public.character_wallets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_wallets TO authenticated;
GRANT ALL ON public.character_wallets TO service_role;

-- Cada conta lê só a carteira dos próprios personagens.
DROP POLICY IF EXISTS character_wallets_read ON public.character_wallets;
CREATE POLICY character_wallets_read ON public.character_wallets FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()));

-- Cinto e suspensório: escrita direta bloqueada; só funções transacionais mexem.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.character_wallets FROM authenticated, anon;

-- Saldo inicial de 50 moedas para todo personagem novo (e para os já existentes).
CREATE OR REPLACE FUNCTION public.assign_starting_wallet() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.character_wallets(character_id, amount)
  VALUES (NEW.id, 50)
  ON CONFLICT (character_id) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.assign_starting_wallet() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS characters_starting_wallet ON public.characters;
CREATE TRIGGER characters_starting_wallet AFTER INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.assign_starting_wallet();

INSERT INTO public.character_wallets(character_id, amount)
SELECT c.id, 50 FROM public.characters c
ON CONFLICT (character_id) DO NOTHING;

-- 2. Catálogo de itens -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.items (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text NOT NULL CHECK (char_length(description) <= 800),
  kind text NOT NULL CHECK (kind IN ('arma','armadura','poção','comida','material','joia','chave','livro','outro')),
  value bigint NOT NULL DEFAULT 0 CHECK (value >= 0),
  weight numeric(5,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS items_kind ON public.items(kind);

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.items TO authenticated;
GRANT ALL ON public.items TO service_role;

DROP POLICY IF EXISTS items_read ON public.items;
CREATE POLICY items_read ON public.items FOR SELECT TO authenticated USING (true);

-- 3. Inventário dos personagens -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.items(id),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  equipped boolean NOT NULL DEFAULT false,
  acquired_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_inventory_character ON public.character_inventory(character_id);
CREATE INDEX IF NOT EXISTS character_inventory_item ON public.character_inventory(item_id);
CREATE UNIQUE INDEX IF NOT EXISTS character_inventory_one_equipped_per_item
  ON public.character_inventory(character_id, item_id) WHERE equipped;

ALTER TABLE public.character_inventory ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_inventory TO authenticated;
GRANT ALL ON public.character_inventory TO service_role;

DROP POLICY IF EXISTS character_inventory_read ON public.character_inventory;
CREATE POLICY character_inventory_read ON public.character_inventory FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.character_inventory FROM authenticated, anon;

-- 4. Transações entre personagens ---------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  to_character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  item_id text REFERENCES public.items(id),
  kind text NOT NULL CHECK (kind IN ('pagamento','doação','compra','venda','recompensa','multa')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_transactions_from ON public.character_transactions(from_character_id);
CREATE INDEX IF NOT EXISTS character_transactions_to ON public.character_transactions(to_character_id);
CREATE INDEX IF NOT EXISTS character_transactions_created ON public.character_transactions(created_at DESC);

ALTER TABLE public.character_transactions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_transactions TO authenticated;
GRANT ALL ON public.character_transactions TO service_role;

DROP POLICY IF EXISTS character_transactions_read ON public.character_transactions;
CREATE POLICY character_transactions_read ON public.character_transactions FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.characters c WHERE c.id = to_character_id AND c.owner_id = auth.uid())
    OR (from_character_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.characters c WHERE c.id = from_character_id AND c.owner_id = auth.uid()))
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.character_transactions FROM authenticated, anon;

-- 5. Operações transacionais -------------------------------------------------------

-- Transfere moeda entre dois personagens da mesma conta (ou pagamento entre contas
-- quando o remetente for o próprio personagem autenticado).
CREATE OR REPLACE FUNCTION public.transfer_coins(
  p_from_character_id uuid,
  p_to_character_id uuid,
  p_amount bigint
) RETURNS public.character_wallets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  from_owner uuid;
  to_owner uuid;
  from_row public.character_wallets;
  to_row public.character_wallets;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Quantia inválida'; END IF;

  -- Remetente deve pertencer à conta autenticada.
  SELECT owner_id INTO from_owner FROM public.characters WHERE id = p_from_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem de origem indisponível'; END IF;
  IF from_owner <> uid THEN RAISE EXCEPTION 'Este personagem não está disponível na sua conta'; END IF;

  -- Destinatário deve existir.
  SELECT owner_id INTO to_owner FROM public.characters WHERE id = p_to_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem de destino indisponível'; END IF;

  -- Saldo suficiente.
  SELECT * INTO from_row FROM public.character_wallets WHERE character_id = p_from_character_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Carteira do remetente não encontrada'; END IF;
  IF from_row.amount < p_amount THEN RAISE EXCEPTION 'Saldo insuficiente'; END IF;

  -- Débito do remetente.
  UPDATE public.character_wallets
     SET amount = amount - p_amount, updated_at = now()
   WHERE character_id = p_from_character_id;

  -- Crédito do destinatário (cria carteira se não existir).
  SELECT * INTO to_row FROM public.character_wallets WHERE character_id = p_to_character_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.character_wallets(character_id, amount)
    VALUES (p_to_character_id, p_amount)
    ON CONFLICT (character_id) DO UPDATE SET amount = character_wallets.amount + p_amount, updated_at = now()
    RETURNING * INTO to_row;
  ELSE
    UPDATE public.character_wallets
       SET amount = amount + p_amount, updated_at = now()
     WHERE character_id = p_to_character_id
    RETURNING * INTO to_row;
  END IF;

  -- Registro da transação.
  INSERT INTO public.character_transactions(from_character_id, to_character_id, amount, kind)
  VALUES (p_from_character_id, p_to_character_id, p_amount, 'pagamento');

  RETURN from_row;
END; $$;
REVOKE ALL ON FUNCTION public.transfer_coins(uuid, uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_coins(uuid, uuid, bigint) TO authenticated;

-- Adiciona moeda à carteira (apenas service_role / administrador).
CREATE OR REPLACE FUNCTION public.add_coins(p_character_id uuid, p_amount bigint)
RETURNS public.character_wallets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  row public.character_wallets;
BEGIN
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Quantia inválida'; END IF;

  SELECT * INTO row FROM public.character_wallets WHERE character_id = p_character_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.character_wallets(character_id, amount)
    VALUES (p_character_id, p_amount)
    RETURNING * INTO row;
  ELSE
    UPDATE public.character_wallets
       SET amount = amount + p_amount, updated_at = now()
     WHERE character_id = p_character_id
    RETURNING * INTO row;
  END IF;

  INSERT INTO public.character_transactions(from_character_id, to_character_id, amount, kind)
  VALUES (NULL, p_character_id, p_amount, 'recompensa');

  RETURN row;
END; $$;
REVOKE ALL ON FUNCTION public.add_coins(uuid, bigint) FROM PUBLIC, anon;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';
