# Provedores da Eldoria AI Engine

Somente dois provedores estão preparados nesta fundação. Qualquer outro
provedor exige autorização explícita futura do administrador.

## NVIDIA NIM

- API OpenAI-compatible chamada pelo backend em
  `POST {NVIDIA_NIM_BASE_URL}/chat/completions`.
- Variáveis: `NVIDIA_NIM_API_KEY` (secret), `NVIDIA_NIM_BASE_URL` e
  `NVIDIA_NIM_MODEL`.
- Sem chave ou modelo, o provedor é considerado não configurado e é pulado.
- Respeite as cotas/limites vigentes da conta NVIDIA. A engine não compra
  créditos, não ativa plano pago e não aumenta limites automaticamente; em
  erro, timeout ou cota esgotada, ela tenta o segundo provedor gratuito ou o
  fallback determinístico.

## Ollama

- Instância local ou hospedada, acessada somente pelo backend em
  `POST {OLLAMA_BASE_URL}/api/chat`.
- Variáveis: `OLLAMA_BASE_URL`, `OLLAMA_MODEL` e, apenas se a instância exigir
  autenticação, `OLLAMA_API_KEY` (secret).
- Sem modelo configurado, o provedor é pulado. Um Ollama em `localhost` só é
  alcançável se o backend rodar na mesma máquina/rede; em hospedagem remota,
  use uma instância acessível ao servidor de forma segura.
- Não exponha uma instância Ollama pública sem autenticação/rede privada.

## Ordem e fallback

`ELDORIA_AI_PRIMARY_PROVIDER` e `ELDORIA_AI_SECONDARY_PROVIDER` aceitam
`nvidia`, `ollama` ou `none`. Valores desconhecidos são ignorados — em
particular, nenhum provedor pago entra na fila por configuração. Se nenhum
provedor gratuito configurado responder com texto válido, a resposta é o
fallback determinístico local, rotulado como tal.

## Como configurar secrets

1. No Lovable/host do backend, abra as configurações de Secrets/variáveis de
   ambiente do servidor (não variáveis `VITE_*`, que vão para o navegador).
2. Cadastre os nomes de `.env.example` com os valores reais somente lá.
3. Defina `ELDORIA_AI_ENABLED=true` apenas quando um provedor estiver pronto.
4. Faça novo deploy/reinicie o backend se o host exigir para ler os secrets.
5. Teste em `/campaigns` como mestre humano e confira o rótulo retornado:
   `NVIDIA NIM`, `Ollama` ou `Fallback determinístico`.

No Supabase, secrets de Edge Functions só são necessários se uma função futura
rodar lá; a implementação atual roda nas server functions do app e lê o
ambiente do host do backend.
