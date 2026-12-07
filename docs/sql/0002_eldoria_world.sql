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
