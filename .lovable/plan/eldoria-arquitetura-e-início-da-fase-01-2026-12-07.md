# Eldoria — arquitetura e início da Fase 01

## Objetivo e limite desta entrega

Construir uma plataforma duradoura de RPG medieval por etapas. A primeira implementação será **somente a Fase 01: Fundação**, com identidade visual, acesso real, perfis, criação e seleção de personagens, persistência e segurança.

Não implementar agora exploração, comandos, combate, chat, campanhas, economia ou IA. Não apresentar esses sistemas como funcionais nem criar jogadores, presença ou acontecimentos fictícios.

## 1. Arquitetura proposta

Um **monólito modular** inicialmente: uma aplicação com módulos independentes, contratos tipados e um banco relacional. Evita a complexidade operacional de microserviços antes de haver volume real e permite separar serviços futuramente.

- Interface: React, TypeScript, Tailwind e componentes reutilizáveis.
- Navegação e operações de servidor: TanStack Start, já presente no projeto.
- Lovable Cloud: autenticação, PostgreSQL, armazenamento e, nas fases posteriores, comunicação em tempo real.
- Operações críticas: funções transacionais no banco, chamadas por operações autenticadas do servidor.
- Estado persistente no banco; nunca usar memória do processo ou armazenamento do navegador como autoridade do jogo.
- Consultas privadas isoladas por usuário, sem cache compartilhado entre contas.

**Adaptação à plataforma:** as páginas ficam em `src/routes`, não em `src/pages`. A lógica interna utiliza funções de servidor do TanStack Start, em vez de novas Edge Functions. APIs externas e notificações futuras terão pontos de entrada separados e validarão seus chamadores. A organização mantém as responsabilidades propostas na especificação, sem duplicar a estrutura existente.

## 2. Estrutura e responsabilidades dos módulos

| Módulo | Responsabilidade | Início |
|---|---|---|
| Autenticação | Acesso, sessão, recuperação e perfil | 01 |
| Character Engine | Criação, propriedade e seleção de personagens | 01 |
| World Engine | Regiões, conexões e movimentação | 02 |
| Command Engine | Intenção, alvo, validação e despacho de ações | 03 |
| Rules Engine | Regras versionadas e fórmulas determinísticas | 04; extensão em 05 |
| Combat Engine | Turnos, ações, efeitos e resolução atômica | 04 |
| Campaign Engine | Campanhas, membros, sessões e isolamento | 05 |
| Event Engine | Eventos e propostas de alteração do mundo | 05 |
| Narrative Engine | Cenas, registros e continuidade narrativa | 05–07 |
| AI Master / NPC / Monster | Sugestões contextuais dentro de permissões | 07 |
| Multiplayer Engine | Presença, canais privados e relações sociais | 02 e 08 |
| Inventory / Economy | Posse, equipamentos e transações | 09 |
| Quest Engine | Objetivos e recompensas verificáveis | 09 |

Estrutura prevista: `src/features/<domínio>` para contratos e serviços; `src/components` para interface compartilhada; `src/routes` para páginas; `docs` para documentação. Criar cada módulo quando sua fase começar, não gerar pastas vazias para todos os sistemas.

## 3. Modelo de dados

### Banco inicial da Fase 01

- **Identidade de acesso:** contas gerenciadas pelo serviço de autenticação.
- **profiles:** uma linha por conta, nome público e referências de avatar; criação automática após cadastro. Sem privilégios administrativos nesta tabela.
- **character_classes:** catálogo das cinco classes iniciais: Guerreiro, Mago, Arqueiro, Paladino e Ladino. Nesta fase, identidade e descrição; habilidades e balanceamento ficam na Fase 04.
- **characters:** proprietário, nome, raça, classe, aparência predefinida, história e datas. Nível inicial 1 definido no servidor, sem edição direta de progressão pelo jogador.
- **game_settings:** configuração do limite de personagens, somente leitura do valor necessário; atualização reservada a operação administrativa autorizada. Proposta inicial: **3 personagens por conta**, configurável e documentada como escolha provisória.

Relacionamentos: conta → perfil único e vários personagens; personagem → classe válida. Índices por proprietário e classe; nomes validados e integridade referencial. Nome único por conta inicialmente, sem pressupor que nomes serão identificadores globais.

Criação transacional de personagens: validar sessão, campos e classe; bloquear a conta durante a contagem e criação; verificar limite no banco. Duas solicitações simultâneas não podem ultrapassar esse limite. O jogador não envia nível, moedas, experiência ou atributos como valores confiáveis.

### Evolução prevista, sem criar agora

- Universo: continentes → regiões → localizações → conexões; estado e eventos oficiais.
- RPG: atributos, progressão, habilidades, inventários e equipamentos vinculados ao personagem.
- Combate: batalha → participantes → fila e ações, com versão e chave de idempotência.
- Campanha: campanha → membros, sessões, cenas, segredos, memória e versão de regras.
- Separação explícita de **World State**, **Campaign State** e **World Overlay**. Inventário e economia independentes não alteram o mundo oficial.
- Segurança: papéis globais em tabela separada de perfis; permissões de mestre vinculadas à campanha; auditoria e idempotência nas fases que as exigirem.

## 4. Dependências entre sistemas

```text
Identidade → Personagens → Mundo → Comandos → Regras e Combate
                             ↘ Campanhas → Mestre humano → IA
Mundo + Identidade → Presença → Grupos, guildas e chat
Personagens + Regras + Transações → Inventário → Economia e missões
Todos os módulos → Segurança, testes e observabilidade
```

O mestre de campanha não ganha privilégios de administrador da plataforma. A IA depende dos mesmos contratos autorizados usados pelos humanos, nunca de acesso livre ao banco.

## 5. Estratégia de segurança

- Autenticação verificada no servidor para toda operação privada; proteção de páginas não substitui autorização das operações.
- Políticas por proprietário e concessões explícitas nas tabelas expostas. Testar leitura e alteração cruzadas entre duas contas.
- Perfil automático ligado à conta; campos públicos não podem conceder papéis ou privilégios.
- Valores mecânicos e recompensas definidos pelo servidor. Escritas críticas passam por funções de banco com permissões estreitas.
- Transações, bloqueios por agregado e idempotência nas operações concorrentes; não executar sequências de escritas independentes para transferências.
- Esquemas de entrada, limites de tamanho, validação de identificadores e mensagens de erro sem vazamento de segredos.
- Segredos exclusivamente no servidor; nenhuma chave privada em arquivos do navegador.
- Confirmação de e-mail preservada. Cadastro exibe a necessidade de confirmar e não presume uma sessão ativa.
- Recuperação de senha em página pública própria; alteração em sessão ativa exige senha atual.
- Segredos de campanhas e canais privados recebem políticas específicas antes de entrar em uso.

## 6. Eldoria AI Engine — adendo oficial, fases futuras

**Diagnóstico:** a aplicação ainda é o modelo inicial, sem chamadas ou integrações de IA. Lovable AI estava previsto apenas nesta seção do plano; essa previsão foi substituída. O adendo prevalece: nenhuma inferência pelo Lovable AI Gateway, nenhum consumo de créditos de IA Lovable e nenhum provedor pago obrigatório ou fallback pago automático. Lovable Cloud permanece destinado a acesso e persistência, não a inferência.

**Proposta:** Eldoria AI Engine com contrato único, adaptadores independentes NVIDIA NIM e Ollama e configuração centralizada no servidor. NPCs, monstros, mestres e campanhas usam esse contrato, sem depender do fornecedor. Gerenciadores de modelos, contexto, memória, limites, concorrência, timeout e disponibilidade; configuração de modelo, temperatura e saída por finalidade.

**Fallback:** principal gratuito autorizado → secundário gratuito previamente configurado e autorizado → comportamento determinístico. Nenhuma contratação, troca para endpoint pago ou aumento pago de cota automático. NIM depende das condições e cotas vigentes, que serão verificadas antes da ativação; não há garantia de gratuidade permanente. Ollama pode não cobrar por chamada, mas infraestrutura própria tem custos operacionais.

**Conectividade e segurança:** o servidor publicado não acessa o `localhost` do computador do administrador. Ollama precisa de endereço acessível pelo servidor, com HTTPS e autenticação. Endpoints configuráveis exigem validação e proteção contra acesso indevido à rede; credenciais e endereços internos ficam fora das respostas aos jogadores. Limites persistentes por usuário/campanha e concorrência compartilhada, não apenas contadores em memória. Respostas são propostas não confiáveis: validar esquema, autorização e regras; nenhuma alteração mecânica ou fato oficial sem validação.

**Administração futura:** “Gerenciamento de IA”, restrito a administradores, com ativação, prioridade, endpoints, modelos, limites, conexão real, disponibilidade, latência e consumo. Segredos só podem ser informados ou substituídos, nunca revelados integralmente. Qualquer serviço potencialmente pago exige autorização explícita e configuração administrativa específica.

**Documentação:** `docs/AI_ENGINE.md`, `docs/AI_PROVIDERS.md`, `docs/AI_SECURITY.md` e `.env.example` sem credenciais; explicar NIM, Ollama local/produção e testes. Integrações só serão declaradas funcionais após verificar conexão, autenticação, resposta e falhas reais. A Fase 01 documenta a arquitetura, mas não implementa ou chama provedores; integração funcional de NIM e Ollama é prioridade na fase de IA autorizada.

## 7. Roadmap e critérios de saída

| Fase | Entrega | Critério principal |
|---|---|---|
| 01 — Fundação | Acesso, perfil, personagens e visual | Dados persistem; duas contas isoladas; limite protegido |
| 02 — Mundo | Regiões, caminhos, mapa e presença | Movimento válido persiste e é refletido no mapa |
| 03 — Comandos | Parser, alvos e ações autorizadas | Entradas inválidas não alteram estado |
| 04 — RPG e combate | Regras, atributos, habilidades e turnos | Uma ação válida por turno, sem duplicação concorrente |
| 05 — Campanhas | Sessões, isolamento e regras versionadas | Campanha independente não modifica mundo oficial |
| 06 — Mestre humano | Cenas, encontros, decisões e notas | Apenas mestre autorizado acessa ações e segredos |
| 07 — IA | Eldoria AI Engine, NIM, Ollama, mestres, NPCs e memória | Provedores testados; fallback determinístico; nenhum uso de IA Lovable ou cobrança automática |
| 08 — Social | Chat, grupos, guildas, convites e comércio | Canais privados e operações autorizadas entre contas |
| 09 — Economia e conteúdo | Itens, profissões, lojas e missões | Transferências e recompensas atômicas sem duplicação |
| 10 — Lançamento | Administração, auditoria, carga e revisão | Capacidade medida, recuperação e segurança verificadas |

Cada fase termina com relatório de arquivos, tabelas, operações, testes, limitações e pendências. Não avançar automaticamente.

## 8. Riscos técnicos e alternativas

- **Concorrência:** risco de turnos e recompensas duplicados. Usar transações, idempotência e versão; eventos em tempo real notificam resultados, não decidem regras.
- **Escala:** presença e combate compartilhado podem exigir serviços especializados. Medir antes de separar; manter contratos que permitam essa evolução.
- **Segurança de campanhas:** risco de segredos vazarem ou mestres alterarem o mundo. Separar escopos e validar propostas de alterações globais.
- **IA:** cotas gratuitas variáveis, indisponibilidade, latência e conectividade com Ollama. Verificar condições dos provedores, limitar contexto e consumo e manter fallback determinístico; nunca recorrer automaticamente a serviços pagos.
- **Regras personalizadas:** nunca executar código arbitrário. Iniciar com esquemas declarativos e operadores permitidos.
- **Backups e implantação:** verificar opções de recuperação, ambientes e limites contratados antes do lançamento; não prometer capacidade ilimitada.

## 9. Complexidade e recursos externos

Complexidade geral **muito alta**; é um produto de longo prazo, não uma entrega única. Fundação: média/alta. Mundo e comandos: alta. Combate concorrente, campanhas, permissões e economia: muito alta. IA narrativa acrescenta avaliação contínua e custo variável.

Não é possível estimar calendário ou número de jogadores com segurança antes de validar a primeira fase e executar testes de carga. Estimativas serão revisadas por fase com base nos resultados.

Recursos: Lovable Cloud para acesso e persistência; imagens de cenário e classes; domínio e envio de e-mails futuros; revisão de segurança, backups e carga. Na fase de IA: credencial NVIDIA NIM e validação das cotas vigentes; Ollama com infraestrutura acessível e protegida. Não coletar credenciais agora nem contratar serviços automaticamente. Infraestrutura e desenvolvimento podem ter custos; o adendo elimina a dependência de inferência Lovable, não esses custos. Nenhuma conta externa de IA é necessária na Fase 01.

## 10. Implementação da Fase 01

1. Documentar arquitetura, segurança e roteiro, preservando o texto mestre e a precedência do adendo de IA; preparar documentação de configuração e exemplo sem credenciais, sem implementar provedores nesta fase.
2. Criar identidade visual carvão/bronze/dourado envelhecido, tipografia medieval legível e ilustrações reutilizáveis. Experiência inicial focada em acesso e personagens, não em publicidade.
3. Ativar Lovable Cloud e configurar acesso por e-mail/senha, Google e Lovable quando disponíveis, sem mudar silenciosamente a confirmação de e-mail.
4. Criar esquema inicial com políticas, concessões, perfil automático e criação transacional de personagens.
5. Implementar cadastro, entrada, saída, recuperação de senha e perfil editável.
6. Implementar criação e seleção de personagens, com as cinco classes, aparência predefinida e história. Selecionar abre a ficha persistida, não uma simulação de exploração.
7. Incluir estados de carregamento, vazio, confirmação, erro e limite atingido; títulos e descrições próprios por página; conferir computador e celular.
8. Testar validações, isolamento entre contas e concorrência no limite; verificar criação → seleção → atualização da página → leitura do personagem salvo e saída.

**Conclusão da fase:** só declarar concluídos os fluxos realmente verificados. Se ativação, confirmação de e-mail ou ambiente de testes impedir validação, registrar a pendência explicitamente, sem substituí-la por dados fictícios.
