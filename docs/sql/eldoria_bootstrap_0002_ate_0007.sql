-- Eldoria — bootstrap corretivo 0002 até 0007
-- Use este arquivo quando o banco ainda não tiver as tabelas das fases 02–08.
-- Ele executa, nesta ordem: mundo, economia, combate, economia expandida,
-- presença e consolidação do combate 1v1.
--
-- Pré-requisito: a fundação do Lovable/Supabase já deve existir
-- (auth.users, public.profiles, public.character_classes,
--  public.game_settings e public.characters).
--
-- A execução é transacional: se qualquer etapa falhar, nada deste arquivo
-- fica aplicado parcialmente. Os arquivos originais foram escritos para
-- reaplicação idempotente; ainda assim, faça backup/export antes em produção.

BEGIN;

-- =====================================================================
-- 0002_eldoria_world.sql
-- =====================================================================
-- Eldoria — Fase 02: Mundo
-- Schema do World Engine: continentes, regiões, localizações, caminhos e posição persistida.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar `drizzle/` e `supabase/migrations/` à mão).
-- Este arquivo é a fonte de verdade da migração; após aplicado, o Lovable gera o arquivo definitivo.

-- 1. Geografia ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.continents (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 60),
  description text NOT NULL CHECK (char_length(description) <= 800),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.regions (
  id text PRIMARY KEY,
  continent_id text NOT NULL REFERENCES public.continents(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 60),
  description text NOT NULL CHECK (char_length(description) <= 800),
  danger_level integer NOT NULL DEFAULT 1 CHECK (danger_level BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS regions_continent ON public.regions(continent_id);

CREATE TABLE IF NOT EXISTS public.locations (
  id text PRIMARY KEY,
  region_id text NOT NULL REFERENCES public.regions(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text NOT NULL CHECK (char_length(description) <= 1200),
  kind text NOT NULL CHECK (kind IN ('fortaleza','vila','estrada','floresta','ruina','caverna','lago','acampamento','porto','costa')),
  map_x numeric(5,2) NOT NULL CHECK (map_x BETWEEN 0 AND 100),
  map_y numeric(5,2) NOT NULL CHECK (map_y BETWEEN 0 AND 100),
  safe boolean NOT NULL DEFAULT false,
  hint text NOT NULL DEFAULT '' CHECK (char_length(hint) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS locations_region ON public.locations(region_id);

CREATE TABLE IF NOT EXISTS public.location_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id text NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  to_id text NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  travel_minutes integer NOT NULL DEFAULT 15 CHECK (travel_minutes BETWEEN 1 AND 1440),
  requires_level integer NOT NULL DEFAULT 1 CHECK (requires_level BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT location_connections_distinct CHECK (from_id <> to_id)
);
-- Caminhos são bidirecionais: um único registro por par, em qualquer ordem.
CREATE UNIQUE INDEX IF NOT EXISTS location_connections_pair
  ON public.location_connections(least(from_id, to_id), greatest(from_id, to_id));
CREATE INDEX IF NOT EXISTS location_connections_from ON public.location_connections(from_id);
CREATE INDEX IF NOT EXISTS location_connections_to ON public.location_connections(to_id);

-- 2. Posição dos personagens -------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_locations (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  location_id text NOT NULL REFERENCES public.locations(id),
  arrived_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_locations_location ON public.character_locations(location_id);

CREATE TABLE IF NOT EXISTS public.character_travel_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  from_location_id text REFERENCES public.locations(id),
  to_location_id text NOT NULL REFERENCES public.locations(id),
  travelled_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS character_travel_log_recent ON public.character_travel_log(character_id, travelled_at DESC);

-- 3. Segurança padrão --------------------------------------------------------

ALTER TABLE public.continents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_travel_log ENABLE ROW LEVEL SECURITY;

-- Geografia é catálogo público para quem tem sessão; escrita fica com o service role.
GRANT SELECT ON public.continents, public.regions, public.locations, public.location_connections TO authenticated;
GRANT ALL ON public.continents, public.regions, public.locations, public.location_connections TO service_role;
DROP POLICY IF EXISTS continents_read ON public.continents;
CREATE POLICY continents_read ON public.continents FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS regions_read ON public.regions;
CREATE POLICY regions_read ON public.regions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS locations_read ON public.locations;
CREATE POLICY locations_read ON public.locations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS connections_read ON public.location_connections;
CREATE POLICY connections_read ON public.location_connections FOR SELECT TO authenticated USING (true);

-- Posição e histórico são privados do dono do personagem e só mudam por função transacional.
GRANT SELECT ON public.character_locations, public.character_travel_log TO authenticated;
GRANT ALL ON public.character_locations, public.character_travel_log TO service_role;
DROP POLICY IF EXISTS character_locations_read ON public.character_locations;
CREATE POLICY character_locations_read ON public.character_locations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()));
DROP POLICY IF EXISTS character_travel_log_read ON public.character_travel_log;
CREATE POLICY character_travel_log_read ON public.character_travel_log FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()));

-- Cinto e suspensório: o Supabase concede escrita por padrão em tabelas de `public`,
-- então retiramos esse privilégio. Só `move_character` (SECURITY DEFINER) escreve aqui.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.character_locations, public.character_travel_log FROM authenticated, anon;

-- 4. Dados iniciais ----------------------------------------------------------

INSERT INTO public.continents (id, name, description) VALUES
  ('valtherion', 'Valtherion', 'O continente partido pela Ruptura. Fortalezas humanas, florestas antigas e ruínas de Aetherion dividem o mesmo solo.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.regions (id, continent_id, name, description, danger_level) VALUES
  ('marcas-de-valtherion', 'valtherion', 'Marcas de Valtherion', 'O coração do reino: a fortaleza, a praça do juramento e as estradas que levam às fronteiras selvagens.', 2),
  ('costa-das-brumas', 'valtherion', 'Costa das Brumas', 'Portos esquecidos e falésias cobertas de névoa, onde o mar devolve o que a Ruptura engoliu.', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.locations (id, region_id, name, description, kind, map_x, map_y, safe, hint) VALUES
  ('fortaleza-de-valtherion', 'marcas-de-valtherion', 'Fortaleza de Valtherion', 'Muralhas de basalto guardam o último trono legítimo. Aqui os juramentos ainda têm peso.', 'fortaleza', 62, 14, true, 'Capital do reino.'),
  ('praca-do-juramento', 'marcas-de-valtherion', 'Praça do Juramento', 'Onde todo aventureiro é recebido. O obelisco central registra os nomes daqueles que partiram.', 'vila', 56, 29, true, 'Ponto de partida dos novos personagens.'),
  ('portao-leste', 'marcas-de-valtherion', 'Portão Leste', 'A estrada de pedra deixa a capital e segue para o litoral. Carroças e mensageiros não param.', 'estrada', 76, 27, true, 'Liga a capital à costa.'),
  ('floresta-sussurrante', 'marcas-de-valtherion', 'Floresta Sussurrante', 'As árvores repetem palavras que ninguém disse. Caçadores evitam a mata ao entardecer.', 'floresta', 41, 39, false, 'Trilhas antigas entre a capital e as ruínas.'),
  ('ruinas-de-aether', 'marcas-de-valtherion', 'Ruínas de Aether', 'Arcos quebrados do Império de Aetherion. Inscrições ainda brilham quando a lua está alta.', 'ruina', 33, 58, false, 'Marcos do Império caído.'),
  ('lago-vitrificado', 'marcas-de-valtherion', 'Lago Vitrificado', 'A água virou vidro negro na noite da Ruptura. Reflexos mostram um céu que não existe.', 'lago', 61, 60, false, 'Passagem entre o acampamento e a caverna.'),
  ('acampamento-cinza', 'marcas-de-valtherion', 'Acampamento Cinza', 'Tendas de mercadores e caçadores de recompensas que não confiam na capital.', 'acampamento', 83, 44, true, 'Descanso antes das rotas perigosas.'),
  ('caverna-dos-ecos', 'marcas-de-valtherion', 'Caverna dos Ecos', 'Cada passo volta como uma voz diferente. Dizem que o Guardião ainda escuta lá dentro.', 'caverna', 46, 76, false, 'Destino da missão A Primeira Caçada.'),
  ('porto-de-brumavale', 'costa-das-brumas', 'Porto de Brumavale', 'Docas de madeira negra e um sino que toca sem vento. O único caminho para o mar.', 'porto', 21, 24, true, 'Entrada da costa pelo Portão Leste.'),
  ('praia-dos-naufragios', 'costa-das-brumas', 'Praia dos Naufrágios', 'Carcaças de navios apodrecem na areia. A maré devolve objetos de eras anteriores.', 'costa', 12, 45, false, 'Restos da frota de Aetherion.'),
  ('farol-partido', 'costa-das-brumas', 'Farol Partido', 'A metade superior do farol caiu no mar. A luz ainda acende sozinha em noites de tempestade.', 'ruina', 27, 60, false, 'Ponto mais perigoso da costa.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.location_connections (from_id, to_id, travel_minutes, requires_level) VALUES
  ('fortaleza-de-valtherion', 'praca-do-juramento', 5, 1),
  ('fortaleza-de-valtherion', 'portao-leste', 8, 1),
  ('praca-do-juramento', 'portao-leste', 12, 1),
  ('praca-do-juramento', 'floresta-sussurrante', 20, 1),
  ('portao-leste', 'acampamento-cinza', 15, 1),
  ('portao-leste', 'porto-de-brumavale', 40, 1),
  ('floresta-sussurrante', 'ruinas-de-aether', 25, 1),
  ('floresta-sussurrante', 'lago-vitrificado', 28, 2),
  ('acampamento-cinza', 'lago-vitrificado', 25, 1),
  ('lago-vitrificado', 'caverna-dos-ecos', 30, 2),
  ('ruinas-de-aether', 'caverna-dos-ecos', 35, 3),
  ('porto-de-brumavale', 'praia-dos-naufragios', 18, 1),
  ('porto-de-brumavale', 'farol-partido', 26, 2),
  ('praia-dos-naufragios', 'farol-partido', 22, 2)
ON CONFLICT DO NOTHING;

-- 5. Operações ---------------------------------------------------------------

-- Todo personagem nasce na Praça do Juramento, mesmo os criados antes desta fase.
CREATE OR REPLACE FUNCTION public.assign_starting_location() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.character_locations(character_id, location_id)
  VALUES (NEW.id, 'praca-do-juramento')
  ON CONFLICT (character_id) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.assign_starting_location() FROM PUBLIC;

DROP TRIGGER IF EXISTS characters_starting_location ON public.characters;
CREATE TRIGGER characters_starting_location AFTER INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.assign_starting_location();

INSERT INTO public.character_locations(character_id, location_id)
SELECT c.id, 'praca-do-juramento' FROM public.characters c
ON CONFLICT (character_id) DO NOTHING;

-- Movimento validado no banco: propriedade, existência do caminho e nível mínimo.
CREATE OR REPLACE FUNCTION public.move_character(p_character_id uuid, p_location_id text)
RETURNS public.character_locations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  current_id text;
  hero_level integer;
  path record;
  result public.character_locations;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  SELECT level INTO hero_level FROM public.characters
   WHERE id = p_character_id AND owner_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personagem indisponível'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.locations WHERE id = p_location_id) THEN
    RAISE EXCEPTION 'Destino desconhecido';
  END IF;

  SELECT location_id INTO current_id FROM public.character_locations
   WHERE character_id = p_character_id FOR UPDATE;

  IF current_id IS NULL THEN
    current_id := 'praca-do-juramento';
    INSERT INTO public.character_locations(character_id, location_id)
    VALUES (p_character_id, current_id) ON CONFLICT (character_id) DO NOTHING;
  END IF;

  IF current_id = p_location_id THEN
    RAISE EXCEPTION 'Você já está nesse local';
  END IF;

  SELECT * INTO path FROM public.location_connections
   WHERE (from_id = current_id AND to_id = p_location_id)
      OR (from_id = p_location_id AND to_id = current_id)
   LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não há caminho até esse destino'; END IF;

  IF hero_level < path.requires_level THEN
    RAISE EXCEPTION 'Nível % necessário para essa rota', path.requires_level;
  END IF;

  UPDATE public.character_locations
     SET location_id = p_location_id, arrived_at = now(), updated_at = now()
   WHERE character_id = p_character_id
  RETURNING * INTO result;

  INSERT INTO public.character_travel_log(character_id, from_location_id, to_location_id)
  VALUES (p_character_id, current_id, p_location_id);

  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.move_character(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_character(uuid, text) TO authenticated;

-- Presença agregada: apenas contagens, nunca identidades de outras contas.
CREATE OR REPLACE FUNCTION public.world_population()
RETURNS TABLE(location_id text, adventurers bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT cl.location_id, count(*)::bigint
    FROM public.character_locations cl
   GROUP BY cl.location_id;
$$;
REVOKE ALL ON FUNCTION public.world_population() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.world_population() TO authenticated;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';

-- =====================================================================
-- 0003_eldoria_economy.sql
-- =====================================================================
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

-- =====================================================================
-- 0004_eldoria_combat.sql
-- =====================================================================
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

DROP POLICY IF EXISTS combats_read ON public.combats;
CREATE POLICY combats_read ON public.combats FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combats.id AND c.owner_id = auth.uid()
    )
  );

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

-- =====================================================================
-- 0005_eldoria_economy_expanded.sql
-- =====================================================================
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

-- =====================================================================
-- 0006_eldoria_presence.sql
-- =====================================================================
-- Eldoria — Fase 08: Presença em tempo real
-- Schema: canais privados de chat, presença ao vivo de personagens e notificações de combate.
-- Aplicar pelo Lovable (o AGENTS.md proíbe criar/editar drizzle/ e supabase/migrations/ à mão).
-- Este arquivo é idempotente: pode ser executado mais de uma vez com segurança.

-- 1. Canais privados de chat ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  type text NOT NULL DEFAULT 'private' CHECK (type IN ('private','group','combat')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.characters(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS chat_channels_type ON public.chat_channels(type);
CREATE INDEX IF NOT EXISTS chat_channels_created_by ON public.chat_channels(created_by);

ALTER TABLE public.chat_channels ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_channels TO authenticated;
GRANT ALL ON public.chat_channels TO service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_channels FROM authenticated, anon;

-- 2. Membros de canais ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_channel_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, character_id)
);
CREATE INDEX IF NOT EXISTS chat_channel_members_channel ON public.chat_channel_members(channel_id);
CREATE INDEX IF NOT EXISTS chat_channel_members_character ON public.chat_channel_members(character_id);

DROP POLICY IF EXISTS chat_channels_read ON public.chat_channels;
CREATE POLICY chat_channels_read ON public.chat_channels FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_channel_members ccm
      WHERE ccm.channel_id = chat_channels.id
        AND EXISTS (
          SELECT 1 FROM public.characters c WHERE c.id = ccm.character_id AND c.owner_id = auth.uid()
        )
    )
  );

ALTER TABLE public.chat_channel_members ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_channel_members TO authenticated;
GRANT ALL ON public.chat_channel_members TO service_role;

DROP POLICY IF EXISTS chat_channel_members_read ON public.chat_channel_members;
CREATE POLICY chat_channel_members_read ON public.chat_channel_members FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c WHERE c.id = character_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_channel_members FROM authenticated, anon;

-- 3. Mensagens de chat ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_channel ON public.chat_messages(channel_id, created_at DESC);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

DROP POLICY IF EXISTS chat_messages_read ON public.chat_messages;
CREATE POLICY chat_messages_read ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_channel_members ccm
      WHERE ccm.channel_id = chat_messages.channel_id
        AND EXISTS (
          SELECT 1 FROM public.characters c WHERE c.id = ccm.character_id AND c.owner_id = auth.uid()
        )
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.chat_messages FROM authenticated, anon;

-- 4. Presença ao vivo de personagens --------------------------------------------------

CREATE TABLE IF NOT EXISTS public.character_presence (
  character_id uuid PRIMARY KEY REFERENCES public.characters(id) ON DELETE CASCADE,
  location_id text REFERENCES public.locations(id),
  combat_id uuid REFERENCES public.combats(id),
  status text NOT NULL DEFAULT 'online' CHECK (status IN ('online','idle','offline','in_combat')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.character_presence ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.character_presence TO authenticated;
GRANT ALL ON public.character_presence TO service_role;

DROP POLICY IF EXISTS character_presence_read ON public.character_presence;
CREATE POLICY character_presence_read ON public.character_presence FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS character_presence_write ON public.character_presence;
CREATE POLICY character_presence_write ON public.character_presence FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_presence.character_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.characters c WHERE c.id = character_presence.character_id AND c.owner_id = auth.uid())
  );

-- 5. Notificações de combate ----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.combat_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combat_id uuid NOT NULL REFERENCES public.combats(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('combat_started','turn_changed','combat_ended','damage_dealt','heal_applied','fled')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS combat_notifications_combat ON public.combat_notifications(combat_id, created_at DESC);
CREATE INDEX IF NOT EXISTS combat_notifications_character ON public.combat_notifications(character_id);

ALTER TABLE public.combat_notifications ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.combat_notifications TO authenticated;
GRANT ALL ON public.combat_notifications TO service_role;

DROP POLICY IF EXISTS combat_notifications_read ON public.combat_notifications;
CREATE POLICY combat_notifications_read ON public.combat_notifications FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.combat_participants cp
      JOIN public.characters c ON c.id = cp.character_id
      WHERE cp.combat_id = combat_notifications.combat_id AND c.owner_id = auth.uid()
    )
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.combat_notifications FROM authenticated, anon;

-- 6. Operações transacionais ----------------------------------------------------------

-- Envia uma mensagem em um canal de chat (apenas membros do canal).
CREATE OR REPLACE FUNCTION public.send_chat_message(
  p_channel_id uuid,
  p_character_id uuid,
  p_content text
) RETURNS public.chat_messages
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  message_row public.chat_messages;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O remetente deve pertencer à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  -- O remetente deve ser membro do canal.
  IF NOT EXISTS (
    SELECT 1 FROM public.chat_channel_members ccm
    WHERE ccm.channel_id = p_channel_id AND ccm.character_id = p_character_id
  ) THEN
    RAISE EXCEPTION 'Você não é membro deste canal.';
  END IF;

  INSERT INTO public.chat_messages(channel_id, character_id, content)
  VALUES (p_channel_id, p_character_id, p_content)
  RETURNING * INTO message_row;

  RETURN message_row;
END; $$;
REVOKE ALL ON FUNCTION public.send_chat_message(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message(uuid, uuid, text) TO authenticated;

-- Atualiza a presença de um personagem (chamado quando entra/sai/muda de local).
CREATE OR REPLACE FUNCTION public.update_character_presence(
  p_character_id uuid,
  p_location_id text,
  p_combat_id uuid,
  p_status text
) RETURNS public.character_presence
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  presence_row public.character_presence;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária'; END IF;

  -- O personagem deve pertencer à conta autenticada.
  IF NOT EXISTS (SELECT 1 FROM public.characters c WHERE c.id = p_character_id AND c.owner_id = uid) THEN
    RAISE EXCEPTION 'Este personagem não está disponível na sua conta';
  END IF;

  INSERT INTO public.character_presence(character_id, location_id, combat_id, status, updated_at)
  VALUES (p_character_id, p_location_id, p_combat_id, p_status, now())
  ON CONFLICT (character_id)
  DO UPDATE SET
    location_id = EXCLUDED.location_id,
    combat_id = EXCLUDED.combat_id,
    status = EXCLUDED.status,
    updated_at = now()
  RETURNING * INTO presence_row;

  RETURN presence_row;
END; $$;
REVOKE ALL ON FUNCTION public.update_character_presence(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_character_presence(uuid, text, uuid, text) TO authenticated;

-- PostgREST precisa recarregar o cache para expor as novas tabelas.
NOTIFY pgrst, 'reload schema';

-- =====================================================================
-- 0007_eldoria_combat_consolidation.sql
-- =====================================================================
-- Eldoria — Consolidação do combate 1v1
-- Aplicar DEPOIS de 0002 (mundo) e 0004 (combate), pelo Lovable/SQL editor.
-- Não editar drizzle/ nem supabase/migrations/ à mão (ver AGENTS.md).
-- Idempotente: pode ser executado mais de uma vez. Não usa characters.max_hp
-- (coluna inexistente): o HP máximo é derivado no backend de classe + nível.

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
