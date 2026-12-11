# KitnetManager Web

Frontend SPA em **Angular 22 + PrimeNG 21** para o **KitnetManager** — plataforma SaaS multi-tenant para gestão de kitnets, imóveis residenciais e pequenas propriedades no Brasil, integrada via contrato **OpenAPI 3.0** ao backend Go (`kitmanager`).

---

## Principais Funcionalidades

- **Core Imobiliário & Financeiro:** Login/cadastro com CPF ou CNPJ (teste grátis de 14 dias), sessão via JWT em memória + cookie `HttpOnly; SameSite=Strict`, RBAC (`ADMIN`/`MANAGER`/`VIEWER`), dashboard com onboarding guiado, gráficos e alertas, imóveis/unidades (ViaCEP, status `Aviso prévio` e anexos), inquilinos PF/PJ + fiador + anonimização LGPD, contratos (IPTU, INPC e cláusulas rápidas), faturas manuais (`"Já recebi"`), acordos de dívida, despesas, manutenção e perfil comercial com logotipo nos PDFs.
- **Assinaturas SaaS & Paywall (`/settings/plan`):** Banner de trial de 14 dias, bloqueio visual (*blur*) nos módulos pagos quando sem assinatura ativa e checkout recorrente PCI-safe com **MercadoPago.js v2** (4 planos: `STARTER`, `PRO`, `GROWTH` e `ENTERPRISE`).
- **Pagamentos de Inquilinos (`/settings/payments`):** Configuração `ADMIN` de **Asaas API v3** ou **Mercado Pago (OAuth 2.0 + PKCE)** e emissão de Pix (QR Code + Copia e Cola) e Boleto nas faturas.
- **Portal do Inquilino Isolado (`/portal/*`):** Sessão separada (`TENANT_PORTAL`), troca de senha temporária, contrato PDF, faturas + 2ª via Pix/Boleto + recibos, assinaturas eletrônicas, WhatsApp e chamados.
- **WhatsApp & Relatórios (`/notifications`, `/reports/*`):** Preferências/cota de WhatsApp, histórico auditável, reajuste anual IPCA/IGP-M/INPC com Termo Aditivo PDF, fluxo de caixa, **Projeções Financeiras (12 meses)**, rentabilidade/ROI, inadimplência, IRPF/Carnê-Leão e importador CSV de carteira.
- **Assinatura Eletrônica Nativa (`/signatures`, `/sign/:token`, `/verify`):** Fluxo completo com OTP WhatsApp, bloqueio automático de re-assinatura para documentos já assinados e verificador público por hash SHA-256 calculado 100% no navegador.

---

## Stack Principal

| Camada | Tecnologia |
| :--- | :--- |
| **Framework & Tipagem** | Angular 22 (Standalone, `OnPush`, Signals, SPA estática) · TypeScript 6 (`strict`) |
| **UI & Gráficos** | PrimeNG 21 (Aura preset) · `primeicons` · Chart.js · SCSS modular (sem Tailwind) |
| **Contrato & Testes** | `openapi-typescript` (`npm run api:sync`) · Vitest 5 (`jsdom`) · Node `test` |

---

## Como Rodar Localmente

Pré-requisitos: **Node.js 24 LTS** (ou `22.22+`), **npm 10+** e a API Go rodando em `http://localhost:8080`.

```bash
# 1. Instale as dependências
npm install

# 2. (Opcional) Sincronize o OpenAPI do backend e gere os tipos TypeScript
npm run api:sync

# 3. Suba o dev server em http://localhost:4200 (proxy.conf.json encaminha /api e /healthz)
npm start
```

---

## Comandos Essenciais

| Comando | Descrição |
| :--- | :--- |
| `npm start` | Dev server em `http://localhost:4200` com proxy local para `:8080` |
| `npm run api:sync` | Copia `openapi.yaml` do backend e regenera `src/app/core/api/schema.d.ts` |
| `npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json` | Checagem estrita de tipos (app + testes) |
| `npm test -- --watch=false` | Suíte completa de testes unitários (Vitest) |
| `npm run build` | Bundle estático de produção em `dist/kitmanager-web/browser/` |
| `API_UPSTREAM_URL=https://<API> npm run build:netlify` | Build de produção + `_redirects` e `_headers` prontos para upload na Netlify |

---

## Mapa da Documentação

| Documento | Para que serve |
| :--- | :--- |
| [`docs/SETUP_AND_WORKFLOW.md`](./docs/SETUP_AND_WORKFLOW.md) | Setup local, sincronização OpenAPI, **comparativo de opções de deploy** e troubleshooting |
| [`docs/DEPLOY_NETLIFY.md`](./docs/DEPLOY_NETLIFY.md) | **Deploy rápido na Netlify** (upload manual `dist/kitmanager-web/browser` ou GitHub CI) |
| [`docs/PROJECT.md`](./docs/PROJECT.md) | Mapa de telas, perfis de acesso (Staff RBAC, Portal e Público) e fases concluídas |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Arquitetura Angular, rotas, interceptors e isolamento de sessões |
| [`docs/SECURITY_CHECKLIST.md`](./docs/SECURITY_CHECKLIST.md) | Checklist executável de segurança frontend, XSS/Blob, cookies e LGPD |
| [`docs/TESTING_GUIDE.md`](./docs/TESTING_GUIDE.md) | Padrões e comandos da suíte de testes |

---

## Licença

Distribuído sob a licença MIT. Veja [`LICENSE`](./LICENSE).
