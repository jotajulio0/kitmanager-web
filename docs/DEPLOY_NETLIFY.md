# Guia de Deploy Rápido — Frontend na Netlify (Upload Manual da Pasta `dist`)

Este guia mostra como subir o **KitManager Web (`kitmanager-web`)** na **Netlify** para validar o sistema ponta a ponta usando a **API Go já hospedada na Vertra Cloud**.

---

## 1. Gerar a pasta `dist` pronta para a Netlify (1 comando local)

No diretório `kitmanager-web`, execute o build informando a URL HTTPS da sua API na Vertra Cloud:

```bash
API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app npm run build:netlify
```

O que esse comando faz automaticamente:
1. Executa `ng build --configuration=production` gerando `dist/kitmanager-web/browser/`.
2. Gera `dist/kitmanager-web/browser/_redirects` com proxy reverso same-origin para `/api/*` e `/healthz` (`200!`) e fallback SPA (`/* /index.html 200`).
3. Gera `dist/kitmanager-web/browser/_headers` com CSP (permitindo MercadoPago.js v2, Google Fonts, ViaCEP e Cloudflare R2), headers de segurança e cache imutável para assets com hash.

> **Dica (sem refazer o build Angular):** se você já rodou `npm run build` e só quer atualizar a URL da API dentro da pasta `dist/`, basta rodar:
> ```bash
> API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app npm run netlify:prepare
> ```

---

## 2. Subir a pasta `dist` na Netlify (Drag & Drop)

1. Acesse [app.netlify.com](https://app.netlify.com) e faça login.
2. Para o **primeiro deploy**, clique em **Add new site** → **Deploy manually** (ou abra [app.netlify.com/drop](https://app.netlify.com/drop)).
   - Para **próximos deploys** no mesmo site, entre no site → aba **Deploys** → área **Drag and drop your site output folder here**.
3. Arraste **exatamente a subpasta**:
   ```text
   kitmanager-web/dist/kitmanager-web/browser
   ```
   *(Importante: arraste a pasta `browser`, e não a pasta `dist` pai — `index.html`, `_redirects` e `_headers` precisam estar na raiz enviada).*
4. Copie a URL publicada pela Netlify (ex.: `https://kitmanager-teste.netlify.app`).

---

## 3. Atualizar as variáveis de ambiente na API (`kitmanager-api` na Vertra Cloud)

No painel da **Vertra Cloud**, ajuste apenas estas variáveis na aplicação **`kitmanager-api`** e reinicie a API:

```env
# Origem do navegador (URL da Netlify)
HTTP_CORS_ALLOWED_ORIGINS=https://<SEU-SITE>.netlify.app
SUBSCRIPTION_MP_BACK_URL=https://<SEU-SITE>.netlify.app/settings/plan
SIGNATURE_PUBLIC_BASE_URL=https://<SEU-SITE>.netlify.app

# Webhooks externos (direto na Vertra Cloud — NÃO passar pelo proxy da Netlify)
PAYMENT_WEBHOOK_BASE_URL=https://<SUA-API>.vertraweb.app
```

> **Webhooks no Mercado Pago:** cadastre a URL de webhook de assinaturas apontando **diretamente** para a API na Vertra Cloud:
> `https://<SUA-API>.vertraweb.app/api/v1/webhooks/mercadopago/subscriptions`
> Isso evita o timeout de 26 segundos do proxy da Netlify e garante entrega mesmo durante atualizações do frontend.

> **Bônus no Vertra Cloud Starter 2 (2 GB RAM):** enquanto o frontend estiver na Netlify, você libera os `256 MB` do container web e pode dedicar `1.024 MB` ao PostgreSQL 18 + `1.024 MB` à `kitmanager-api`.

---

## 4. Checklist de Validação Pós-Upload

1. **Proxy `/healthz` funcionando na mesma origem:**
   - Acesse `https://<SEU-SITE>.netlify.app/healthz` → deve retornar `200 OK` com `{"status":"ok","checks":{"postgres":"ok"}}`.
2. **Cookies `HttpOnly; Secure; SameSite=Strict` + SPA Fallback:**
   - Crie uma conta ou faça login em `/login`, navegue para `/properties` e pressione **`F5`**.
   - A página deve recarregar sem `404` e manter o usuário logado automaticamente via cookie de refresh first-party.
3. **Trial de 14 dias e Módulos:**
   - Cadastre 1 imóvel, 1 unidade, 1 contrato e 1 fatura (liberados no trial) e confirme o bloqueio (`402` + blur) no 2º imóvel, WhatsApp e Equipe.
4. **Cloudflare R2 e PDFs:**
   - Suba um logotipo em **Configurações → Empresa e Marca** e abra o PDF de contrato/recibo.
   - *(Observação: uploads multipart pequenos como logo ≤ 2 MiB e CSV funcionam normalmente pelo proxy da Netlify; arquivos acima de ~5–6 MiB podem esbarrar no limite de buffer/26s do proxy da Netlify).*

---

## 5. Deploy Contínuo via GitHub (Opcional no Futuro)

Caso decida manter o frontend na Netlify de forma definitiva, basta importar o repositório `kitmanager-web` na Netlify (o arquivo `netlify.toml` já está configurado com Node 24, `npm run build:netlify` e `dist/kitmanager-web/browser`) e cadastrar `API_UPSTREAM_URL=https://<SUA-API>.vertraweb.app` em **Site configuration → Environment variables**.
