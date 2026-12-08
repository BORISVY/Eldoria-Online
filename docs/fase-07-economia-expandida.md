# Fase 07 — Economia expandida

## Objetivo

A Fase 07 entrega **recompensas de combate, loot, compras de NPCs e integração entre combate e carteira/inventário**. Os jogadores podem reivindicar recompensas após combates e comprar itens de vendedores NPCs.

Critério de saída do roadmap: **recompensas de combate são reclamadas e compras de NPCs descontam saldo e adicionam itens ao inventário**.

O que **não** entra nesta fase: mercado entre jogadores, crafting, casas de leilão, economia gerida por IA.

## Modelo de dados

Aplicado por `docs/sql/0005_eldoria_economy_expanded.sql`, pelo Lovable (o `AGENTS.md` proíbe criar ou editar `drizzle/` e `supabase/migrations/` à mão).

| Tabela | Papel |
|---|---|
| `combat_rewards` | Recompensas geradas por combate (moeda e/ou item), aguardando reivindicação. |
| `combat_loot` | Itens dropados por oponente durante o combate. |
| `npc_vendors` | Vendedores NPCs cadastrados em localidades do mundo. |
| `vendor_items` | Itens à venda por cada vendedor, com preço e estoque. |

### Operações no banco

- `claim_combat_reward(p_reward_id, p_character_id)` — `SECURITY DEFINER`. Valida propriedade da recompensa, credita moeda na carteira e adiciona item ao inventário, marcando a recompensa como reclamada.
- `purchase_from_vendor(p_character_id, p_vendor_item_id, p_quantity)` — `SECURITY DEFINER`. Valida saldo, estoque e propriedade do comprador; debita moeda, reduz estoque e adiciona item ao inventário.

## Segurança

- RLS habilitada em todas as tabelas novas.
- Recompensas: `SELECT` apenas para o dono do personagem.
- Loot: `SELECT` apenas para participantes do combate.
- Vendedores e itens à venda: `SELECT` público para autenticados.
- `INSERT`/`UPDATE`/`DELETE` direto revogado; só funções transacionais alteram estado.
- `claim_combat_reward` e `purchase_from_vendor`: `REVOKE ALL ... FROM PUBLIC, anon` e `GRANT EXECUTE` para `authenticated`.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `docs/sql/0005_eldoria_economy_expanded.sql` | Migração a aplicar pelo Lovable. |
| `src/features/economy_expanded/database.ts` | Tipos do schema + cast isolado do cliente. |
| `src/features/economy_expanded/schema.ts` | Validação Zod (reivindicar recompensa, comprar item). |
| `src/features/economy_expanded/rules.ts` | Regras puras de autorização. |
| `src/features/economy_expanded/economy_expanded.functions.ts` | `claimCombatReward`, `purchaseFromVendor`, `getCombatRewards`, `getNpcVendors`. |
| `src/features/economy_expanded/queries.ts` | `combatRewardsQuery`, `npcVendorsQuery`. |
| `src/test/economy-expanded-rules.test.ts` | Testes unitários das regras de autorização (10 casos). |
| `docs/fase-07-economia-expandida.md` | Este documento. |

## Fluxo do jogador

1. Após vencer um combate, uma recompensa é gerada em `combat_rewards`.
2. O jogador acessa a tela de recompensas e clica em "Reclamar" — `claim_combat_reward` credita moeda e/ou item.
3. O jogador acessa um vendedor NPC, escolhe um item e quantidade — `purchase_from_vendor` debita o saldo e adiciona o item ao inventário.
4. Todas as operações aparecem no histórico de transações (`character_transactions` da Fase 05).

## Testes

`src/test/economy-expanded-rules.test.ts` cobre:

- reivindicação válida, já reclamada, de outro personagem, personagem inexistente;
- compra válida, personagem/item inexistente, quantidade não positiva, estoque insuficiente, saldo insuficiente.

## Limitações conhecidas

- Não há tela de UI dedicada para recompensas e vendedores nesta fase (entregue como server functions prontas para uso).
- Loot dropado ainda não é automaticamente adicionado ao inventário; requer reivindicação manual futura.
- Não há mercado entre jogadores nem casas de leilão.

## Próxima fase

Fase 08 — **Presença em tempo real**: canais privados, atualização de posição ao vivo e notificações de combate.
