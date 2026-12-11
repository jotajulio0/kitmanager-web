# Deploy do Frontend na Netlify (Upload Manual `dist/` ou GitHub CI)

Guia rápido para publicar o **KitnetManager Web (`kitmanager-web`)** na **Netlify** consumindo a **API Go na Vertra Cloud** com cookies `HttpOnly; Secure; SameSite=Strict` preservados na mesma origem.

---

## 1. Upload Manual da Pasta `dist` (Ideal para Testes Rápidos)

1. **Gere a pasta `dist` pronta** informando a URL HTTPS real da sua API na Vertra Cloud:
   ```bash
   API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app npm run build:netlify
   ```
   *(Esse comando roda `ng build --configuration=production` e grava automaticamente `_redirects` e `_headers` dentro de `dist/kitmanager-web/browser/`).*
   - Se você já rodou `npm run build` e só quer trocar a URL da API sem recompilar o Angular:
     ```bash
     API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app npm run netlify:prepare
     ```
2. Acesse [app.netlify.com](https://app.netlify.com) (**Add new site → Deploy manually**, ou aba **Deploys** de um site existente).
3. Arraste **exatamente a subpasta**:
   ```text
   kitmanager-web/dist/kitmanager-web/browser
   ```
   *(Não arraste a pasta pai `dist/` — `index.html`, `_redirects` e `_headers` precisam estar na raiz enviada).*

---

## 2. Deploy Contínuo via GitHub (Opcional para Produção)

1. Na Netlify, clique em **Add new site → Import an existing project** e conecte o repositório `kitmanager-web`.
2. O arquivo [`netlify.toml`](../netlify.toml) já configura automaticamente **Node 24**, comando `npm run build:netlify` e pasta `dist/kitmanager-web/browser`.
3. Em **Site configuration → Environment variables**, adicione apenas 1 variável:
   ```env
   API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app
   ```

---

## 3. O que Ajustar na API (`kitmanager-api` na Vertra Cloud)

Sempre que publicar ou trocar o domínio do frontend na Netlify (ex.: de `*.netlify.app` para `https://app.seudominio.com.br`), atualize estas variáveis na API:

```env
# Origem do navegador (URL pública do frontend na Netlify)
HTTP_CORS_ALLOWED_ORIGINS=https://<SEU-SITE>.netlify.app
SUBSCRIPTION_MP_BACK_URL=https://<SEU-SITE>.netlify.app/settings/plan
SIGNATURE_PUBLIC_BASE_URL=https://<SEU-SITE>.netlify.app

# Webhooks externos (sempre DIRETOS na API da Vertra Cloud — nunca pela Netlify)
PAYMENT_WEBHOOK_BASE_URL=https://<SUA-API>.vertraweb.app
```

> **Webhook de Assinaturas no Mercado Pago:** cadastre diretamente `https://<SUA-API>.vertraweb.app/api/v1/webhooks/mercadopago/subscriptions` (evita o timeout de 26s do proxy da Netlify).

---

## 4. Validação Rápida Pós-Deploy

1. `curl -i https://<SEU-SITE>.netlify.app/healthz` → deve retornar **JSON** `{"status":"ok","service":"kitnets-api",...}` (e **não** apenas `ok` com `x-vertra-error: 1`).
2. Faça login ou cadastro em `/register`, entre em `/properties` e aperte **`F5`** → valida SPA fallback (`/* /index.html 200`) e cookie de sessão `SameSite=Strict`.
3. Envie um logotipo em **Configurações → Empresa e Marca** e abra o PDF de contrato. *(Nota: uploads pequenos como logo ≤ 2 MiB e CSV passam normalmente pelo proxy da Netlify; downloads de anexos vão direto ao Cloudflare R2 via Presigned URL).*
