# Eldoria AI Engine

Fundação independente de IA do Eldoria. Ela **não** usa Lovable AI, Lovable AI
Gateway nem créditos de inferência do Lovable em tempo de execução. O Lovable
continua apenas como ferramenta de desenvolvimento/hospedagem do projeto.

## Princípios

- Chamadas de IA acontecem somente no backend, em server functions.
- Chaves e endpoints internos nunca vão para o cliente, logs ou respostas.
- Ordem obrigatória: provedor gratuito principal configurado e disponível →
  segundo provedor gratuito configurado e disponível → fallback determinístico
  do próprio jogo.
- Nunca há fallback pago automático, contratação de créditos ou ativação de
  assinatura.
- Sem credencial/modelo configurado, o jogo continua funcionando e rotula a
  resposta como fallback determinístico — nunca finge que foi IA.
- Nesta etapa, a IA apenas sugere narrativa. Ela não altera dano, cura, XP,
  nível, inventário, economia, movimento, recompensas, morte ou estado oficial.

## Caso de uso inicial

Em uma campanha independente, o mestre humano ativo pode pedir uma sugestão de
narração em `/campaigns`. O backend valida autenticação e papel de mestre,
monta contexto limitado da campanha, aplica rate limit e devolve somente texto
sanitizado. A sugestão preenche o rascunho; o mestre revisa/edita e só publica
pelo fluxo humano existente, se quiser.

## Estrutura

- `src/features/ai_engine/config.server.ts` — configuração por env/secret.
- `src/features/ai_engine/providers.server.ts` — NVIDIA NIM e Ollama, com
  timeout/abort e erros genéricos sem vazamento.
- `src/features/ai_engine/engine.server.ts` — prompt, seleção e fallback.
- `src/features/ai_engine/fallback.ts` — sugestão determinística local.
- `src/features/ai_engine/sanitize.ts` — limites e sanitização da saída.
- `src/features/ai_engine/rate-limit.server.ts` — limite simples em memória
  por usuário + campanha (por instância em hospedagem serverless).
- `src/features/ai_engine/ai.functions.ts` — server function autenticada.

## Configuração

Veja `.env.example`. A IA vem desativada por padrão
(`ELDORIA_AI_ENABLED=false`). Para habilitar depois, o administrador configura
os secrets no host e define um modelo. Nenhuma chave deve ser pedida em chat,
commitada ou exposta com prefixo `VITE_`.

## Futuro: painel e teste de conexão

Um painel “Gerenciamento de IA” futuro deve permitir ativar provedores,
prioridade, endpoint, modelo, limites, disponibilidade, latência, consumo e
teste real de conexão — sem revelar credenciais salvas. Até lá, a configuração
é por variáveis de ambiente do host e o teste é manual pelo fluxo de sugestão,
observando o rótulo honesto do provedor/fallback na UI.
