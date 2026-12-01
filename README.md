# KitnetManager Web

Frontend open-source em **Angular + PrimeNG** para o **KitnetManager** — SaaS multi-tenant de gestão de imóveis, unidades (casas, apartamentos, salas comerciais e kitnets), inquilinos, contratos, faturas com Pix/Boleto via Asaas, despesas e manutenção.

---

## Arquitetura & Design System

- **Angular 22** (Standalone Components, Signals, `ChangeDetectionStrategy.OnPush`, SPA estática sem SSR, todas as rotas sob `features/*` com lazy loading).
- **Zero Tailwind / PrimeFlex / Bootstrap:** Toda a estilização vem exclusivamente dos **PrimeNG Design Tokens** + **SCSS semântico e modular**.
- **Fonte única de verdade de componentes (`src/app/core/theme/kitmanager.preset.ts`):**
  - Estende `@primeng/themes/aura` via `definePreset` com a estética **Crisp White / Aura Noir Light** (`#f8fafc` canvas, superfícies `#ffffff`, bordas sutis `1px solid #e2e8f0`, botões primários charcoal `#18181b`, paginação ativa circular escura).
  - Para ajustar globalmente raio de borda, padding, tipografia ou cores de `button`, `card`, `datatable`, `paginator`, `inputtext`, `select`, `datepicker`, `dialog`, `drawer`, `tabs`, `accordion`, `tag`, `toast` ou `menu`, edite **apenas** [`src/app/core/theme/kitmanager.preset.ts`](src/app/core/theme/kitmanager.preset.ts).
- **Preparação para Modo Escuro (`Dark Mode`):**
  - O `providePrimeNG` em [`src/app/app.config.ts`](src/app/app.config.ts) já está configurado com `darkModeSelector: '.km-dark'`.
  - As variáveis CSS semânticas (`--km-*`) e os tokens de gráfico (`--km-chart-*`) estão em [`src/styles/_tokens.scss`](src/styles/_tokens.scss) com o bloco `.km-dark` pré-estruturado — basta ativar a classe `.km-dark` no `<html>` sem refatorar componentes.
- **Segurança & Finanças:**
  - `access_token` mantido **exclusivamente em memória** (nunca em `localStorage`/`sessionStorage`), com restauração silenciosa no boot via cookie `HttpOnly` e **Refresh Token Lock** single-flight contra revogação por Reuse Detection.
  - Matemática financeira 100% em **centavos inteiros** (`parseBrlInputToCents` / `formatCentsToBrl`), eliminando erros de ponto flutuante.
  - Baixa manual de faturas protegida por `Idempotency-Key` (`crypto.randomUUID()`) persistente entre retentativas.

Consulte [`FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md) para todas as diretrizes técnicas.

---

## Sincronização do Contrato OpenAPI

O frontend deriva todos os tipos de endpoints, DTOs e enums diretamente do contrato OpenAPI 3.0 do backend:

```bash
# Copia o openapi.yaml do backend irmão (ou usa ./openapi/openapi.yaml) e regenera os tipos
npm run api:sync

# Apontando explicitamente para outro caminho de especificação
OPENAPI_SOURCE=/caminho/para/openapi.yaml npm run api:sync

# Regenera apenas src/app/core/api/schema.d.ts a partir do ./openapi/openapi.yaml local
npm run api:types
```

---

## Como Rodar Localmente com o Backend Go

### Pré-requisitos
- **Node.js 22+** e **npm 10+**
- Backend Go do KitnetManager executando em `http://localhost:8080`

### Passo a passo
1. Instale as dependências:
   ```bash
   npm install
   ```
2. Inicie o servidor de desenvolvimento (o arquivo [`proxy.conf.json`](proxy.conf.json) encaminha automaticamente `/api/*` e `/healthz` para `http://localhost:8080` em `same-origin`, permitindo cookies `HttpOnly` em `http://localhost:4200`):
   ```bash
   npm start
   ```
3. Acesse `http://localhost:4200`.

---

## Scripts Disponíveis

| Script | Descrição |
| --- | --- |
| `npm start` | Inicia o dev server em `http://localhost:4200` com `proxy.conf.json` |
| `npm run build` | Gera o bundle estático de produção em `dist/kitmanager-web/browser` |
| `npm test -- --watch=false` | Executa a suíte completa de testes unitários com Vitest |
| `npm run api:sync` | Sincroniza `./openapi/openapi.yaml` e regenera `./src/app/core/api/schema.d.ts` |
| `npm run api:types` | Regenera `./src/app/core/api/schema.d.ts` a partir do spec local |

---

## Deploy Estático em Produção (VPS Linux + Caddy)

O build gera apenas arquivos estáticos — **zero consumo de RAM com Node.js em produção**:

1. Gere o build de produção:
   ```bash
   npm run build -- --configuration=production
   ```
2. Copie o conteúdo de `dist/kitmanager-web/browser/` para `/var/www/kitmanager-web/` na VPS.
3. Use o modelo [`deploy/Caddyfile.example`](deploy/Caddyfile.example) em `/etc/caddy/Caddyfile`:
   - Serve os assets estáticos com `encode zstd gzip`, cache imutável para chunks com hash e fallback SPA `try_files {path} /index.html`.
   - Faz reverse-proxy de `/api/*` e `/healthz` para `127.0.0.1:8080` no mesmo domínio com HTTPS automático, mantendo cookies `HttpOnly; Secure; SameSite=Strict` íntegros.

---

## Licença

Distribuído sob a licença MIT. Veja [`LICENSE`](LICENSE).
