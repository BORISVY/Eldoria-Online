# Fase 04 — Interface de texto

## Objetivo

A Fase 04 entrega uma **interface dedicada para comandos de texto**, com painel de entrada, histórico de comandos
executados e sugestões de autocompletar. A interação continua sendo por texto em português, executada no backend.

Critério de saída do roadmap: **painel dedicado, histórico de comandos e sugestão de comandos funcionando**.

O que **não** entra nesta fase: combate, chat, IA, presença em tempo real, mundo editável pelo jogador.

## Modelo de interação

Não há novas tabelas. A Fase 04 reusa o schema da Fase 02 e a execução da Fase 03. O histórico de comandos é mantido
apenas no `localStorage` do navegador (não há tabela para isso e o schema não pode ser editado à mão).

| Camada | Responsabilidade |
|---|---|
| `parser.ts` | Converte texto livre em intenção estruturada (`travel`, `look`, `examine`, `status`, `help`, `unknown`). |
| `rules.ts` | Regras de autorização (mesmo local, adjacência, nível, existência do alvo). |
| `functions.ts` | Server function `executeCommand` autenticada; escreve apenas via `move_character`. |
| `suggestions.ts` | Sugere verbos e locais adjacentes ao personagem durante a digitação. |
| `history.ts` | Salva/recupera/limpa o histórico de comandos no `localStorage`. |
| `command-panel.tsx` | Painel dedicado: entrada, autocomplete, resultado e histórico. |
| `commands.tsx` | Rota `/commands` com seletor de personagem e dados do mundo. |

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/features/commands/history.ts` | Histórico de comandos no `localStorage` (salvar, listar, limpar). |
| `src/features/commands/suggestions.ts` | Sugestões de verbos e locais adjacentes para autocompletar. |
| `src/components/game/command-panel.tsx` | Painel dedicado de comandos com histórico e sugestões. |
| `src/routes/_authenticated/commands.tsx` | Rota `/commands`, seletor de personagem, dados do mundo. |
| `src/styles.css` | Estilos do painel de comandos, sugestões e histórico. |
| `src/test/commands-history.test.ts` | Testes do histórico (salvar, ordenar, filtrar, limpar, limite). |
| `src/test/commands-suggestions.test.ts` | Testes das sugestões de verbos e locais. |
| `src/test/setup.ts` | Mock de `localStorage` para os testes. |
| `docs/fase-04-interface-texto.md` | Este documento. |

## Fluxo do jogador

1. O jogador acessa `/commands` e seleciona um personagem.
2. Digita um comando no campo de entrada (ex.: `viajar Portão Leste`, `olhar`, `examinar Caverna dos Ecos`,
   `status`, `ajuda`).
3. Enquanto digita, sugestões aparecem abaixo do campo (verbos ou locais adjacentes ao personagem).
4. Seleciona uma sugestão com clique, setas do teclado ou Enter.
5. `executeCommand` valida propriedade, autorização e executa apenas se tudo estiver correto.
6. O resultado é exibido no painel e o comando é salvo no histórico.
7. O histórico mostra comando, tipo, resumo e horário; permite reusar um comando clicando no ícopiar e limpar tudo.

## Segurança

- Todas as server functions usam `requireSupabaseAuth` (sessão real).
- Propriedade do personagem verificada no banco (`owner_id = auth.uid()`).
- Nível lido do banco, nunca aceito do cliente.
- `move_character` roda com `SECURITY DEFINER` e valida adjacência, nível mínimo e gravação transacional.
- Entrada validada por Zod (`commandSchema`: UUID do personagem, texto de 1 a 200 caracteres).
- RLS já bloqueia escrita direta em `character_locations` e `character_travel_log` por contas não-donas.
- O histórico é apenas local (`localStorage`) e não é enviado ao banco.

## Limitações conhecidas

- O parser é por palavra-chave (verbos em pt-BR sem acento para detecção); não é processamento de linguagem natural.
- `viajar` resolve o destino por nome exato (case-insensitive, sem acento).
- O histórico fica apenas no navegador (`localStorage`); não persiste entre dispositivos nem contas.
- Não há fila de comandos nem histórico de comandos por sessão no banco.

## Próxima fase

Fase 05 — **Economia e recursos**: moeda, itens, inventário e transações entre personagens.
