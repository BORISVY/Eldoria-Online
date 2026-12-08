# Campanhas independentes com mestre humano

Contrato implementado localmente com `docs/sql/0011_eldoria_campaigns_human_master.sql`.
A aplicação do SQL e a verificação com duas contas ainda são necessárias antes
de tratar a etapa como concluída em produção.

## Escopo

- Somente campanhas `independent`, conduzidas por um personagem mestre humano.
- Campanhas privadas entram por convite; públicas podem exigir aprovação do
  mestre ou entrada aberta.
- Membros têm papel `master`/`player` e status
  `invited`/`pending`/`active`/`left`/`declined`/`removed`.
- `campaign_events` registra sistema, narração do mestre e ações dos jogadores
  em ordem de sequência. Eventos são append-only: correção é um novo evento.
- Regras versionadas v1 em JSON validado: `allow_player_actions` e `tone`
  opcional. O limite de participantes é coluna validada de 2 a 12.
- Somente membros ativos leem membros/eventos pela UI/RPC. Campanhas privadas
  não aparecem para não membros; escrita direta nas tabelas é revogada.

## Isolamento e contrato futuro

Eventos desta etapa são apenas narrativos e auditáveis, com metadados forçados
pelo backend:

```json
{ "scope": "campaign_only", "integration_status": "not_applied" }
```

Nenhum evento altera personagens, atributos, XP, mundo, economia, inventário ou
combate oficial. Uma futura campanha integrada não poderá aplicar efeitos
globais diretamente: precisará propor um evento de integração, passar por
permissões do mestre/administração, validação determinística do backend e
auditoria do resultado. IA e mestre híbrido não fazem parte desta etapa; quando
existirem, também não poderão alterar mecânicas diretamente.

## Fluxo

1. Um personagem cria a campanha e se torna mestre ativo.
2. O mestre convida por busca de nome, ou jogadores pedem entrada em campanha
   pública com aprovação; campanha pública aberta aceita direto até o limite.
3. O mestre aprova/recusa pedidos, remove participantes e muda o status:
   `open -> active/paused/completed`, `active -> paused/completed`,
   `paused -> active/completed`. `completed` é terminal.
4. Em `open`, o mestre pode publicar narração de abertura. Em `active`, mestre
   narra e jogadores publicam ações se as regras permitirem. `paused` e
   `completed` não aceitam publicações.
5. Jogador pode sair; mestre conclui a campanha em vez de sair. Quem foi
   removido só volta por novo convite do mestre.

## Roteiro com duas contas

1. Aplicar o SQL 0011 e publicar o código; sincronizar no Lovable.
2. Conta A cria campanha privada e convida o personagem da conta B pelo nome.
3. B vê o convite, aceita e passa a ver membros/linha do tempo; uma terceira
   conta sem convite não vê a campanha privada.
4. A ativa a campanha e publica uma narração; B publica uma ação. Recarregar e
   confirmar ordem, autores e persistência.
5. B tenta publicar narração: deve ser recusado. A pausa a campanha: novas
   publicações devem ser recusadas.
6. A cria campanha pública com aprovação; B pede entrada com outro personagem,
   A aprova. Repetir com entrada aberta e confirmar limite de participantes.
7. A remove B; B não lê mais eventos e não consegue reentrar sem novo convite.
8. Confirmar que XP, moedas, inventário, posição e combate oficial não mudaram
   por causa dos eventos da campanha.
