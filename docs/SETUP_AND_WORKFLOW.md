# Guia de Setup Local & Fluxo de Desenvolvimento — KitnetManager Web

Este guia cobre os pré-requisitos, configuração local com proxy para o backend Go, sincronização do contrato OpenAPI 3.0, execução de testes/builds e solução de problemas comuns.

---

## 1. Pré-requisitos

| Ferramenta | Versão Recomendada | Observação |
| :--- | :--- | :--- |
| **Node.js** | `22+` (LTS) | Necessário para Angular 22, TypeScript 6 e Vitest 5 |
| **npm** | `10.9.8+` | Definido em `packageManager` no [`package.json`](../package.json) |
| **Angular CLI** | `22.3.x` | Instalado localmente nas `devDependencies` (use `npx ng` ou `npm run ...`) |
| **Backend KitnetManager (Go)** | Executando em `http://localhost:8080` | Necessário para login, cookies `HttpOnly` e chamadas `/api/v1/*` |

---

## 2. Configuração de Ambiente e Proxy Local (Sem `src/environments/`)

Este projeto **não utiliza** arquivos `src/environments/environment*.ts` com URLs fixas de API:
- O [`ApiClientService`](../src/app/core/api/api-client.service.ts) dispara todas as requisições contra caminhos relativos na mesma origem (`/api/v1/...`).
- **Em desenvolvimento (`npm start`):** o [`angular.json`](../angular.json) aplica automaticamente o [`proxy.conf.json`](../proxy.conf.json), encaminhando `/api` e `/healthz` para `http://localhost:8080` com `changeOrigin: false` e `secure: false`.
  ```json
  {
    "/api": {
      "target": "http://localhost:8080",
      "secure": false,
      "changeOrigin": false
    },
    "/healthz": {
      "target": "http://localhost:8080",
      "secure": false,
      "changeOrigin": false
    }
  }
  ```
- **Por que `same-origin` via proxy?** Tanto o Painel Staff (`kitnets_refresh_token`) quanto o Portal do Inquilino (`kitnets_tenant_refresh_token`) usam cookies `HttpOnly` com rotação de refresh token. O proxy garante que `http://localhost:4200` opere em mesma origem com a API local, sem hacks de CORS.
- **Em produção:** o bundle estático (`dist/kitmanager-web/browser/`) é servido pelo Caddy/Nginx no mesmo domínio que faz reverse-proxy de `/api/*` e `/healthz` para `127.0.0.1:8080` (veja [`deploy/Caddyfile.example`](../deploy/Caddyfile.example)).

---

## 3. Instalação e Execução Local

```bash
# 1. Instale as dependências do projeto
npm install

# 2. (Recomendado) Sincronize o OpenAPI do backend caso tenha havido alterações recentes na API
npm run api:sync

# 3. Suba o servidor de desenvolvimento em http://localhost:4200 (com proxy para :8080)
npm start
```

Acesse `http://localhost:4200` no navegador.

---

## 4. Fluxo de Sincronização do Contrato OpenAPI 3.0

Sempre que houver novos endpoints, campos ou enums no backend Go, sincronize o contrato **antes** de escrever ou alterar serviços Angular:

```bash
# Copia o openapi.yaml do repositório irmão do backend e regenera src/app/core/api/schema.d.ts
npm run api:sync

# Ou informe explicitamente o caminho do arquivo openapi.yaml do backend
OPENAPI_SOURCE=/caminho/absoluto/para/openapi.yaml npm run api:sync

# Regenera apenas os tipos TypeScript a partir do ./openapi/openapi.yaml já presente no repo
npm run api:types
```

### Como funciona o [`scripts/sync-openapi.mjs`](../scripts/sync-openapi.mjs)
1. Procura a especificação na seguinte ordem de prioridade:
   1. Variável de ambiente `OPENAPI_SOURCE`
   2. `../kitmanager/docs/openapi.yaml`
   3. `../kitnets/docs/openapi.yaml`
   4. Fallback local já versionado `./openapi/openapi.yaml`
2. Copia o YAML para `./openapi/openapi.yaml`.
3. Executa `npx openapi-typescript ./openapi/openapi.yaml -o ./src/app/core/api/schema.d.ts`.

> **Regra obrigatória:** nunca edite [`src/app/core/api/schema.d.ts`](../src/app/core/api/schema.d.ts) manualmente. Exporte os tipos de domínio via [`src/app/core/api/api-types.ts`](../src/app/core/api/api-types.ts) (e reexporte nos módulos como [`src/app/core/signatures/signature.models.ts`](../src/app/core/signatures/signature.models.ts)).

---

## 5. Comandos Essenciais de Desenvolvimento e Verificação

| Comando | O que executa |
| :--- | :--- |
| `npm start` | Dev server em `http://localhost:4200` com `proxy.conf.json` |
| `npm run watch` | Build contínuo em modo development |
| `npm run api:sync` | Sincroniza `./openapi/openapi.yaml` e regenera `./src/app/core/api/schema.d.ts` |
| `npm run api:types` | Regenera `./src/app/core/api/schema.d.ts` a partir do `./openapi/openapi.yaml` local |
| `npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json` | Checagem estrita de tipos TypeScript (app + testes) |
| `npx prettier --check "src/**/*.{ts,html,scss}"` | Verifica a formatação Prettier dos arquivos |
| `npm test -- --watch=false` | Executa toda a suíte unitária Vitest (`52` arquivos / `234` testes) |
| `npm run build` | Compila o bundle estático de produção em `dist/kitmanager-web/browser/` |

---

## 6. Testando Localmente os Fluxos Principais

1. **Painel da Equipe (`ADMIN` / `MANAGER` / `VIEWER`):**
   - Acesse `http://localhost:4200/register` (ou `/login`) com o backend Go ativo em `:8080`.
   - Navegue por `/dashboard`, `/properties`, `/tenants`, `/leases`, `/signatures`, `/billing/invoices`, `/reports/*` e `/settings/*`.
2. **Portal do Inquilino Isolado (`/portal/*`):**
   - Como `ADMIN` em `/tenants`, provisione o acesso ao portal para um inquilino (copie a senha temporária exibida uma única vez).
   - Em uma aba anônima (ou na mesma sessão, já que os cookies são isolados), acesse `http://localhost:4200/portal/login`, conclua a troca obrigatória de senha em `/portal/change-password` e teste `/portal/home`, `/portal/invoices`, `/portal/leases`, `/portal/signatures` e `/portal/maintenance`.
3. **Assinatura Eletrônica via Link Público (`/sign/:token`):**
   - No Painel Staff (`/signatures` ou em `/leases`), crie um envelope e copie o `public_sign_url` exibido no modal de exibição única (ajuste o host para `http://localhost:4200/sign/<token>` se o backend estiver configurado com outro `SIGNATURE_PUBLIC_BASE_URL`).
   - Com o backend rodando em modo local (`WHATSAPP_PROVIDER=log`), clique em **"Enviar código via WhatsApp"** e leia o código OTP de 6 dígitos impresso nos logs do backend para finalizar a assinatura.
4. **Verificador Público de Autenticidade (`/verify` e `/verify/:hash`):**
   - Acesse `http://localhost:4200/verify` (ou clique no link de verificação após selar um envelope).
   - Arraste o PDF baixado na área de verificação local: o navegador calcula o hash SHA-256 via `Web Crypto API` sem fazer upload do arquivo e consulta apenas `GET /api/v1/signatures/verify/{hash}`.

---

## 7. Troubleshooting Comum

| Sintoma | Causa Provável | Solução |
| :--- | :--- | :--- |
| **Loop de redirecionamento para `/login` ou `/portal/login` em dev** | Frontend acessado fora de `http://localhost:4200` ou backend parado em `:8080` | Garanta que o backend responda em `http://localhost:8080/healthz` e acesse a UI sempre via `http://localhost:4200` (proxy `same-origin`). |
| **Erro `400 Bad Request` (`unknown field`) em POST/PUT/PATCH** | Payload enviando propriedade não declarada no OpenAPI (backend usa `DisallowUnknownFields`) | Rode `npm run api:sync`, verifique o schema em `schema.d.ts` e remova/sanitize qualquer campo extra antes de enviar. |
| **Erro `422 Unprocessable Entity` ao deixar e-mail opcional vazio** | Envio de `email: ""` no JSON | Remova a chave `email` do objeto quando o campo estiver vazio ou só com espaços (veja [`signature-payload.util.ts`](../src/app/core/signatures/signature-payload.util.ts)). |
| **Erro `429 Too Many Requests` no Portal ou em Assinaturas** | Limite de taxa por conta/IP ou cooldown de 60s do OTP WhatsApp | Aguarde o tempo indicado em `Retry-After` (a UI nunca faz retry automático). Se ocorrer imediatamente ao abrir uma tela, verifique se algum `effect()` ou getter está disparando requisições em loop. |
| **Tipos TypeScript desatualizados após pull do backend** | `./openapi/openapi.yaml` e `schema.d.ts` desatualizados | Execute `npm run api:sync` e valide com `npx tsc --noEmit -p tsconfig.app.json`. |
| **Erro de cálculo SHA-256 local no `/verify`** | `crypto.subtle` indisponível em contexto HTTP não seguro (ex.: IP LAN sem HTTPS) | Use `http://localhost:4200` em desenvolvimento ou HTTPS em produção (Web Crypto exige contexto seguro). |
