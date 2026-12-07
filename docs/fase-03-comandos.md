# Fase 03 — Comandos

## Objetivo

A Fase 03 permite interagir com o mundo por **texto**, digitando comandos em português. A entrega é o parser de
comandos, as regras de autorização, a execução validada no backend e uma rota `/commands` com um painel de entrada e
resultado.

Critério de saída do roadmap: **entradas inválidas são incapazes de alterar estado** — cada comando passa por validação
no servidor antes de qualquer escrita.

O que **não** entra nesta fase: combate, chat, IA, presença em tempo real, mundo editável pelo jogador.

## Modelo de interação

Não há novas tabelas. A Fase 03 reusa o schema da Fase 02:

| Tabela | Uso nos comandos |
|---|---|
| `characters` | Propriedade do personagem e nível (lido do banco, nunca confiado no cliente). |
| `locations` | Catálogo de locais para resolver alvos (`viajar`, `examinar`). |
| `location_connections` | Adjacência e nível exigido para `viajar`. |
| `character_locations` | Posição atual do personagem (somente leitura direta; muda só via `move_character`). |
| `character_travel_log` | Histórico, gravado por `move_character` ao viajar. |

## Operações

- `parseCommand(texto)` — parser puro (sem banco). Converte texto livre em intenção estruturada: `travel`, `look`,
  `examine`, `status`, `help` ou `unknown` com motivo. Entradas inválidas viram `unknown` e **nunca** alteram estado.
- `authorizeTravel` / `authorizeExamine` — regras puras de autorização (mesmo local, adjacência, nível, existência do
  alvo).
- `executeCommand` — server function autenticada. Valida propriedade do personagem, carrega posição/local/caminhos do
  banco, aplica as regras de autorização e, apenas para `travel`, chama `move_character` (que já valida propriedade,
  adjacência e nível mínimo no banco, com histórico transacional).
- `move_character` (Fase 02) — função `SECURITY DEFINER` que grava posição + histórico na mesma transação.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/features/commands/parser.ts` | `parseCommand`, `commandSchema`, tipos de `Command`. |
| `src/features/commands/rules.ts` | `authorizeTravel`, `authorizeExamine`. |
| `src/features/commands/functions.ts` | `executeCommand` (server function autenticada). |
| `src/components/game/command-panel.tsx` | Painel de entrada e exibição de resultado. |
| `src/routes/_authenticated/commands.tsx` | Rota `/commands`, seletor de personagem. |
| `src/components/game/shell.tsx` | Link "Comandos" na navegação. |
| `src/test/commands-parser.test.ts` | Testes do parser (10 casos). |
| `src/test/commands-rules.test.ts` | Testes das regras de autorização (6 casos). |
| `docs/fase-03-comandos.md` | Este documento. |

## Fluxo do jogador

1. O jogador seleciona um personagem na rota `/commands`.
2. Digita um comando (ex.: `viajar Portão Leste`, `olhar`, `examinar Caverna dos Ecos`, `status`, `ajuda`).
3. `executeCommand` parseia, valida propriedade e autorização, e executa apenas se tudo estiver válido.
4. O resultado é exibido no painel (mensagem de viagem, descrição do local, saídas, nível, ou motivo do erro).
5. Comandos inválidos retornam um motivo legível e **não alteram nada no banco**.

## Segurança

- Todas as server functions usam `requireSupabaseAuth` (sessão real).
- Propriedade do personagem é verificada no banco (`owner_id = auth.uid()`).
- Nível é lido do banco, nunca aceito do cliente.
- `move_character` roda com `SECURITY DEFINER` e valida adjacência, nível mínimo e gravação transacional.
- Entrada validada por Zod (`commandSchema`: UUID do personagem, texto de 1 a 200 caracteres).
- RLS já bloqueia escrita direta em `character_locations` e `character_travel_log` por contas não-donas.

## Limitações conhecidas

- O parser é por palavra-chave (verbos em pt-BR sem acento para detecção); não é um processador de linguagem natural.
- `viajar` resolve o destino por nome exato (case-insensitive, sem acento).
- Não há fila de comandos, histórico de comandos por sessão, nem aliases além dos listados.

## Próxima fase

Fase 04 — **Interface de texto**: painel dedicado, histórico de comandos, sugestão/autocomplete e integração visual
mais rica com o mapa.
