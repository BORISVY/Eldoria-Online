# Fase 06 — Combate

> Atualização: a implementação inicial não era jogável de ponta a ponta. A consolidação 1v1 está em `docs/consolidacao-combate-1v1.md` e `docs/sql/0007_eldoria_combat_consolidation.sql`, ainda pendente de aplicação/verificação em produção.

## Objetivo

A Fase 06 entrega **combates baseados em turnos** entre personagens. O jogador pode atacar, curar ou fugir, com
todas as ações validadas e gravadas no banco de forma transacional.

Critério de saída do roadmap: **combate com sistema de turnos, ações validadas e log de combate persistido**.

O que **não** entra nesta fase: combate contra monstros/NPCs gerados proceduralmente, recompensas automáticas,
efeitos de status, habilidades especiais.

## Modelo de dados

Aplicado por `docs/sql/0004_eldoria_combat.sql`, pelo Lovable (o `AGENTS.md` proíbe criar ou editar
`drizzle/` e `supabase/migrations/` à mão).

| Tabela | Papel |
|---|---|
| `combats` | Registro de cada combate, com status (ativo/finalizado/fugido) e vencedor. |
| `combat_participants` | Participantes de cada combate, com HP atual/máximo, iniciativa, vivo/fugido. |
| `combat_actions` | Cada ação executada no combate (ataque, cura, fuga, item), com dano/cura aplicados. |
| `combat_log` | Mensagens descritivas do combate, em ordem cronológica. |

### Operações no banco

- `start_combat(p_character_id, p_opponent_character_id, p_location_id)` — `SECURITY DEFINER`. Cria o combate,
  define iniciativa aleatória para ambos os lados, insere os dois participantes e grava a mensagem de início.
- `execute_combat_action(p_combat_id, p_character_id, p_action_type, p_target_character_id)` — `SECURITY DEFINER`.
  Valida que o combate está ativo, que o personagem é participante vivo, aplica dano/cura, verifica se alguém
  foi derrotado e finaliza o combate quando restar um ou nenhum participante ativo.

## Segurança

- RLS habilitada em todas as tabelas novas.
- Combates, participantes, ações e log: `SELECT` apenas para quem é participante do combate (via personagem dono).
- `INSERT`/`UPDATE`/`DELETE` direto revogado para `authenticated` e `anon`; só funções transacionais alteram
  estado de combate.
- `start_combat` e `execute_combat_action`: `REVOKE ALL ... FROM PUBLIC, anon` e `GRANT EXECUTE` para
  `authenticated`.
- Propriedade do personagem verificada no banco antes de qualquer ação.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `docs/sql/0004_eldoria_combat.sql` | Migração a aplicar pelo Lovable. |
| `src/features/combat/database.ts` | Tipos do schema de combate + cast isolado do cliente. |
| `src/features/combat/schema.ts` | Validação Zod (iniciar combate, executar ação). |
| `src/features/combat/rules.ts` | Regras puras: dano, cura, iniciativa, turno, vencedor, mensagens. |
| `src/features/combat/combat.functions.ts` | `startCombat`, `executeCombatAction`, `getCombatState` (server functions autenticadas). |
| `src/features/combat/queries.ts` | `combatStateQuery` e helpers de mutation. |
| `src/components/game/combatant-status.tsx` | Barra de PV e status de cada combatente. |
| `src/components/game/combat-log.tsx` | Log cronológico de mensagens do combate. |
| `src/components/game/combat-panel.tsx` | Painel de combate: combatentes, ações, histórico, log. |
| `src/routes/_authenticated/combat.tsx` | Rota `/combat`, seletor de personagem. |
| `src/components/game/shell.tsx` | Link "Combate" na navegação. |
| `src/styles.css` | Estilos de combate, responsivos. |
| `src/test/combat-rules.test.ts` | Testes unitários das regras de combate (15 casos). |
| `docs/fase-06-combate.md` | Este documento. |

## Fluxo do jogador

1. O jogador acessa `/combat` e seleciona seu personagem.
2. (Em uma versão futura) seleciona um oponente no mapa ou na lista.
3. O combate é iniciado via `start_combat`, que cria o registro e os dois participantes.
4. Cada turno: o jogador escolhe atacar, curar ou fugir; a ação é validada no servidor e executada de forma
   transacional.
5. O log de combate é atualizado com cada ação; quando resta um ou nenhum participante ativo, o combate é
   finalizado com vencedor.

## Testes

`src/test/combat-rules.test.ts` cobre:

- dano de ataque (6–11), cura (9–14), iniciativa (1–20);
- ordenação por iniciativa e desempate por ID;
- participantes ativos (vivos e não fugidos);
- fim de combate (0 ou 1 ativo) e vencedor;
- aplicação de dano e cura respeitando limites;
- avanço de turno e volta ao primeiro participante;
- mensagens de ação (ataque, cura, fuga, derrota);
- verificação de quem pode agir (vivo, não fugido, combate ativo).

## Limitações conhecidas

- O oponente é selecionado manualmente; não há seleção automática baseada na localização do mapa.
- Não há recompensas (moeda/itens) por vitória; isso entra na Fase 07 (economia expandida).
- Não há efeitos de status (veneno, atordoamento, buffs).
- O combate é síncrono por turno; não há tempo real entre jogadores diferentes.

## Próxima fase

Fase 07 — **Economia expandida**: recompensas de combate, loot, compras de NPCs e integração entre combate e
carteira/inventário.
