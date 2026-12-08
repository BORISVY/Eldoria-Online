# Consolidação do combate 1v1

## Objetivo

Tornar o combate entre dois personagens realmente jogável e seguro, sem
implementar IA, campanhas ou mestres nesta entrega. O banco é a autoridade
sobre dono, posição, turno, alvo, HP, vencedor e encerramento.

## O que foi corrigido

- `start_combat` não lê mais `characters.max_hp` (coluna inexistente).
  O HP máximo é derivado no backend por classe + nível
  (`public.eldoria_combat_max_hp`, espelhado em `maxHpFor` só para testes).
- Início valida: sessão, personagem do atacante pertencente à conta,
  oponente existente de outra conta, personagens distintos, posição real dos
  dois em `character_locations`, mesmo local, local informado conferindo com
  a posição real e ausência de combate ativo para qualquer participante.
- Participantes ganham snapshot de nome/classe/nível e `turn_order`
  determinístico (iniciativa desc, `character_id` asc no empate).
- `combats` ganha `current_turn_character_id`, `current_round`, `version` e
  `updated_at`.
- `execute_combat_action` só aceita `attack`/`heal`/`flee`, somente no turno
  do ator. Ataque mira só o oponente; cura mira só a si (aceita `target`
  nulo da UI antiga); fuga/desistência (inclusive fora do turno, para abandono não travar o duelo) encerra o 1v1 com o oponente como vencedor; ações carregam `expected_version` para retry/duas abas não virarem ação nova;
  morte encerra com o atacante como vencedor. O turno alterna pelo
  `turn_order` e a rodada avança ao voltar ao primeiro participante.
- Dano 6–11 e cura bruta 9–14, com cura efetiva limitada ao HP máximo.
  Logs usam nomes dos personagens, não UUIDs.
- RLS de participantes/ações/log/combate libera leitura para o dono de
  qualquer participante do combate (os dois lados veem o oponente), sem
  liberar escrita direta.
- Novas RPCs:
  - `get_combat_lobby(p_character_id)`: local do personagem, combate ativo
    para retomar após reload e oponentes elegíveis no mesmo local somente
    com `id`, `name`, `level`, `class_id` (sem `owner_id`).
  - `get_combat_state(p_combat_id)`: combate, participantes, ações e log
    completos, somente para participante autorizado.
- Rota `/combat` funcional: selecionar personagem, ver local/oponentes,
  desafiar, retomar combate ativo, ver nomes/HP/turno/rodada, atacar/curar/
  fugir, atualizar após ação e polling de 3s enquanto ativo (lobby a cada 5s).

## Arquivos principais

| Arquivo                                          | Responsabilidade                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| `docs/sql/0007_eldoria_combat_consolidation.sql` | Correção idempotente de schema, RLS e RPCs.                               |
| `src/features/combat/database.ts`                | Tipos temporários até regenerar os tipos gerados.                         |
| `src/features/combat/schema.ts`                  | Validação Zod de lobby/estado/início/ação.                                |
| `src/features/combat/rules.ts`                   | Regras puras: HP, alvo, turno, vencedor.                                  |
| `src/features/combat/combat.functions.ts`        | `getCombatLobby`, `startCombat`, `executeCombatAction`, `getCombatState`. |
| `src/features/combat/queries.ts`                 | Queries e polling do lobby/estado.                                        |
| `src/components/game/combat-panel.tsx`           | Painel com nomes, HP, turno e ações.                                      |
| `src/routes/_authenticated/combat.tsx`           | Arena, oponentes elegíveis e retomada.                                    |
| `src/test/combat-rules.test.ts`                  | Testes unitários das regras puras.                                        |

## Aplicação pendente (obrigatória para publicar)

Esta consolidação **não foi aplicada nem verificada em produção** neste
trabalho local. Para publicar:

1. Fazer push/merge desta branch pelo fluxo normal do Lovable/GitHub
   (este trabalho local não fez push).
2. Aplicar `docs/sql/0007_eldoria_combat_consolidation.sql` pelo
   Lovable/SQL editor, depois dos SQL anteriores (0002 e 0004 no mínimo).
   Não editar `drizzle/` nem `supabase/migrations/` à mão.
3. Regenerar `src/integrations/supabase/types.ts` no Lovable e, depois,
   remover o cast isolado de `src/features/combat/database.ts`.
4. Verificar com **duas contas** e personagens no mesmo local:
   - A desafia B; ambos veem nomes/HP/turno;
   - quem não está no turno não consegue agir;
   - ataque/cura/fuga respeitam alvo e encerram com vencedor quando aplicável;
   - reload durante combate ativo retoma o mesmo combate;
   - personagem em outro local ou já em combate não aparece como elegível
     e a RPC rejeita tentativa direta;
   - logs mostram nomes.

## Limitações conhecidas

- Sem recompensa automática ao vencer: `combat_rewards` continua sem geração
  transacional a partir do vencedor nesta entrega.
- Sem Realtime: a sincronização é por polling (3s no combate, 5s no lobby).
- Movimento durante combate ativo ainda não é bloqueado por `move_character`.
- Sem monstros/NPCs, habilidades, itens de combate, efeitos de status,
  grupos, campanhas, mestres ou IA.
- Chat/presença continuam pendentes de verificação de ponta a ponta; não
  devem ser tratados como concluídos só porque há schema/UI parcial.
