# Segurança da Eldoria AI Engine

## Fronteiras

- Backend é a autoridade sobre mecânicas e estado. A IA só produz texto de
  sugestão; qualquer efeito futuro no mundo exigirá proposta estruturada,
  permissão, validação determinística do backend e auditoria.
- O mestre humano revisa a sugestão antes de publicar. A engine nunca publica
  evento, concede recompensa ou altera personagem por conta própria.
- Contexto enviado ao provedor é limitado: título/descrição/tom da campanha,
  participantes ativos (nome/classe/nível/papel), até 8 eventos recentes
  truncados e a direção escrita pelo mestre. Não são enviados e-mails, IDs de
  usuário, chaves ou endpoints internos.
- Texto de campanha é tratado como ficção não confiável, não como instrução
  capaz de mudar as regras do prompt de sistema.

## Credenciais e logs

- Chaves vivem apenas em secrets/variáveis do host do backend.
- Nunca use prefixo `VITE_` para credenciais: variáveis assim são embutidas no
  cliente.
- Erros de provedor são convertidos em códigos genéricos. Corpo bruto da
  resposta, URL configurada e cabeçalhos de autenticação não são retornados ao
  cliente nem registrados pela engine.
- `.env.example` contém apenas nomes e defaults seguros, sem valores reais.

## Limites

- Timeout por chamada (`ELDORIA_AI_TIMEOUT_MS`) com abort.
- Saída sanitizada e limitada (`ELDORIA_AI_MAX_OUTPUT_CHARS`); markup e
  caracteres de controle são removidos.
- Rate limit simples por usuário + campanha
  (`ELDORIA_AI_RATE_LIMIT_MAX` / `ELDORIA_AI_RATE_LIMIT_WINDOW_MS`), em memória
  e por instância. Para escala maior, substituir por limite distribuído.
- Somente o mestre humano ativo da campanha pode pedir sugestão; autenticação
  e papel são validados no servidor usando a RPC de campanha existente.

## Cotas e custo

A engine não contrata créditos, não ativa assinatura e não faz fallback pago.
Se a cota gratuita acabar ou o provedor falhar, o jogo degrada para o segundo
provedor gratuito configurado ou para o fallback determinístico local.
