# Consolidação da economia jogável

Estado: implementado localmente; aguardando aplicação do SQL 0009 e verificação
com contas reais. Nada aqui afirma que a loja/recompensa já foi testada em
produção.

## O que muda

- Seed idempotente de 8 itens medievais básicos e da vendedora
  **Mira, a fornecedora**, na Praça do Juramento (local inicial real).
- IDs determinísticos para vendedora e itens da loja. Reaplicar o SQL atualiza
  descrições/preços, mas não duplica registros nem repõe estoque já gasto.
- `/economy` mostra saldo, local atual, somente vendedores desse local, itens
  com descrição/preço/estoque, quantidade, total e recompensas pendentes.
- `get_local_economy(personagem)` valida o dono e devolve loja local +
  recompensas pendentes.
- `purchase_from_vendor` valida atomicamente dono, localização real do
  personagem igual à do vendedor, quantidade 1–100, estoque e saldo; debita a
  carteira, reduz estoque finito, soma o inventário e registra a transação.
- Vitória por morte gera exatamente uma recompensa pendente por combate e
  vencedor, por trigger na transição `active -> completed`, com índice único
  `(combat_id, character_id)`. Reload/retry não duplica.
- **Fuga não gera recompensa** (`status = fled`), para evitar farm por
  desistência combinada.
- Moedas determinísticas: `min(250, 10 + nível_do_perdedor × 5 +
max(0, nível_do_perdedor − nível_do_vencedor) × 2)`.
  Exemplos: nível 1 contra 1 = 15; nível 1 contra 5 = 43.
- Loot simples: perdedor nível 5+ também deixa 1 poção de cura menor,
  registrada em `combat_loot` e entregue no resgate da recompensa.
- Resgate é único e atômico: marca `claimed`, credita carteira/inventário e
  registra transação. Segundo clique/retry recebe erro de já reclamada.
- Escrita direta do cliente nas tabelas econômicas é revogada; RLS de leitura
  é recriada sem policies permissivas antigas. `add_coins` fica restrita a
  `service_role`.

## Aplicação

Depois de backup/export, rodar inteiro no SQL editor do Lovable/Supabase:

`docs/sql/0009_eldoria_economy_playable.sql`

Pré-requisito: SQL 0002–0008 já aplicados. Sem o 0009, a seção de loja em
`/economy` mostra erro pedindo a aplicação, em vez de fingir uma loja vazia.

Combates concluídos antes do 0009 não recebem recompensa retroativa.

## Roteiro de teste

1. Personagem na Praça do Juramento abre `/economy`: vê Mira, saldo, 8 itens,
   preços e estoques.
2. Comprar 2 poções: total 24, saldo cai 24, inventário soma 2 e a transação
   de compra aparece. Reload mantém saldo/inventário.
3. Tentar comprar sem saldo ou acima do estoque finito: erro, sem débito nem
   item.
4. Viajar para outro local e abrir `/economy`: Mira não aparece; compra remota
   via API/RPC é recusada por local diferente.
5. Duas contas no mesmo local lutam até a morte: vencedor vê uma recompensa
   pendente em `/economy`; perdedor não vê essa recompensa.
6. Resgatar: moedas entram uma vez; segundo resgate/reload não duplica saldo
   nem item. Contra oponente nível 5+, a poção entra no inventário.
7. Repetir com fuga: vencedor é gravado, mas nenhuma recompensa é gerada.
8. Reaplicar o SQL 0009: continua uma Mira, 8 itens de loja e o estoque gasto
   não é reposto.

## Limitações

- Só há vendedora seed na Praça do Juramento; outros locais mostram ausência
  de vendedor até novos seeds/NPCs serem criados.
- Sem venda de itens ao NPC, mercado entre jogadores, crafting, leilão,
  reposição automática de estoque ou uso/equipamento dos itens comprados.
- Recompensa só em moedas e, para oponente nível 5+, uma poção menor.
- SQL não executado em banco local nesta entrega; revisão estática + testes de
  regras puras, TypeScript e build.
