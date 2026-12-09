# Sala unificada de Eldoria

A sala (`/room`) é a experiência principal do jogo: mapa estilizado ao
centro com tokens dos personagens presentes, chat global e local, lista de
presentes/online e painéis integrados (ficha, equipamentos, missões,
economia, combate, campanhas, social e IA) sem sair da sala. As rotas
antigas continuam existindo para gestão completa de cada sistema.

## O que funciona sem SQL novo

Com o banco até o SQL 0012, a sala já abre em **modo local degradado e
honesto**:

- mapa determinístico do local real (SVG gerado por código a partir de
  nome/tipo do local), tokens dos presentes em posições iniciais estáveis;
- chat local e presença reais (SQL 0008), lista de presentes/online do
  local;
- painéis de ficha, missões, economia (loja da Mira), combate (resumo do
  lobby) e campanhas (resumo) com dados reais e links para gestão completa;
- HUD paper-doll de equipamentos mostrando inventário, moedas e
  peso/capacidade reais (prévia visual; equipar aguarda o SQL 0014);
- trilha sonora procedural por tela, inclusive login (WebAudio, sem
  arquivos nem música de terceiros; só começa após interação);
- geração de mapa/história/inimigo com fallback determinístico rotulado
  quando nenhum provedor de IA está configurado no servidor;
- tela de IA (`/ai-settings`) com status dos provedores e tutorial da
  chave NVIDIA (ver `docs/AI_PLAYER_KEYS.md`).

Nesse modo **não** há chat global, posição de token persistida, equipar
persistido, amizades/guildas/trocas — a interface diz isso em vez de
fingir.

## SQLs novos (rodar nesta ordem, depois do 0012)

Todos em `docs/sql/`, transacionais e idempotentes, para aplicar pelo
Lovable/SQL editor com aprovação do João. Não editar `drizzle/` nem
`supabase/migrations/` à mão.

1. **`0013_eldoria_sala_unificada.sql`** — tabela
   `character_room_positions` (x/y por personagem e local, RLS de leitura
   só para quem está no mesmo local, escrita só por RPC), canal de chat
   **global** único, RPCs `get_room_state` (estado completo da sala:
   local, token, chats global/local, presentes com posição, online global)
   e `move_room_token` (valida dono/local/limites e persiste). Adiciona a
   tabela à publication `supabase_realtime` quando ela existe.
2. **`0014_eldoria_equipamentos_visuais.sql`** — `items.equipment_slot` e
   `character_inventory.equipped_slot` (head, chest, legs, feet,
   main_hand, off_hand, cape, ring, mount, bag), um item por slot,
   backfill do modelo antigo, 6 itens equipáveis novos no catálogo e na
   Mira (elmo, calças, botas, escudo, capa, anel), RPCs `get_equipment`
   (moedas, capacidade derivada da força real, peso total real),
   `equip_item` e `unequip_item` validadas no backend. Equipamento é
   visual/organizacional nesta fase: nenhum stat de combate é inventado.
3. **`0015_eldoria_social_guildas_trocas.sql`** — amizades
   (pedido/aceite/recusa/remover), guildas (criar com nome/tag únicos,
   convidar, aceitar/recusar, papéis líder/oficial/membro, promover,
   rebaixar, remover, transferir liderança, sair), trocas entre jogadores
   (proposta de itens+moedas, mesmo local na proposta e no aceite,
   revalidação de saldo/quantidades, execução atômica com locks e
   anti-duplicação; item equipado não entra), busca de personagens de
   outras contas e `get_social_state`. RLS de leitura só para envolvidos/
   membros; escrita direta revogada. Realtime opcional para amizades,
   convites e trocas.

## Tempo real

- **Broadcast efêmero** (`room:<locationId>`, evento `token-move`) mostra o
  arraste dos outros tokens antes da persistência. É só visual: a posição
  oficial é a gravada por `move_room_token`.
- **Postgres Changes** em `chat_messages`, `character_presence` e
  `character_room_positions` invalida o estado da sala.
- **Polling de 4s** de `get_room_state` é o fallback e também o heartbeat
  de presença (janela online de 45s, como no chat local).

Referência: documentação oficial do Supabase Realtime (Broadcast para
estado efêmero de baixa latência; Postgres Changes exige publication e
respeita RLS) — <https://supabase.com/docs/guides/realtime/broadcast> e
<https://supabase.com/docs/guides/realtime/subscribing-to-database-changes>.

## Trilha sonora

`src/features/music/` gera temas procedurais com WebAudio (melodia, pad,
baixo e percussão sintetizada, padrões determinísticos), um por contexto:
login, sala/mundo, combate, campanhas, economia, ficha, missões e padrão.
Controle de ligar/desligar e volume fica visível em todas as telas,
inclusive login; a preferência (só ligado/volume) persiste no navegador e
o áudio só começa após interação do jogador, respeitando autoplay.

## IA na sala

Contratos server-only em `src/features/ai_engine/generation.functions.ts`:
`getAiSettingsStatus` (só booleanos, sem chave/endpoint),
`generateMapArt`, `generateStoryHook` e `generateEnemyConcept`. Com
NVIDIA NIM de imagem configurado nos Secrets do host
(`NVIDIA_NIM_IMAGE_MODEL` em formato `publisher/model`), o fundo do mapa
pode ser imagem gerada; sem provedor, o botão funciona com o mapa
determinístico e rotula a origem. IA nunca altera mecânicas/estado
oficial. Sem Lovable AI e sem fallback pago automático.

Chave pessoal de jogador **não** é coletada nesta etapa: não há vault
criptografado por jogador na infraestrutura atual, então o vínculo fica
desativado com explicação honesta e tutorial em `docs/AI_PLAYER_KEYS.md`.
Nunca cole chave no chat nem em campo do jogo.

Fontes oficiais NVIDIA consultadas para o tutorial e o contrato de
imagem: <https://docs.api.nvidia.com/nim/docs/authentication>,
<https://docs.api.nvidia.com/nim/reference/black-forest-labs-flux_1-schnell-infer>
e <https://docs.nvidia.com/nim/visual-genai/latest/api/openai-image-generation.html>.

## Limitações e fases seguintes

- Troca pela interface oferece suas moedas/itens e pede moedas; pedir
  itens específicos do outro lado já é suportado pelo backend
  (`trade_offer_items.side = 'to'`) e entra numa próxima iteração da UI.
- Uma guilda por personagem; sem banco/cofre de guilda, chat de guilda ou
  guerras nesta fase.
- Equipamento não altera dano/defesa ainda (decisão honesta: sem stats
  inventados). Montaria e bolsa existem como slots, sem itens seed.
- Mapa de IA gerado é fundo visual da sessão; não é persistido nem vira
  geografia oficial. Tokens e regras continuam do servidor.
- Vínculo de chave NVIDIA por jogador aguarda vault criptografado com
  rotação/revogação por usuário.
- Combate, missões e campanhas na sala são resumos com ações/links reais;
  a gestão completa continua nas rotas próprias.

## Roteiro de verificação (após rodar 0013 → 0014 → 0015)

Com duas contas/personagens:

1. Entrar: login leva para `/room`. Ligar a trilha sonora e navegar
   (login, sala, combate, campanhas) conferindo a troca de tema.
2. Sala: os dois no mesmo local se veem no mapa; arrastar/clicar/setas
   move o token; o outro vê em tempo real; recarregar mantém a posição.
3. Chat: mensagem no **Local** só aparece para quem está no local;
   mensagem no **Global** aparece para a outra conta em outro local.
4. Equipamentos: comprar elmo/escudo/capa na Mira (aba Economia),
   equipar no paper-doll, trocar item do mesmo slot, desequipar;
   recarregar e conferir persistência, peso e moedas.
5. Social: buscar o outro personagem, pedir amizade, aceitar na outra
   conta; criar guilda, convidar, aceitar, promover a oficial.
6. Troca: propor moedas+item para quem está no mesmo local, aceitar na
   outra conta e conferir saldos/inventários dos dois lados uma única vez;
   tentar aceitar de novo deve falhar. Propor com saldos insuficientes ou
   em locais diferentes deve ser recusado pelo servidor.
7. IA: abrir aba IA/`/ai-settings`, conferir status honesto dos
   provedores, gerar mapa (fallback rotulado sem provedor; imagem NVIDIA
   se configurado), história e inimigo como sugestões.
8. Degradação: antes de rodar cada SQL, a sala/painéis avisam a
   dependência em vez de fingir o recurso.
