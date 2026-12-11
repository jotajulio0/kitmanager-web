# Setup Local, Fluxo OpenAPI e Opções de Deploy — KitnetManager Web

Guia enxuto com tudo o que você precisa para rodar localmente, sincronizar tipos com o backend Go e escolher como publicar o frontend.

---

## 1. Pré-requisitos e Execução Local

- **Node.js 24 LTS** (ou `22.22+`) e **npm 10+**
- **Backend Go (`kitmanager`)** rodando em `http://localhost:8080`

```bash
npm install
npm run api:sync   # opcional: atualiza openapi.yaml e schema.d.ts a partir do backend irmão
npm start          # sobe em http://localhost:4200 com proxy para http://localhost:8080
```

> **Sem `src/environments/`:** todas as requisições usam caminhos relativos `/api/v1/*` e `/healthz` na mesma origem. Em desenvolvimento, o [`proxy.conf.json`](../proxy.conf.json) encaminha para `:8080` preservando os cookies `HttpOnly; SameSite=Strict`.

---

## 2. Sincronização do Contrato OpenAPI 3.0

Sempre que um endpoint ou campo mudar no backend Go, rode:

```bash
npm run api:sync
```

O script [`scripts/sync-openapi.mjs`](../scripts/sync-openapi.mjs) copia `../kitmanager/docs/openapi.yaml` (ou `OPENAPI_SOURCE=/caminho/openapi.yaml`) para `./openapi/openapi.yaml` e regenera `./src/app/core/api/schema.d.ts`. **Nunca edite `schema.d.ts` manualmente.**

---

## 3. Onde Publicar o Frontend e o que Mudar

O frontend é uma SPA estática e **não guarda segredos** — a única configuração de ambiente é a URL HTTPS da API (`API_UPSTREAM_URL`) para o proxy same-origin de `/api/*` e `/healthz`:

| Cenário | Como publicar | O que mudar no Frontend | O que mudar na API (`kitmanager`) |
| :--- | :--- | :--- | :--- |
| **Local (Dev)** | `npm start` | Nada (`proxy.conf.json` aponta para `localhost:8080`) | `HTTP_CORS_ALLOWED_ORIGINS=http://localhost:4200` |
| **Netlify (Manual `dist/`)** | `API_UPSTREAM_URL=https://<API> npm run build:netlify` e arrastar `dist/kitmanager-web/browser/` | Informar `API_UPSTREAM_URL` no comando | Atualizar `HTTP_CORS_ALLOWED_ORIGINS`, `SUBSCRIPTION_MP_BACK_URL` e `SIGNATURE_PUBLIC_BASE_URL` para `https://<SITE>.netlify.app` |
| **Netlify (GitHub CI)** | Conectar repositório (`netlify.toml` já configurado com Node 24) | Cadastrar `API_UPSTREAM_URL` em *Environment variables* na Netlify | Mesmas 3 variáveis acima apontando para a URL da Netlify (ou domínio próprio) |
| **Vertra Cloud / VPS (Docker + Caddy)** | Conectar repositório (`Dockerfile` Node 24 → Caddy 2 + `vertracloud.config`) | Cadastrar `API_UPSTREAM_URL=https://<API>` no painel | Mesmas 3 variáveis acima apontando para a URL do frontend no Caddy |

> **Regra de ouro para Webhooks:** `PAYMENT_WEBHOOK_BASE_URL` e o webhook de assinaturas do Mercado Pago devem apontar **direto para a API** (ex.: `https://<SUA-API>.vertraweb.app`), nunca através do proxy da Netlify.
> Veja o passo a passo da Netlify em [`docs/DEPLOY_NETLIFY.md`](./DEPLOY_NETLIFY.md) e o da Vertra Cloud em `../kitmanager/docs/DEPLOY_VERTRA_CLOUD.md`.

---

## 4. Comandos de Verificação (Antes de Commits/Merge)

```bash
npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json
npm test -- --watch=false
node --test scripts/generate-netlify-redirects.spec.mjs
npm run build
```

---

## 5. Troubleshooting Rápido

| Sintoma | Causa comum | Solução |
| :--- | :--- | :--- |
| **Erro `404` ao chamar `/api/*` na Netlify** | Pasta pai `dist/` enviada no lugar de `dist/kitmanager-web/browser/`, ou API fora da porta `80` na Vertra Cloud | Confirme `curl -i https://<API>/healthz` retornando JSON (sem `x-vertra-error: 1`) e suba exatamente `dist/kitmanager-web/browser/` contendo `_redirects`. |
| **Loop de login em dev (`localhost:4200`)** | Backend parado em `:8080` ou frontend aberto em outra origem | Confirme `http://localhost:8080/healthz` e acesse sempre por `http://localhost:4200`. |
| **Erro `400 unknown field` em POST/PUT** | Campo não declarado no OpenAPI (`DisallowUnknownFields` no Go) | Rode `npm run api:sync` e remova campos extras ou `email: ""` vazio do payload. |
| **Erro ao calcular SHA-256 local no `/verify`** | Página aberta via HTTP não seguro (IP LAN) | Use `http://localhost:4200` em dev ou HTTPS em produção (`crypto.subtle` exige contexto seguro). |
