# KitnetManager Web

Frontend open-source em **Angular + PrimeNG** para o **KitnetManager** — SaaS multi-tenant de gestão de kitnets, unidades, inquilinos, contratos e financeiro.

## Visão Geral da Stack

- **Angular 22** (Standalone Components, Signals, `ChangeDetectionStrategy.OnPush`, SPA estática sem SSR)
- **PrimeNG + `@primeng/themes` (Aura Noir Light)** com Design System centralizado em [`src/app/core/theme/kitmanager.preset.ts`](src/app/core/theme/kitmanager.preset.ts)
- **SCSS semântico e modular** em [`src/styles/`](src/styles/) (**sem Tailwind CSS, PrimeFlex ou Bootstrap**)
- **Chart.js** para gráficos financeiros e de ocupação
- **OpenAPI 3.0 Contract-First** com geração automática de tipos TypeScript via `openapi-typescript`
- **Localização `pt-BR`** configurada globalmente no Angular e no PrimeNG

Consulte [`FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md) para todas as diretrizes e regras de arquitetura.

## Pré-requisitos

- **Node.js** 22+
- **npm** 10+
- Backend do KitnetManager rodando em `http://localhost:8080` (opcional para build estático)

## Como Rodar Localmente

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Sincronize o contrato OpenAPI e gere os tipos TypeScript (opcional caso já esteja atualizado):
   ```bash
   npm run api:sync
   ```
   Para apontar para um arquivo `openapi.yaml` em outro caminho:
   ```bash
   OPENAPI_SOURCE=/caminho/para/openapi.yaml npm run api:sync
   ```

3. Inicie o servidor de desenvolvimento (com proxy automático de `/api` e `/healthz` para `http://localhost:8080`):
   ```bash
   npm start
   ```
   Acesse `http://localhost:4200`.

## Scripts Disponíveis

| Script | Descrição |
| --- | --- |
| `npm start` | Inicia o dev server com `proxy.conf.json` ativo |
| `npm run build` | Gera o build estático de produção em `dist/kitmanager-web/browser` |
| `npm run watch` | Compila continuamente em modo de desenvolvimento |
| `npm test` | Executa a suíte de testes unitários com Vitest |
| `npm run api:sync` | Copia o `openapi.yaml` do backend (ou usa o local) e regenera `src/app/core/api/schema.d.ts` |
| `npm run api:types` | Regenera `src/app/core/api/schema.d.ts` a partir de `./openapi/openapi.yaml` |

## Estrutura Inicial

```text
├── openapi/openapi.yaml                  # Snapshot do contrato OpenAPI 3.0
├── scripts/sync-openapi.mjs              # Sincronização OpenAPI -> TypeScript
├── proxy.conf.json                       # Proxy local para cookies HttpOnly same-origin
├── src/
│   ├── app/
│   │   ├── app.config.ts                 # Providers globais (pt-BR, PrimeNG, HttpClient, Router)
│   │   └── core/
│   │       ├── api/schema.d.ts           # Tipos gerados automaticamente do OpenAPI
│   │       └── theme/
│   │           ├── kitmanager.preset.ts  # Fonte única de verdade dos Design Tokens PrimeNG
│   │           └── primeng-pt-br.ts      # Traduções pt-BR do PrimeNG
│   └── styles/
│       ├── _tokens.scss                  # CSS custom properties (--km-*) e tokens de status
│       ├── _typography.scss              # Tipografia Inter, escala e .km-numeric (tabular-nums)
│       ├── _layout.scss                  # Primitivas de layout responsivo (.km-page, .km-card, etc.)
│       └── _badges.scss                  # Status pills pastel (.km-pill--*)
└── FRONTEND_ARCHITECTURE.md              # Regras rígidas de arquitetura frontend
```

## Licença

Distribuído sob a licença MIT. Veja [`LICENSE`](LICENSE) para mais detalhes.
