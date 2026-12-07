# Fase 02 — Mundo

## Objetivo

O **World Engine** dá ao jogador um mundo real onde estar. A entrega da Fase 02 é o mapa de
Valtherion: continentes, regiões, localizações, caminhos e a posição persistida de cada personagem.
O critério de saída do roadmap — *movimento válido persiste e é refletido no mapa* — é atendido
pelo fluxo: escolher a saída → viajar → recarregar a página → o personagem continua no destino.

O que **não** entra nesta fase: combate, comandos de texto, presença em tempo real, chat e IA.
Cada um pertence às fases 03, 04, 07 e 08.

## Modelo de dados

Aplicado por `docs/sql/0002_eldoria_world.sql`, pelo Lovable (o `AGENTS.md` do projeto proíbe criar
ou editar `drizzle/` e `supabase/migrations/` à mão).

| Tabela | Papel |
|---|---|
| `continents` | Agrupamento de nível superior da geografia. |
| `regions` | Áreas de um continente, com `danger_level` de 1 a 5. |
| `locations` | Locais visitáveis, com tipo, coordenadas `map_x`/`map_y` (0–100), indicador de segurança e dica. |
| `location_connections` | Caminhos bidirecionais entre locais, com `travel_minutes` e `requires_level`. Um registro por par, garantido por índice único sobre `least()/greatest()`. |
| `character_locations` | Posição atual de cada personagem (uma linha por personagem). |
| `character_travel_log` | Histórico de deslocamentos, usado na crônica da página. |

### Operações no banco

- `assign_starting_location()` — trigger `AFTER INSERT` em `characters` que coloca o personagem novo
  na Praça do Juramento. O mesmo script preenche os personagens já existentes.
- `move_character(p_character_id uuid, p_location_id text)` — `SECURITY DEFINER`. Valida sessão,
  propriedade do personagem, existência do destino, adjacência, nível mínimo e grava posição +
  histórico na mesma transação, com `FOR UPDATE` no personagem e na posição.
- `world_population()` — `SECURITY DEFINER` que devolve **apenas contagens** por local. Identidades de
  outras contas nunca são expostas; presença nominal e tempo real ficam para a Fase 08.

## Segurança

- RLS habilitada em todas as tabelas novas.
- Geografia (`continents`, `regions`, `locations`, `location_connections`): `SELECT` para
  `authenticated`, escrita só com `service_role`.
- `character_locations` e `character_travel_log`: `SELECT` apenas para o dono do personagem.
  Nenhum `INSERT`/`UPDATE`/`DELETE` direto — só a função transacional altera posição.
- `move_character` e `world_population`: `REVOKE ALL ... FROM PUBLIC, anon` e `GRANT EXECUTE` para
  `authenticated`.
- Entrada validada no servidor por `movementSchema` (UUID do personagem e identificador de local)
  antes de chamar a função do banco.
- Nenhum valor de progressão vem do cliente: nível é lido do banco.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `docs/sql/0002_eldoria_world.sql` | Migração a aplicar pelo Lovable. |
| `src/features/world/database.ts` | Tipos do schema de mundo + cast isolado do cliente. |
| `src/features/world/schema.ts` | Validação Zod, tipos de local e rótulos de perigo. |
| `src/features/world/rules.ts` | Regras puras: adjacência, rota, nível, distância, tempo, foco. |
| `src/features/world/world.functions.ts` | `getWorldMap` e `moveCharacter` (server functions autenticadas). |
| `src/features/world/queries.ts` | `worldQuery` compartilhada pelo loader e pelos componentes. |
| `src/components/game/world-map.tsx` | Mapa visual (SVG + nós acessíveis por teclado). |
| `src/components/game/exploration-panel.tsx` | Painel de exploração: descrição, saídas, viagem. |
| `src/routes/_authenticated/world.tsx` | Rota `/world`, seletor de personagem e crônica. |
| `src/test/world-rules.test.ts` | Testes unitários das regras de rota. |
| `src/styles.css` | Estilos do mapa e do painel, responsivos. |

## Fluxo do jogador

1. O loader carrega `worldQuery` (mesma Query Key usada pela mutação, conforme a convenção do projeto).
2. O mapa mostra o local atual (`current`), o local em foco (`selected`), as saídas diretas
   (`reachable`) e o resto (`distant`).
3. Ao focar um local vizinho, o painel oferece **Viajar daqui** com o tempo da rota; se o nível não
   bastar, o botão fica desabilitado e informa o nível exigido. Locais sem rota direta explicam que é
   preciso partir de um vizinho.
4. O painel do local atual lista todas as saídas com tempo de viagem, nível exigido e **Viajar**.
5. `moveCharacter` chama `move_character`; a Query é invalidada e o mapa reflete a nova posição.
6. Os **últimos deslocamentos** registram origem, destino e horário.

## Verificação de ponta a ponta

Executada no app local com uma conta de teste confirmada:

- criar personagem → nasce na Praça do Juramento pelo trigger;
- Praça → Fortaleza → Portão Leste → Acampamento Cinza → Lago Vitrificado, cada viagem persistida;
- recarregar a página mantém a posição e o histórico;
- rota bloqueada (Lago → Caverna dos Ecos, nível 2) aparece desabilitada no painel;
- chamadas diretas à API: destino inexistente, local não adjacente e personagem de outra conta são
  recusados; `PATCH` em `character_locations` afeta zero linhas (RLS);
- `world_population()` devolve apenas `location_id` + contagem.

## Testes

`src/test/world-rules.test.ts` cobre, com casos concretos:

- adjacência simétrica e ordenada por tempo;
- `connects` nas duas direções e ausência de rota indireta;
- `findRoute` e `directExit` (formato consumido pelo painel);
- bloqueio por nível via `canTravel`;
- distância mínima com e sem rotas liberadas (Dijkstra por minutos);
- formatação de tempo (minutos, horas e dias);
- escolha do personagem em foco, inclusive pedido inválido e conta sem personagens.

## Limitações conhecidas

- `travel_minutes` é informativo: ainda não há espera real de viagem (chegada agendada entra quando
  houver tempo de jogo e eventos).
- A presença é agregada; não há atualização em tempo real nem nomes de outras contas.
- O SQL foi aplicado manualmente pelo SQL editor; enquanto o Lovable não gerar a migração oficial,
  o schema não está no versionamento dele. O `REVOKE` final (DML direto nas duas tabelas de posição)
  também precisa ser executado uma vez.
- Os tipos gerados em `src/integrations/supabase/types.ts` ainda não incluem as tabelas de mundo.
  Após o Lovable aplicar a migração, regenerar os tipos permite remover o cast de
  `src/features/world/database.ts`.
- Nenhum conteúdo de mundo é editável pelo jogador; a escrita é do `service_role` e entrará na
  Fase 10 (Administração).

## Próxima fase

Fase 03 — **Comandos**: parser, alvos e ações autorizadas, com entradas inválidas incapazes de
alterar estado.
