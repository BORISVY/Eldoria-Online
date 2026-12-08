# Missões determinísticas mínimas

Aplicar `docs/sql/0012_eldoria_quests.sql` depois dos SQL 0002–0011, pelo
Lovable/SQL editor, após backup/export. Sem ele, `/quests` mostra erro pedindo
o SQL 0012.

## Catálogo inicial (seed idempotente)

| Missão              | Oferecida em       | Nível | Objetivo                        | Recompensa                           |
| ------------------- | ------------------ | ----: | ------------------------------- | ------------------------------------ |
| A Primeira Caçada   | Praça do Juramento |     1 | Derrotar 1 Lobo Sussurrante     | 30 moedas, 40 XP, 1 poção menor      |
| Sussurros na Mata   | Praça do Juramento |     1 | Derrotar 3 Lobos Sussurrantes   | 60 moedas, 80 XP                     |
| Estrada ao Porto    | Praça do Juramento |     1 | Visitar o Porto de Brumavale    | 25 moedas, 30 XP                     |
| Suprimentos da Mira | Praça do Juramento |     1 | Entregar 2 Pães de viagem       | 20 moedas, 25 XP, 1 tocha            |
| Ossos de Aether     | Praça do Juramento |     2 | Derrotar 2 Esqueletos de Aether | 80 moedas, 100 XP, 1 antídoto        |
| Eco na Caverna      | Acampamento Cinza  |     2 | Visitar a Caverna dos Ecos      | 100 moedas, 120 XP, 2 poções menores |
| O Guardião dos Ecos | Acampamento Cinza  |     4 | Derrotar o Guardião dos Ecos    | 200 moedas, 250 XP, 1 gibão de couro |

Reaplicar o SQL atualiza o catálogo sem duplicar missões nem resetar o estado
dos personagens.

## Regras

- Estados por personagem: disponível (sem registro), ativa, concluída,
  resgatada e abandonada. Abandonada pode ser aceita de novo, com progresso
  zerado; resgatada é terminal.
- Aceitar exige personagem próprio, nível mínimo e estar no local onde a
  missão é oferecida.
- O cliente nunca informa progresso:
  - vitória PvE por morte (nunca fuga) avança missões daquele monstro, com
    recibo por combate em `quest_progress_events` para não contar duas vezes;
  - chegada a um local conclui missões de visita ativas daquele destino;
  - inventário real sincroniza missões de entrega (gastar o item antes do
    resgate reabre o objetivo).
- Resgate é transacional e único: marca `claimed`, consome o item de entrega
  quando houver, credita moedas/item, concede XP com level up determinístico
  e registra transação `recompensa`. Retry não duplica.
- Escrita direta do cliente é revogada em `quests`, `character_quests` e
  `quest_progress_events`; RPCs são `SECURITY DEFINER` com validação de dono.

## Roteiro de verificação

1. Na Praça do Juramento, abrir `/quests`: ver missões disponíveis com
   objetivo, progresso e recompensa; missões de nível maior/local distante
   mostram o motivo do bloqueio.
2. Aceitar **A Primeira Caçada**, viajar à Floresta Sussurrante, caçar o Lobo
   Sussurrante até a morte: missão vira concluída 1/1. Fugir de outro combate
   não avança progresso.
3. Resgatar: moedas/XP/poção entram uma vez; segundo resgate é recusado.
4. Aceitar **Suprimentos da Mira** sem pães, comprar 2 na loja da Mira:
   missão conclui; resgatar consome os pães e entrega a tocha.
5. Aceitar **Estrada ao Porto** e viajar Praça → Portão Leste → Porto:
   missão conclui na chegada.
6. Abandonar uma missão ativa e aceitá-la de novo: progresso recomeça do zero.
7. Reaplicar o SQL 0012: catálogo não duplica e estados/resgates persistem.

## Limitações

- Missões são únicas por personagem (sem repetíveis/diárias, cadeias ou
  pré-requisito de outra missão).
- Sem prazo, falha por morte, grupos compartilhando progresso ou recompensa
  dividida.
- Catálogo fixo por seed; sem editor de missões para mestres/administradores.
