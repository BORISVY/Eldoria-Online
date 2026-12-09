# Chave NVIDIA do jogador e tutorial

## Situação atual: vínculo desativado (de propósito)

O Eldoria **ainda não coleta a chave NVIDIA de nenhum jogador**. Não há campo
para colar chave na tela, e você não deve enviar sua chave em chat, e-mail ou
formulário do jogo.

O motivo é segurança: hoje o Eldoria não tem um **cofre (vault) criptografado
por jogador** para guardar credenciais pessoais. Uma chave nunca deve ficar:

- no navegador (`localStorage`, cookies ou código do cliente);
- no banco de dados em texto puro;
- em logs, prints ou mensagens.

Sem um vault com criptografia, controle de acesso, rotação e revogação por
jogador, coletar a chave criaria risco para a conta de quem joga. Por isso a
server function `getAiSettingsStatus` retorna sempre
`playerKeyLinking: { available: false, reason: ... }`, e a tela futura de
configurações deve mostrar essa explicação em vez de um campo de chave.

Enquanto isso, a geração (mapa, história, inimigo) usa **somente os secrets
do host configurados pelo administrador** — ou o fallback determinístico do
jogo, rotulado honestamente quando nenhum provedor está configurado.

O tutorial abaixo serve para você já ter sua chave guardada com segurança e
para o administrador configurar os secrets do host. Se um dia o vínculo por
jogador for implementado com vault criptografado, este documento será
atualizado antes de qualquer coleta.

## Tutorial: gerar sua chave pessoal NVIDIA (NGC / build.nvidia.com)

Fontes oficiais:

- Autenticação NIM / chave pessoal NGC:
  <https://docs.api.nvidia.com/nim/docs/authentication>
- Catálogo de modelos e endpoints: <https://build.nvidia.com>

Passo a passo:

1. Crie ou acesse sua conta NVIDIA em <https://build.nvidia.com> (a mesma
   conta vale para o NGC — NVIDIA GPU Cloud).
2. No NGC, abra o menu da sua conta/organização e procure por **API Keys**
   (chaves de API). Conforme a documentação oficial de autenticação do NIM,
   gere uma **Personal Key** (chave pessoal) com **Generate Personal Key**.
3. Ao gerar, confirme que os serviços incluídos (**Services Included**)
   contemplam **AI Foundation Models and Endpoints** — é esse serviço que
   autoriza chamar os modelos NIM (texto e imagem) pela API.
4. A chave gerada tem o formato `nvapi-...`. Ela é exibida **uma única vez**:
   copie na hora e guarde em um **gerenciador de senhas**. Não cole em chat,
   não mande print, não salve em arquivo dentro do projeto e nunca coloque
   em variável `VITE_*` (isso embutiria a chave no navegador de todo mundo).
5. Se perder a chave, não tente recuperá-la: gere uma nova e revogue a
   antiga (veja abaixo).

### Cotas, créditos e limites

- O uso da chave consome as cotas/limites da **conta dona da chave**. Cotas
  gratuitas, limites de requisições e condições podem mudar conforme as
  regras vigentes da NVIDIA; uso além do incluído pode consumir créditos da
  conta, conforme o plano dela.
- O Eldoria não compra créditos, não ativa plano pago e não aumenta limites
  automaticamente. Se a cota acabar ou o provedor falhar, o jogo usa o outro
  provedor gratuito configurado ou o fallback determinístico.
- Nunca compartilhe a chave: quem tiver a chave pode gastar a cota/créditos
  da sua conta.

### Revogar e rotacionar

- Na mesma tela de **API Keys** do NGC, revogue (revoke/delete) qualquer
  chave que possa ter vazado ou que não seja mais usada. A revogação corta o
  acesso daquela chave.
- Rotação recomendada: gere uma chave nova, atualize o secret onde ela é
  usada (somente o administrador, nos secrets do host) e só depois revogue a
  antiga.
- Se você colou sua chave em algum lugar público por engano, revogue
  imediatamente e gere outra.

## Para o administrador: configurar os secrets do host

A geração atual usa apenas variáveis/secrets do servidor (veja
`.env.example`). Nunca peça a chave de um jogador para isso; use a chave da
conta do próprio projeto/administrador.

1. Gere a chave pessoal seguindo o tutorial acima, na conta do projeto.
2. No Lovable/host do backend, abra **Secrets / variáveis de ambiente do
   servidor** (não variáveis `VITE_*`).
3. Cadastre, sem colocar valores reais no Git:
   - `ELDORIA_AI_ENABLED=true`
   - `NVIDIA_NIM_API_KEY` (secret) e `NVIDIA_NIM_MODEL` para texto;
   - `NVIDIA_NIM_IMAGE_MODEL` no formato `publisher/model` (ex.:
     `black-forest-labs/flux.1-schnell`) para imagem do mapa, e
     `NVIDIA_NIM_IMAGE_BASE_URL` apenas se precisar sair do padrão
     `https://ai.api.nvidia.com/v1/genai`;
   - opcionalmente `OLLAMA_BASE_URL`, `OLLAMA_MODEL` e `OLLAMA_IMAGE_MODEL`
     para a instância Ollama do administrador.
4. Faça novo deploy/reinicie o backend se o host exigir para ler os secrets.
5. Confira na UI os rótulos honestos de origem (`NVIDIA NIM`, `Ollama` ou
   fallback determinístico) e o status booleano de `getAiSettingsStatus` —
   ele nunca mostra chave, modelo ou endpoint.

## Referências da API de imagem NIM

- Inferência de imagem (exemplo FLUX.1 Schnell):
  <https://docs.api.nvidia.com/nim/reference/black-forest-labs-flux_1-schnell-infer>
- Geração de imagem NIM (visão geral):
  <https://docs.nvidia.com/nim/visual-genai/latest/api/openai-image-generation.html>
- Contrato usado pelo Eldoria: `POST
https://ai.api.nvidia.com/v1/genai/{publisher}/{model}` com corpo
  `{prompt, width, height, samples, steps, seed}` e resposta
  `artifacts[].base64` (JPEG). A chamada acontece somente no backend.
