# Redesign épico — mesa de jogo (2026-12-09)

Pedido do João: o jogo ficou muito completo e difícil de acessar as
informações; atualizar todo o design verificando como os RPGs de mesa
funcionam hoje, épico, sem remover sistemas.

## Padrões pesquisados e traduzidos

- **D&D Beyond (ficha digital):** identidade/vitais no topo, atributos com
  modificador sempre visíveis, XP/progressão evidentes, seções por tarefa.
  → Ficha do Eldoria virou o centro: retrato + nível/classe/raça, barra de XP,
  6 atributos grandes com modificador real (`attributeModifier`) e ações
  rápidas para cada sistema.
- **Foundry VTT / Roll20 (mesa virtual):** cena central, navegação fixa e
  previsível (chat, combat tracker, journal, fichas sempre no mesmo lugar).
  → Barra superior fixa com navegação agrupada (Mesa / Personagem / Histórias)
  e estado ativo evidente; chat, combate e campanhas mantêm lugar fixo.
- **Owlbear Rodeo (leveza):** o mínimo na tela; o resto a um toque.
  → Hero interno virou faixa curta de título (conteúdo sobe para a primeira
  dobra), textos miúdos foram ampliados e a barra inferior mobile traz só as
  5 ações mais usadas (Mundo, Ficha, Combate, Missões, Chat).

## O que mudou

- `src/components/game/shell.tsx`: navegação agrupada com ativo por rota,
  barra mobile fixa, header sticky com blur.
- `src/styles.css`: camada visual carvão/bronze/dourado mais legível
  (muted mais claro, painéis com profundidade), cena compacta, ficha,
  ações rápidas, XP, atributos, combate com turno/HP em destaque,
  seletor de personagem sticky, foco visível.
- Ficha (`character.$id`): vitais, XP com barra, atributos com modificador,
  história e 7 ações rápidas que abrem cada tela já neste personagem.
- Lista de personagens: **Jogar** (mundo já no personagem) e **Abrir ficha**.
- Deep-link `?character=<uuid>` em Mundo (já existia), Comandos, Chat,
  Combate, Missões, Economia e Campanhas
  (`src/features/characters/search.ts`): elimina re-selecionar o personagem
  em cada tela. Valor inválido ou de outra conta cai para o primeiro
  personagem; o backend segue validando posse em cada RPC.
- Rótulos de desenvolvimento ("World Engine · Fase 04") viraram linguagem de
  jogador ("A mesa por palavras", "Quem está aqui", etc.).

Nenhuma rota, RPC, regra ou dado foi removido ou alterado. Sem SQL, sem
mudança de backend, sem Lovable AI.

## Pendências honestas (exigiriam backend/dados novos)

- HP atual fora do combate não existe como dado persistido consultável na
  ficha; por isso a ficha mostra nível/classe/raça/XP/atributos, e HP segue
  no painel de combate, onde é real.
- Uma "mesa" única em uma só rota (cena + chat + ficha lado a lado estilo
  Foundry) exigiria recompor queries/presença das telas atuais; o redesign
  unifica shell, navegação e deep-links sem arriscar os fluxos reais.
- Party/grupo persistente e mestre de IA/híbrido continuam não implementados
  (não foram fingidos na interface).
