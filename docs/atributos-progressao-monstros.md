# Atributos, progressão e monstros PvE

SQL: `docs/sql/0010_eldoria_attributes_progression_monsters.sql`
(aplicar depois de 0002–0009; idempotente e transacional).

## Atributos

Seis atributos persistidos em `character_attributes`: força, destreza,
constituição, inteligência, sabedoria e carisma. Personagens existentes são
inicializados por classe+nível sem sobrescrever progressão; novos personagens
recebem os atributos por trigger. O cliente só lê os próprios atributos.

Crescimento por nível: atributo primário +2 e um secundário +1
(guerreiro FOR/CON, paladino FOR/CON/SAB distribuídos +1/+1/+1,
arqueiro DES/SAB, ladino DES/INT, mago INT/SAB), teto 40.

## XP e nível

- XP acumulado para o nível `n`: `100 × (n − 1)²` (nível 2 = 100, nível 3 = 400).
- PvP por morte: `min(500, 25 + nível do perdedor × 10 + bônus por oponente mais forte)`.
- PvE por morte: `xp_reward` do monstro.
- Fuga não concede XP nem recompensa.
- `combat_xp_awards` tem PK por combate: retry/reload não duplica XP.
- Level up é determinístico no backend e aumenta atributos; o HP máximo dos
  próximos combates usa classe+nível+constituição acima de 10.

## Dano e cura

- Jogador: rolagem 6–11 + modificador do atributo primário da classe
  (FOR guerreiro/paladino, DES arqueiro/ladino, INT mago), menos metade do
  modificador positivo de constituição do defensor; mínimo 1.
- Monstro: rolagem 5–10 + modificador de força, mesma defesa; mínimo 1.
- Cura: rolagem 9–14 + modificador de sabedoria.
- Modificador: `floor((atributo − 10) / 2)`, limitado a −2..+6.
- O cliente nunca informa dano, cura, XP ou recompensa.

## Monstros

Catálogo seed em locais reais: Lobo Sussurrante (Floresta), Esqueleto de
Aether (Ruínas), Caranguejo de Ferro (Praia), Serpente Vitrificada (Lago),
Espectro do Farol (Farol) e Guardião dos Ecos (Caverna).

O PvE reutiliza `combats`/`combat_participants` com
`participant_kind='monster'`, `character_id=NULL` e `monster_id` real — sem
personagem falso. O jogador age primeiro; se o monstro sobreviver a
ataque/cura, ele revida uma vez na mesma RPC. Fuga encerra sem XP/recompensa.
Morte do monstro gera XP e recompensa pendente uma única vez; morte do
jogador encerra sem vencedor-personagem.

## Roteiro de teste

1. Aplicar o SQL 0010 e abrir a ficha: ver seis atributos e XP/próximo nível.
2. Criar personagem novo: atributos da classe aparecem sem ação manual.
3. Na Praça do Juramento, abrir Combate: ver XP/atributos e nenhum monstro local.
4. Viajar à Floresta Sussurrante e caçar o Lobo: atacar, receber retaliação,
   curar e conferir logs/ações dos dois participantes.
5. Matar o monstro: ver XP/recompensa no resultado; recarregar e confirmar que
   XP não duplica; resgatar moedas em Economia.
6. Fugir de outro monstro: sem XP/recompensa.
7. PvP até a morte: vencedor ganha XP uma vez; fuga não concede XP.
8. Tentar caçar monstro de outro local via RPC: recusado.
9. Reaplicar o SQL 0010: sem duplicar monstros/atributos nem resetar XP.

## Limitações

- Um monstro por encontro; sem respawn/cooldown, grupos, habilidades ou IA.
- Jogador sempre age primeiro no PvE.
- Sem distribuição manual de pontos, equipamentos afetando atributos ou
  penalidade de morte.
- SQL não executado em banco local nesta entrega; verificação em produção
  depende de aplicar o 0010 e rodar o roteiro acima.
