# Consolidação de chat local e presença

## Estado honesto

Implementado localmente na branch `ceifador/eldoria-consolidacao-chat`.
**Ainda não verificado em produção**: é preciso aplicar
`docs/sql/0008_eldoria_chat_presence_consolidation.sql` pelo Lovable/SQL
editor (depois do bootstrap 0002–0007 já aplicado) e testar com duas contas.
Sem o 0008, a rota `/chat` mostra erro pedindo a aplicação do SQL; ela não
finge canal, mensagens, local ou status.

## O que mudou

- Canal local real e único por localização (`chat_channels.location_id`,
  índice único parcial, tipo `location`). Nada de `char-<uuid>`.
- `join_local_chat(personagem, limite)` — RPC `SECURITY DEFINER` idempotente:
  valida dono, lê a posição real em `character_locations`, descobre/cria o
  canal sob advisory lock, entra nele, sai dos canais locais anteriores,
  registra heartbeat e devolve personagem, local, canal, últimas mensagens
  (com nome do autor) e presentes no local.
- `send_chat_message` — valida dono, membresia, permanência na localização
  do canal, conteúdo com trim de 1–500 caracteres e anti-spam de
  20 mensagens/minuto por personagem. Retorna a mensagem com
  `character_name`. Escrita direta do cliente continua revogada.
- `get_chat_messages(canal, personagem, limite)` — histórico validado por
  dono + membresia + local atual, em ordem cronológica.
- Presença com `last_seen_at`: a UI faz polling de 5s em `join_local_chat`
  (heartbeat) e chama `leave_local_chat` ao trocar de personagem/sair.
  Online/idle/em combate só valem com heartbeat de até 45s; depois disso o
  status derivado é offline. Em combate é derivado de combate ativo, não do
  cliente. `update_character_presence` ignora local/combate informados.
- Presentes: apenas personagens no mesmo local real com presença recente
  (mais o próprio personagem), com nome, classe, nível e status derivado.
- RLS: canais/membros/mensagens só para quem participa (helper
  `chat_channel_member_for_current_user`, que também exige permanência no
  local para canais locais); presença só própria ou recente no mesmo local
  (não é mais legível por qualquer autenticado); escrita direta revogada.
- Realtime: o 0008 adiciona `chat_messages` e `character_presence` à
  publicação `supabase_realtime` se ela existir, e a UI assina
  `postgres_changes` filtrado por canal/local apenas para invalidar a query.
  Se a assinatura não conectar, a UI diz "Atualização automática a cada
  poucos segundos" e o polling de 5s continua sendo o mecanismo real.

## Aplicação

1. Fazer backup/export do banco de produção.
2. Rodar `docs/sql/0008_eldoria_chat_presence_consolidation.sql` inteiro no
   SQL editor do Lovable/Supabase. Ele é transacional e idempotente.
3. Publicar esta branch pelo fluxo normal (GitHub → Lovable) somente com
   aprovação do João. Este trabalho não fez push nem aplicou SQL.

## Roteiro de teste com duas contas

Pré-condição: contas A e B, cada uma com um personagem no mesmo local
(ex.: Praça do Juramento).

1. A abre `/chat`: vê o local real, o canal `Local: <local>`, a si mesmo em
   "Presentes neste local" e histórico real (vazio se nunca houve mensagens).
2. B abre `/chat` no mesmo local: em até ~5s (ou via Realtime) A e B se veem
   na lista de presentes, com nome/classe/nível/status corretos.
3. A envia mensagem: aparece para A e B com o nome do personagem de A;
   recarregar a página mantém o histórico.
4. B responde: idem, com o nome de B. Mensagem só de espaços é recusada;
   acima de 500 caracteres é recusada.
5. B viaja para outro local pelo mapa e abre `/chat`: entra no canal do novo
   local, some dos presentes do local antigo e não lê/escreve no canal antigo.
6. B fecha a aba do chat: A vê B sair dos presentes (offline imediato pelo
   leave, ou em até ~45s se a aba for morta sem cleanup).
7. Com A em combate ativo, o status de A aparece "Em combate" para quem está
   no local.
8. Tentativa de ler mensagens de canal do qual não participa (ex.: via API
   com o token da conta) retorna vazio/erro de RLS, nunca o histórico.

## Limitações conhecidas

- Só canal local nesta entrega: canais privados/grupo/combate continuam no
  schema, mas sem UI de descoberta/convite.
- Histórico limitado às últimas 50 mensagens na UI (RPC aceita até 100);
  sem paginação para mensagens antigas.
- Presença de quem está no local mas nunca abriu o chat não aparece como
  online (heartbeat nasce no `/chat`); a posição física continua visível no
  lobby de combate.
- Fechar uma aba marca offline mesmo com outra aba aberta; o heartbeat da
  aba restante corrige em até 5s.
- Sem moderação, bloqueio, denúncia ou retenção/expiração de mensagens.
- Tipos gerados do Supabase ainda não regenerados; cast isolado em
  `src/features/presence/database.ts`.
