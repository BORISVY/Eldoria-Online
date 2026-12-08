# Fase 05 — Economia e recursos

## Objetivo

A Fase 05 entrega **moeda, itens, inventário e transações entre personagens**. Os jogadores podem ganhar,
transferir e gastar moedas, e carregar itens no inventário.

Critério de saída do roadmap: **transferência de moeda entre personagens persiste e é refletida no saldo**.

O que **não** entra nesta fase: compras de NPCs, crafting, loot de combate, mercado entre contas diferentes,
economia gerida por IA.

## Modelo de dados

Aplicado por `docs/sql/0003_eldoria_economy.sql`, pelo Lovable (o `AGENTS.md` do projeto proíbe criar ou editar
`drizzle/` e `supabase/migrations/` à mão).

| Tabela | Papel |
|---|---|
| `character_wallets` | Saldo de moeda de cada personagem (inicial: 50 moedas via trigger). |
| `items` | Catálogo de itens (arma, armadura, poção, comida, material, joia, chave, livro, outro). |
| `character_inventory` | Itens que cada personagem possui, com quantidade e status de equipado. |
| `character_transactions` | Histórico de transferências de moeda entre personagens. |

### Operações no banco

- `assign_starting_wallet()` — trigger `AFTER INSERT` em `characters` que cria a carteira com 50 moedas.
  O mesmo script preenche os personagens já existentes.
- `transfer_coins(p_from_character_id, p_to_character_id, p_amount)` — `SECURITY DEFINER`. Valida sessão,
  propriedade do remetente, existência do destinatário, saldo suficiente e grava débito/crédito + transação
  na mesma transação.
- `add_coins(p_character_id, p_amount)` — `SECURITY DEFINER`. Adiciona moeda à carteira (para uso de
  administrador/recompensas).

## Segurança

- RLS habilitada em todas as tabelas novas.
- Carteira, inventário e transações: `SELECT` apenas para o dono do personagem (ou remetente/destinatário
  nas transações).
- `INSERT`/`UPDATE`/`DELETE` direto revogado para `authenticated` e `anon`; só funções transacionais
  alteram saldos e inventário.
- `transfer_coins` e `add_coins`: `REVOKE ALL ... FROM PUBLIC, anon` e `GRANT EXECUTE` para `authenticated`.
- Entrada validada no servidor por Zod (`transferSchema`, `addCoinsSchema`) antes de chamar a função do banco.
- Nenhum valor vem do cliente: saldo e propriedade são lidos do banco.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `docs/sql/0003_eldoria_economy.sql` | Migração a aplicar pelo Lovable. |
| `src/features/economy/database.ts` | Tipos do schema de economia + cast isolado do cliente. |
| `src/features/economy/schema.ts` | Validação Zod (transferir, adicionar moeda). |
| `src/features/economy/rules.ts` | Regras puras de autorização (saldo, destinatário, mesmo personagem). |
| `src/features/economy/economy.functions.ts` | `getWallet`, `getInventory`, `getTransactions`, `transferCoins`, `addCoins` (server functions autenticadas). |
| `src/features/economy/queries.ts` | `walletQuery`, `inventoryQuery`, `transactionsQuery`. |
| `src/features/economy/history.ts` | Histórico de comandos no `localStorage` (Fase 04, mantido). |
| `src/features/economy/suggestions.ts` | Sugestões de autocompletar (Fase 04, mantido). |
| `src/components/game/wallet-panel.tsx` | Painel da carteira (saldo). |
| `src/components/game/inventory-panel.tsx` | Painel do inventário (itens, quantidade, equipado). |
| `src/components/game/transfer-panel.tsx` | Formulário de transferência de moeda entre personagens. |
| `src/components/game/transactions-panel.tsx` | Histórico de transações recentes. |
| `src/routes/_authenticated/economy.tsx` | Rota `/economy`, seletor de personagem e painéis. |
| `src/components/game/shell.tsx` | Link "Economia" na navegação. |
| `src/styles.css` | Estilos da economia, responsivos. |
| `src/test/economy-rules.test.ts` | Testes unitários das regras de autorização. |
| `docs/fase-05-economia.md` | Este documento. |

## Fluxo do jogador

1. O jogador acessa `/economy` e seleciona um personagem.
2. A carteira mostra o saldo atual (50 moedas iniciais por trigger).
3. O inventário lista os itens possuídos, com quantidade e status de equipado.
4. As transações recentes mostram o histórico de transferências.
5. Se houver outro personagem na conta, o jogador pode transferir moeda entre eles.
6. A transferência é validada no servidor (propriedade, saldo suficiente, destinatário existe) e
   gravada de forma transacional (débito + crédito + registro da transação).

## Testes

`src/test/economy-rules.test.ts` cobre:

- transferência válida;
- bloqueio para o mesmo personagem;
- bloqueio para destinatário inexistente;
- bloqueio para quantia não positiva;
- bloqueio por saldo insuficiente;
- adição de moeda válida;
- bloqueio para personagem inexistente na adição;
- bloqueio para quantia não positiva na adição.

## Limitações conhecidas

- Nenhuma nova tabela é criada pelo código; o schema só existe no banco após aplicar o SQL pelo Lovable.
- Enquanto o Lovable não regenerar `src/integrations/supabase/types.ts`, os tipos de economia usam
  um cast isolado em `src/features/economy/database.ts`.
- Compras de NPCs, crafting, loot e mercado entre contas ficam para fases posteriores.

## Próxima fase

Fase 06 — **Combate**: sistema de turnos, ações de combate e integração com o mapa de mundo.
