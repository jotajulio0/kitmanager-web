# Frontend Architecture — KitnetManager Web

This document defines the non-negotiable architectural standards for `kitmanager-web`, the open-source Angular + PrimeNG frontend for **KitnetManager** (Multi-tenant Kitnet & Property Management SaaS).

---

## 1. Core Stack & Deployment Model

- **Framework & Toolchain:** Angular 22 (Standalone Components only — **zero `NgModule`**), TypeScript 6, Node.js 24 LTS, Vitest 5 (`jsdom`).
- **Rendering:** Pure Static SPA (**SSR disabled**), compiled to static assets (`dist/kitmanager-web/browser/`) for deployment via Docker/Caddy (`Dockerfile`, `deploy/Caddyfile.vertra`) or Netlify (`netlify.toml`, `scripts/generate-netlify-redirects.mjs`) with zero Node.js runtime RAM overhead.
- **UI Library:** PrimeNG 21 (`primeng`, `@primeng/themes`, `primeicons`) + `chart.js` for financial, occupancy, and 12-month projection charts.
- **TypeScript Strictness:** `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, and `strictTemplates` enabled globally.
- **Locale:** `pt-BR` registered globally (`LOCALE_ID = 'pt-BR'`) alongside full PrimeNG Portuguese translations (`src/app/core/theme/primeng-pt-br.ts`).

---

## 2. Strict Styling Rules (ZERO Utility Frameworks)

- **STRICT PROHIBITION:** Do **not** install or use Tailwind CSS, PrimeFlex, Bootstrap, or any utility-first CSS framework.
- **Single Source of Truth for PrimeNG (`src/app/core/theme/kitmanager.preset.ts`):**
  - Extends `@primeng/themes/aura` via `definePreset`.
  - Aesthetic: **Crisp White / Aura Noir Light** (`#f8fafc` canvas, `#ffffff` flat surfaces, `1px solid #e2e8f0` borders, charcoal `#18181b` primary actions, white outlined secondary actions, circular dark active pagination).
  - Global component overrides (`button`, `card`, `datatable`, `paginator`, `inputtext`, `select`, `datepicker`, `dialog`, `drawer`, `tabs`, `accordion`, `tag`, `toast`, `menu`) live **exclusively** in `kitmanager.preset.ts`. Avoid scattering `::ng-deep` overrides inside feature components.
  - Dark mode is pre-wired via `darkModeSelector: '.km-dark'` in `app.config.ts` and prepared in `src/styles/_tokens.scss`.
- **Modular Semantic SCSS (`src/styles/`):**
  - `_tokens.scss`: Semantic `:root` CSS custom properties (`--km-*`) and pastel status tokens.
  - `_typography.scss`: `Inter` font stack, heading scale (`.km-page-title`, `.km-page-subtitle`, `.km-section-title`, `.km-kpi-value`), and `.km-numeric` (`font-variant-numeric: tabular-nums`) for aligned BRL figures.
  - `_layout.scss`: Responsive layout primitives (`.km-page`, `.km-page-header`, `.km-kpi-grid`, `.km-card`, `.km-split-pane`, `.km-divider`, `.km-form-grid`, `.km-actions-row`).
  - `_badges.scss`: Semantic pastel status pills (`.km-pill`, `.km-pill--success`, `.km-pill--info`, `.km-pill--warning`, `.km-pill--danger`, `.km-pill--neutral`).

---

## 3. Angular Component & State Architecture

- **Standalone + OnPush Everywhere:** Every component must be standalone and declare `changeDetection: ChangeDetectionStrategy.OnPush`.
- **Signals-First State:** Prefer `signal()`, `computed()`, `input()`, `output()`, and `effect()` over manual RxJS `BehaviorSubject` chains for UI state. Use RxJS where streams genuinely shine (HTTP pipelines, interceptors, debounced search).
- **Control Flow & Injection:** Always use Angular's built-in control flow (`@if`, `@for`, `@switch`, `@defer`) and `inject()` rather than constructor injection or legacy `*ngIf`/`*ngFor` directives.
- **Feature Boundaries:**
  - `src/app/core/` — App-wide singletons: API contract types, HTTP interceptors, auth/session stores (`AuthStore`, `PortalAuthStore`), `SubscriptionStore`, signature API services, theme preset, locale config.
  - `src/app/shared/` — Pure, reusable UI components (`KmPaywallGateComponent`, `SignatureSigningFormComponent`, `KmKpiCardComponent`, `KmStatusPillComponent`, etc.), pipes (BRL cents, CPF/CNPJ, phone), and directives (`*kmHasRole`, `BrlMoneyInputDirective`) with no feature coupling.
  - `src/app/features/` — Lazy-loaded domain routes (`auth`, `dashboard`, `properties`, `tenants`, `leases`, `billing`, `maintenance`, `notifications`, `reports`, `settings`, `signatures`, `portal`, `public-signatures`).

---

## 4. Zero-Float Financial Arithmetic (Integer Cents Only)

- **Never use IEEE-754 floating-point math for money.**
- Every monetary value exchanged with the backend API is represented as **integer cents** (e.g., `125050` = `R$ 1.250,50`).
- Perform all additions, subtractions, pro-rata calculations, and comparisons in integer cents (`number` safe up to `±9e15` cents, or `BigInt` if ever needed), converting to formatted BRL strings (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`) **only at the presentation layer** (pipes / chart tooltips).
- Always pair monetary table cells and KPI cards with `.km-numeric` so decimal columns align cleanly.

---

## 5. OpenAPI 3.0 Contract-First Workflow

- The backend OpenAPI 3.0 specification is the single source of truth for endpoints, DTOs, query params, and enums.
- **Sync & Type Generation:**
  ```bash
  npm run api:sync
  ```
  - `scripts/sync-openapi.mjs` resolves the backend spec in priority order:
    1. `OPENAPI_SOURCE` environment variable
    2. `../kitmanager/docs/openapi.yaml`
    3. `../kitnets/docs/openapi.yaml`
    4. Committed fallback `./openapi/openapi.yaml`
  - Copies the resolved spec to `./openapi/openapi.yaml` and runs `openapi-typescript` to regenerate `./src/app/core/api/schema.d.ts`.
- Never manually hand-edit `src/app/core/api/schema.d.ts`. Always type API clients directly against `paths` and `components['schemas']` from `schema.d.ts`.

---

## 6. Same-Origin Proxy & Auth Cookies

- **Development:** `proxy.conf.json` proxies `/api` and `/healthz` to `http://localhost:8080` with `changeOrigin: false` and `secure: false`. Running `npm start` serves the SPA on `http://localhost:4200`, allowing `HttpOnly` refresh cookies issued by the backend to work seamlessly as same-origin requests without CORS hacks.
- **Production:** Both Caddy (`deploy/Caddyfile.vertra` / `deploy/Caddyfile.example`) and Netlify (`scripts/generate-netlify-redirects.mjs`) reverse-proxy `/api/*` and `/healthz` to `API_UPSTREAM_URL` on the exact same origin while attaching strict security headers and CSP, preserving `HttpOnly; Secure; SameSite=Strict` cookies.
