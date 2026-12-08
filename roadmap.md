# Eldoria — tarefas

- [x] Analisar a especificação mestre e confirmar a necessidade de perfis.
- [x] Incorporar o adendo oficial de IA à proposta de arquitetura e preparar o plano revisado.
- [x] Iniciar somente a Fase 01 — aguardando aprovação do plano.
- [ ] Implementar e testar provedores externos — aguardando autorização da fase de IA e credenciais/conectividade; nenhuma chamada de IA na Fase 01.

## Fase 01 — Fundação

- [x] Acesso por e-mail/senha, recuperação de senha, Google e Lovable.
- [x] Perfil automático, personagens com cinco classes e limite transacional de 3.
- [x] RLS por proprietário e criação de personagem via função no banco.
- [x] Identidade visual medieval escura e páginas de acesso, personagens e perfil.

## Fase 02 — Mundo

- [x] Modelo de mundo: continentes, regiões, localizações, caminhos e posição do personagem (`docs/sql/0002_eldoria_world.sql`).
- [x] Movimento validado no banco (propriedade, adjacência, nível mínimo) com histórico transacional.
- [x] Presença agregada por local, sem expor identidades de outras contas.
- [x] Mapa visual acessível, painel de exploração e rota `/world`.
- [x] Testes unitários das regras de rota e da escolha do personagem em foco.
- [x] Aplicar `docs/sql/0002_eldoria_world.sql` no banco (SQL editor, enquanto o Lovable não gera a migração).
- [x] Verificar no navegador: viajar, recarregar a página e confirmar a posição persistida.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/world/database.ts`.
- [ ] Rodar o `REVOKE` final de `INSERT/UPDATE/DELETE` em `character_locations` e `character_travel_log`.

## Fase 03 — Comandos

- [x] Parser puro de comandos de texto em pt-BR (`viajar`, `olhar`, `examinar`, `status`, `ajuda`).
- [x] Regras de autorização (mesmo local, adjacência, nível, existência do alvo).
- [x] Server function `executeCommand` autenticada; executa apenas se tudo válido.
- [x] Reuso de `move_character` (validação bancária + histórico transacional).
- [x] Rota `/commands`, painel de entrada e link na navegação.
- [x] Testes unitários do parser e das regras de autorização.
- [ ] Verificar no navegador: comandos válidos executam e inválidos não alteram estado.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/world/database.ts`.
- [ ] Rodar o `REVOKE` final de `INSERT/UPDATE/DELETE` em `character_locations` e `character_travel_log`.

## Fase 04 — Interface de texto

- [x] Painel dedicado de comandos (`src/components/game/command-panel.tsx`).
- [x] Histórico de comandos no `localStorage` (`src/features/commands/history.ts`).
- [x] Sugestões de autocompletar (verbos e locais adjacentes) (`src/features/commands/suggestions.ts`).
- [x] Rota `/commands` com seletor de personagem e dados do mundo.
- [x] Integração visual com o mapa (local atual, rotas disponíveis).
- [x] Testes unitários do histórico e das sugestões.
- [ ] Verificar no navegador: autocomplete, histórico e execução de comandos.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/world/database.ts`.
- [ ] Rodar o `REVOKE` final de `INSERT/UPDATE/DELETE` em `character_locations` e `character_travel_log`.

## Fase 05 — Economia e recursos

- [x] Schema de economia: `character_wallets`, `items`, `character_inventory`, `character_transactions` (`docs/sql/0003_eldoria_economy.sql`).
- [x] Trigger `assign_starting_wallet` (50 moedas iniciais por personagem).
- [x] Função transacional `transfer_coins` (propriedade, saldo suficiente, débito/crédito + histórico).
- [x] Função `add_coins` (adicionar moeda, para admin/recompensas).
- [x] Server functions `getWallet`, `getInventory`, `getTransactions`, `transferCoins`, `addCoins`.
- [x] Regras de autorização (mesmo personagem, destinatário, saldo, quantia válida).
- [x] Rota `/economy` com seletor de personagem, carteira, inventário, transferência e transações.
- [x] Link "Economia" na navegação.
- [x] Testes unitários das regras de autorização.
- [ ] Verificar no navegador: transferência persiste e saldo é atualizado.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/economy/database.ts`.

## Fase 06 — Combate

- [x] Schema de combate: `combats`, `combat_participants`, `combat_actions`, `combat_log` (`docs/sql/0004_eldoria_combat.sql`).
- [x] Função transacional `start_combat` (iniciativa aleatória, participantes, log de início).
- [x] Função transacional `execute_combat_action` (ataque, cura, fuga; valida turno, dano, fim de combate).
- [x] Server functions `startCombat`, `executeCombatAction`, `getCombatState`.
- [x] Regras puras: dano, cura, iniciativa, turno, vencedor, mensagens (sem banco).
- [x] Rota `/combat` com seletor de personagem e painel de combate.
- [x] Link "Combate" na navegação.
- [x] Testes unitários das regras de combate (15 casos).
- [ ] Verificar no navegador: iniciar combate, executar ações, finalizar com vencedor.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/combat/database.ts`.

## Fase 07 — Economia expandida

- [x] Schema: `combat_rewards`, `combat_loot`, `npc_vendors`, `vendor_items` (`docs/sql/0005_eldoria_economy_expanded.sql`).
- [x] Função transacional `claim_combat_reward` (propriedade, moeda e item na carteira/inventário).
- [x] Função transacional `purchase_from_vendor` (saldo, estoque, débito + item ao comprador).
- [x] Server functions `claimCombatReward`, `purchaseFromVendor`, `getCombatRewards`, `getNpcVendors`.
- [x] Regras de autorização (recompensa própria, saldo, estoque, quantidade válida).
- [x] Testes unitários das regras de autorização (10 casos).
- [ ] Verificar no navegador: reclamar recompensa, comprar item de vendedor.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/economy_expanded/database.ts`.

## Fase 08 — Presença em tempo real

- [x] Schema: `chat_channels`, `chat_channel_members`, `chat_messages`, `character_presence`, `combat_notifications` (`docs/sql/0006_eldoria_presence.sql`).
- [x] Função transacional `send_chat_message` (valida membresia e propriedade).
- [x] Função transacional `update_character_presence` (upsert de status/local/combate).
- [x] Server functions `sendChatMessage`, `updateCharacterPresence`, `getChatMessages`, `getCharacterPresence`.
- [x] Regras de autorização (membro do canal, propriedade do personagem).
- [x] Rota `/chat` com seletor de personagem, painel de chat e status de presença.
- [x] Link "Chat" na navegação.
- [x] Testes unitários das regras de autorização (8 casos).
- [ ] Verificar no navegador: enviar mensagem, atualizar presença.
- [ ] Regenerar `src/integrations/supabase/types.ts` e remover o cast de `src/features/presence/database.ts`.

## Próxima fase

- [ ] Fase 09 — IA e comandos avançados: integração com a Eldoria AI Engine (NVIDIA NIM/Ollama) para comandos de texto avançados e NPCs inteligentes.
