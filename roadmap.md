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
- [x] Sincronizar `src/integrations/supabase/types.ts` até o SQL 0008 e remover o cast de `src/features/economy/database.ts`.

## Fase 06 — Combate

- [x] Schema inicial de combate (`docs/sql/0004_eldoria_combat.sql`), mas ele não era jogável:
      `start_combat` lia `characters.max_hp` inexistente e faltavam validações de dono/local/turno.
- [x] Consolidação local do combate 1v1 (`docs/sql/0007_eldoria_combat_consolidation.sql` +
      `docs/consolidacao-combate-1v1.md`): HP por classe+nível no backend, snapshots de nome/classe,
      turno/rodada/versão explícitos, RLS dos dois participantes, lobby seguro de oponentes,
      estado completo, rota `/combat` funcional com retomada e polling.
- [x] Testes unitários das regras puras de combate (HP, alvo, turno/rodada, vencedor por morte/fuga).
- [ ] Aplicar `docs/sql/0007_eldoria_combat_consolidation.sql` pelo Lovable/SQL editor.
- [ ] Verificar com duas contas no mesmo local: desafiar, alternar turnos, curar, fugir/matar,
      vencedor gravado, reload retomando combate ativo e rejeição fora de turno/local.
- [x] Sincronizar `src/integrations/supabase/types.ts` até o SQL 0008 e remover o cast de `src/features/combat/database.ts`.
- [x] Recompensa transacional/idempotente ao vencedor por morte preparada no SQL 0009
      (fuga não gera recompensa); aplicação e verificação pendentes.
- [ ] Bloquear movimento durante combate ativo.

## Fase 07 — Economia expandida

- [x] Schema: `combat_rewards`, `combat_loot`, `npc_vendors`, `vendor_items` (`docs/sql/0005_eldoria_economy_expanded.sql`).
- [x] Função transacional `claim_combat_reward` (propriedade, moeda e item na carteira/inventário).
- [x] Função transacional `purchase_from_vendor` (saldo, estoque, débito + item ao comprador).
- [x] Server functions `claimCombatReward`, `purchaseFromVendor`, `getCombatRewards`, `getNpcVendors`.
- [x] Regras de autorização (recompensa própria, saldo, estoque, quantidade válida).
- [x] Testes unitários das regras de autorização (10 casos).
- [x] Consolidação local da economia jogável: seed idempotente de itens e vendedora na
      Praça do Juramento, loja do local atual e recompensas pendentes em `/economy`,
      compra/resgate atômicos e trigger de recompensa só por morte
      (`docs/sql/0009_eldoria_economy_playable.sql`,
      `docs/consolidacao-economia-jogavel.md`).
- [ ] Aplicar o SQL 0009 e verificar no navegador com contas reais: comprar na loja
      local, recusar compra remota/sem saldo/sem estoque, resgatar recompensa uma vez
      e confirmar que fuga não gera recompensa.
- [x] Sincronizar `src/integrations/supabase/types.ts` até o SQL 0008 e remover o cast de `src/features/economy_expanded/database.ts`.
- [x] Atualizar `src/integrations/supabase/types.ts` com as RPCs do SQL 0009.

## Fase 08 — Presença em tempo real

- [x] Schema: `chat_channels`, `chat_channel_members`, `chat_messages`, `character_presence`, `combat_notifications` (`docs/sql/0006_eldoria_presence.sql`).
- [x] Função transacional `send_chat_message` (valida membresia e propriedade).
- [x] Função transacional `update_character_presence` (upsert de status/local/combate).
- [x] Server functions `sendChatMessage`, `updateCharacterPresence`, `getChatMessages`, `getCharacterPresence`.
- [x] Regras de autorização (membro do canal, propriedade do personagem).
- [x] Rota `/chat` com seletor de personagem, painel de chat e status de presença.
- [x] Link "Chat" na navegação.
- [x] Testes unitários das regras de autorização (8 casos).
- [x] Consolidação local de chat/presença: canal local real por localização, RPCs validadas
      (`join_local_chat`, `leave_local_chat`, `get_chat_messages`, envio com local/membresia),
      heartbeat com `last_seen_at`, presentes no local, RLS restrita e Realtime com fallback
      para polling (`docs/sql/0008_eldoria_chat_presence_consolidation.sql`,
      `docs/consolidacao-chat-presenca.md`).
- [ ] Aplicar o SQL 0008 em produção e verificar de ponta a ponta com duas contas:
      enviar/receber mensagem, troca de local, presença online/offline e retomada.
      Até lá, chat/presença não devem ser tratados como concluídos em produção.
- [x] Sincronizar `src/integrations/supabase/types.ts` até o SQL 0008 e remover o cast de `src/features/presence/database.ts`.

## Fase 09 — Atributos, progressão e monstros PvE

- [x] Atributos persistidos por classe (FOR/DES/CON/INT/SAB/CAR), backfill
      idempotente e trigger para novos personagens.
- [x] XP acumulado, level up determinístico e concessão idempotente só por
      morte em PvP/PvE (fuga sem XP), com ficha e lobby exibindo progressão.
- [x] Catálogo seed de monstros em locais reais e PvE 1v1 no mesmo motor de
      combate, com participante monstro tipado e retaliação no backend.
- [x] Dano/cura/HP/iniciativa considerando atributos com limites documentados.
- [x] Testes de regras de atributos/XP/dano e `types.ts` atualizado até o 0010.
- [ ] Aplicar `docs/sql/0010_eldoria_attributes_progression_monsters.sql` e
      verificar PvE/PvP, XP único, fuga sem XP e level up em produção.

## Fase 10 — Campanhas independentes com mestre humano

- [x] Modelo `campaigns`/`campaign_members`/`campaign_events`, regras v1
      validadas, convites, aprovação, entrada aberta, remoção/saída e status.
- [x] Eventos narrativos append-only isolados do mundo oficial; somente
      membros ativos leem a linha do tempo e escrita direta é revogada.
- [x] Rota `/campaigns` com criação, listas, detalhe, membros, timeline,
      narração do mestre, ações de jogadores e controles do mestre.
- [x] Testes de permissões/status e `types.ts` atualizado até o SQL 0011
      (`docs/campanhas-mestre-humano.md`).
- [ ] Aplicar `docs/sql/0011_eldoria_campaigns_human_master.sql` e verificar
      com duas contas: convite, aprovação, privacidade, narração/ação,
      pausa/conclusão, remoção e isolamento do mundo oficial.

## Fase 11 — Eldoria AI Engine (fundação)

- [x] Módulo server-only `src/features/ai_engine/`: configuração por env,
      provedores NVIDIA NIM (OpenAI-compatible) e Ollama com timeout/abort,
      seleção primário → secundário → fallback determinístico, sanitização,
      rate limit simples e erros sem vazar segredo/endpoint.
- [x] Caso de uso inicial: sugestão de narração para o mestre humano em
      campanha independente, revisável antes de publicar e sem alterar estado.
- [x] `.env.example` sem credenciais e docs `AI_ENGINE.md`, `AI_PROVIDERS.md`
      e `AI_SECURITY.md`; IA desativada por padrão.
- [ ] Configurar secrets/modelo no host e testar conexão real NVIDIA/Ollama.
- [ ] Painel futuro de gerenciamento de IA e campanhas integradas/IA somente
      via eventos propostos, permissão, validação do backend e auditoria.

## Fase 12 — Missões determinísticas

- [x] Catálogo seed idempotente ligado a locais/monstros/itens reais
      (caçada, visita e entrega), com nível/local exigidos para aceitar.
- [x] Estado por personagem (disponível/ativa/concluída/resgatada/abandonada)
      e progresso só por eventos reais: vitória PvE por morte com recibo
      anti-duplicação, chegada ao destino e inventário sincronizado.
- [x] Resgate transacional único (moedas/XP/item, consumo da entrega) e
      escrita direta revogada; rota `/quests` com link de navegação.
- [x] Testes de regras de progresso/recompensa e `types.ts` até o SQL 0012
      (`docs/missoes-deterministicas.md`).
- [ ] Aplicar `docs/sql/0012_eldoria_quests.sql` e verificar caçada, visita,
      entrega, abandono/reaceite e resgate único em produção.

## Próxima fase

- [ ] Concluir verificações em produção das consolidações anteriores.
