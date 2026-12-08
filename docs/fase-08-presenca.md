# Fase 08 — Presença em tempo real

> **Atualização (consolidação):** a entrega original desta fase tinha rota
> `/chat` com canal artificial e presença fixa. A consolidação real (canal
> local por localização, heartbeat, presentes, RLS restrita e Realtime com
> fallback para polling) está documentada em
> `docs/consolidacao-chat-presenca.md` e depende de aplicar
> `docs/sql/0008_eldoria_chat_presence_consolidation.sql` em produção, com
> verificação posterior em duas contas. O texto abaixo descreve a fase
> original (SQL 0006).

## Objetivo

A Fase 08 entrega **presença em tempo real** para personagens: canais privados de chat, status online/idle/offline/em combate e notificações de combate.

Critério de saída do roadmap: **canais privados, atualização de posição ao vivo e notificações de combate funcionando**.

O que **não** entra nesta fase: chat global, mensagens de voz, histórico persistente de chat além do banco, notificações push para dispositivo móvel.

## Modelo de dados

Aplicado por `docs/sql/0006_eldoria_presence.sql`, pelo Lovable (o `AGENTS.md` proíbe criar ou editar `drizzle/` e `supabase/migrations/` à mão).

| Tabela | Papel |
|---|---|
| `chat_channels` | Canais de chat (privado, grupo, combate). |
| `chat_channel_members` | Membros de cada canal (personagem → canal). |
| `chat_messages` | Mensagens enviadas nos canais (conteúdo de até 500 caracteres). |
| `character_presence` | Status ao vivo de cada personagem (online, idle, offline, in_combat) e local/combate atual. |
| `combat_notifications` | Notificações de eventos de combate (início, turno, fim, dano, cura, fuga). |

### Operações no banco

- `send_chat_message(p_channel_id, p_character_id, p_content)` — `SECURITY DEFINER`. Valida que o remetente é membro do canal e pertence à conta autenticada, então insere a mensagem.
- `update_character_presence(p_character_id, p_location_id, p_combat_id, p_status)` — `SECURITY DEFINER`. Atualiza ou cria a presença do personagem (upsert), validando propriedade.

## Segurança

- RLS habilitada em todas as tabelas novas.
- Canais, membros e mensagens: `SELECT` apenas para membros do canal (via personagem dono).
- Presença: `SELECT` público para autenticados (qualquer um pode ver se alguém está online); `INSERT`/`UPDATE` apenas para o dono do personagem.
- Notificações de combate: `SELECT` apenas para participantes do combate.
- `INSERT`/`UPDATE`/`DELETE` direto revogado para `authenticated` e `anon`; só funções transacionais alteram estado.
- `send_chat_message` e `update_character_presence`: `REVOKE ALL ... FROM PUBLIC, anon` e `GRANT EXECUTE` para `authenticated`.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `docs/sql/0006_eldoria_presence.sql` | Migração a aplicar pelo Lovable. |
| `src/features/presence/database.ts` | Tipos do schema + cast isolado do cliente. |
| `src/features/presence/schema.ts` | Validação Zod (enviar mensagem, atualizar presença). |
| `src/features/presence/rules.ts` | Regras puras de autorização (membro do canal, propriedade). |
| `src/features/presence/presence.functions.ts` | `sendChatMessage`, `updateCharacterPresence`, `getChatMessages`, `getCharacterPresence` (server functions autenticadas). |
| `src/features/presence/queries.ts` | `chatMessagesQuery`, `characterPresenceQuery`. |
| `src/components/game/chat-panel.tsx` | Painel de chat: envio de mensagens e lista de mensagens. |
| `src/components/game/presence-status.tsx` | Painel de presença: status, local, combate. |
| `src/routes/_authenticated/chat.tsx` | Rota `/chat`, seletor de personagem, painel de chat. |
| `src/components/game/shell.tsx` | Link "Chat" na navegação. |
| `src/test/presence-rules.test.ts` | Testes unitários das regras de autorização (8 casos). |
| `docs/fase-08-presenca.md` | Este documento. |

## Fluxo do jogador

1. O jogador acessa `/chat` e seleciona um personagem.
2. O painel de presença mostra o status (online), local e se está em combate.
3. O jogador digita e envia mensagens no canal do personagem — `send_chat_message` valida membresia e propriedade antes de gravar.
4. Outras funcionalidades (atualização de presença ao vivo, notificações de combate em tempo real) são implementadas via server functions e podem ser consumidas pelo frontend quando o Supabase Realtime estiver configurado.

## Testes

`src/test/presence-rules.test.ts` cobre:

- envio de mensagem válido, não-membro, personagem errado, mensagem vazia, mensagem muito longa;
- atualização de presença válida, personagem errado, status inválido.

## Limitações conhecidas

- O Supabase Realtime (WebSockets) ainda não está configurado no frontend; as server functions existem mas a atualização ao vivo requer integração com o cliente Realtime.
- Não há chat global nem salas públicas além de canais privados por personagem.
- Não há histórico de chat além do que está no banco (pode ser paginado).

## Próxima fase

Fase 09 — **IA e comandos avançados**: integração com a Eldoria AI Engine (NVIDIA NIM/Ollama) para comandos de texto avançados e NPCs inteligentes.
