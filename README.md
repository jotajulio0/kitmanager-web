# KitnetManager Web

Frontend open-source SPA em **Angular 22 + PrimeNG 21** para o **KitnetManager** — plataforma SaaS multi-tenant para gestão de kitnets, imóveis residenciais e pequenas propriedades no Brasil, integrada via contrato **OpenAPI 3.0** ao backend Go.

---

## Funcionalidades (Fases 1 a 5 Parte 2)

- **Fase 1 — Core MVP:** Autenticação Staff (JWT em memória + cookie `HttpOnly` com Refresh Token Lock), RBAC (`ADMIN`/`MANAGER`/`VIEWER`), dashboard com gráficos e alertas, imóveis/unidades (ViaCEP + anexos), inquilinos com anonimização LGPD, contratos com minuta PDF, faturas em centavos inteiros (`int64`) com baixa idempotente e recibo PDF, despesas e chamados de manutenção.
- **Fase 2 — Pagamentos Multi-tenant:** Configuração `ADMIN` de **Asaas API v3** e **Mercado Pago (OAuth 2.0 + PKCE)**, emissão de cobranças Pix (QR Code validado + Copia e Cola) e Boleto diretamente nas faturas.
- **Fase 4 (Parte 1) — Portal do Inquilino Isolado (`/portal/*`):** Sessão estruturalmente separada (`TENANT_PORTAL`), troca obrigatória de senha temporária, resumo inicial, contrato PDF, faturas + 2ª via Pix/Boleto + recibos, preferências de WhatsApp e chamados com anexos.
- **Fase 4 (Parte 2) — Notificações via WhatsApp:** Preferências de lembretes/alertas (`ADMIN`), cota mensal, envio de teste e histórico auditável (`/notifications`) com máscaras LGPD e suporte aos eventos de assinatura eletrônica.
- **Fase 5 (Parte 1) — Inteligência Financeira & IRPF:** Reajuste anual IPCA/IGP-M/Fixo com guarda antideflação e **Termo Aditivo PDF**, índices BCB SGS, fluxo de caixa, rentabilidade/ROI, aging de inadimplência, demonstrativo financeiro e **IRPF / Carnê-Leão** (JSON, PDF e CSV).
- **Fase 5 (Parte 2) — Assinatura Eletrônica Nativa Avançada:** Gestão pela equipe (`/signatures`, `/signatures/:id`), wizard para contratos/aditivos/vistorias com links públicos de exibição única, assinatura no Portal (`/portal/signatures`), link público não autenticado (`/sign/:token`) com **OTP exclusivo via WhatsApp** e verificador público (`/verify`, `/verify/:hash`) com cálculo **SHA-256 local no navegador** (zero upload de PDF).

---

## Stack Tecnológica

| Camada | Tecnologia (verificada em [`package.json`](./package.json)) |
| :--- | :--- |
| **Framework & Reatividade** | Angular `^22.3.0` (Standalone, `OnPush`, Signals, SPA estática sem SSR) · RxJS `~7.8.0` |
| **Linguagem & Tipagem** | TypeScript `~6.0.2` (`strict` + `strictTemplates`) |
| **UI & Design System** | PrimeNG `21.1.10` · `@primeng/themes` `21.0.4` (Aura preset) · `primeicons` `7.0.0` · `chart.js` `^4.6.2` · SCSS modular semântico (zero Tailwind/Bootstrap) |
| **Contrato OpenAPI** | `openapi-typescript` `^7.13.0` (`scripts/sync-openapi.mjs` → `openapi/openapi.yaml` → `src/app/core/api/schema.d.ts`) |
| **Testes & Formatação** | Vitest `^5.0.0` + `jsdom` `^31.0.0` (`@angular/build:unit-test`) · Prettier `^3.8.1` |

---

## Quickstart Local

Pré-requisitos: **Node.js 22+**, **npm 10+** e o backend Go do KitnetManager em execução em `http://localhost:8080`.

```bash
# 1. Instale as dependências
npm install

# 2. (Opcional) Sincronize o OpenAPI do backend irmão e gere os tipos TypeScript
npm run api:sync

# 3. Inicie o servidor de desenvolvimento (proxy.conf.json encaminha /api e /healthz para :8080)
npm start
```

Acesse `http://localhost:4200` (Staff), `http://localhost:4200/portal/login` (Portal do Inquilino) ou `http://localhost:4200/verify` (Verificador Público).

> Para deploy estático em produção (VPS Linux + Caddy) e troubleshooting completo, consulte [`docs/SETUP_AND_WORKFLOW.md`](./docs/SETUP_AND_WORKFLOW.md) e [`deploy/Caddyfile.example`](./deploy/Caddyfile.example).

---

## Scripts Essenciais

| Comando | Descrição |
| :--- | :--- |
| `npm start` | Inicia o dev server em `http://localhost:4200` com [`proxy.conf.json`](./proxy.conf.json) |
| `npm run api:sync` | Sincroniza `./openapi/openapi.yaml` e regenera `./src/app/core/api/schema.d.ts` |
| `npm run api:types` | Regenera `./src/app/core/api/schema.d.ts` a partir do `./openapi/openapi.yaml` local |
| `npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json` | Checagem estrita de tipos TypeScript (aplicação + testes) |
| `npm test -- --watch=false` | Executa toda a suíte de testes unitários com Vitest |
| `npm run build` | Gera o bundle estático de produção em `dist/kitmanager-web/browser/` |

---

## Mapa da Documentação

| Documento | Idioma | Conteúdo |
| :--- | :---: | :--- |
| [`docs/PROJECT.md`](./docs/PROJECT.md) | `pt-BR` | Escopo do produto, perfis de acesso (Staff RBAC, Portal e Público) e telas de todas as fases |
| [`docs/SETUP_AND_WORKFLOW.md`](./docs/SETUP_AND_WORKFLOW.md) | `pt-BR` | Setup local, proxy `same-origin`, sincronização OpenAPI, testes locais e troubleshooting |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | `en` | Arquitetura Angular, árvore de rotas, isolamento de sessão/interceptors, estado e módulos |
| [`AGENTS.md`](./AGENTS.md) | `en` | Manual operacional para agentes de IA, 10 invariantes obrigatórios, workflow e *Known Gotchas* |
| [`docs/SECURITY_CHECKLIST.md`](./docs/SECURITY_CHECKLIST.md) | `en` | Checklist executável de segurança, isolamento auth, XSS/Blob, anti-loop, rate limit e LGPD |
| [`docs/TESTING_GUIDE.md`](./docs/TESTING_GUIDE.md) | `en` | Comandos obrigatórios de verificação, camadas de teste e matriz de cobertura por módulo |
| [`FRONTEND_ARCHITECTURE.md`](./FRONTEND_ARCHITECTURE.md) | `en` | Regras de design system PrimeNG (`kitmanager.preset.ts`) e tokens SCSS semânticos |

---

## Licença

Distribuído sob a licença MIT. Veja [`LICENSE`](./LICENSE).
