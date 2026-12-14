# AGENTS.md — KitnetManager Frontend AI Engineering Guide

This file is the primary operating manual for any AI coding agent or engineer working on the **KitnetManager** Angular frontend (`kitmanager-web`). Read this file **before** planning, editing, or reviewing code.

---

## 1. Repository Overview

- **Product:** Multi-tenant SaaS web application for Brazilian kitnet and residential rental management with **3 structurally isolated user areas**:
  1. **Staff Admin Panel (`ADMIN`, `MANAGER`, `VIEWER`):** Dashboard KPIs, alerts, guided onboarding & CSV portfolio importer (`ImportPortfolioDialogComponent`), properties & units (ViaCEP, `NOTICE_PERIOD` status, attachments), tenants (PF/PJ CPF/CNPJ, guarantor, LGPD anonymization), leases + contract PDF + preset clauses + IPTU + annual IPCA/IGP-M/INPC readjustments + amendment PDF, automated & manual billing (`"Já recebi"`, idempotent settlement, receipts, debt agreements), expenses, multi-provider payment gateways (**Asaas API v3** and **Mercado Pago OAuth 2.0 + PKCE**), SaaS subscriptions & paywall (**14-day free trial**, `SubscriptionStore`, `KmPaywallGateComponent`, **MercadoPago.js v2** PCI-safe recurring checkout with input auto-formatting at `/settings/plan`), company profile & brand logo (`/settings/company`), WhatsApp notification settings & delivery audit history, maintenance tickets, Financial Intelligence & **12-month Cashflow Projections** (`/reports/projections`) + **IRPF / Carnê-Leão** reports (JSON/PDF/CSV), economic indices sync (BCB SGS), team/RBAC management, and **Native Advanced Electronic Signatures** (with UI re-signing guard).
  2. **Isolated Tenant Portal (`/portal/*`):** Structurally separate tenant authentication (`TENANT_PORTAL` JWT + dedicated `HttpOnly` refresh cookie), mandatory first-password change guard, home dashboard & pending-signature banner, active contract + PDF download, invoices + 2ª via Pix/Boleto + paid receipts, self-service WhatsApp opt-in/opt-out preferences, maintenance tickets with photo/PDF attachments, and in-portal electronic signature signing via WhatsApp OTP.
  3. **Unauthenticated Public Pages (`/sign/:token`, `/verify`, `/verify/:hash`):** Public electronic signature signing via 256-bit link token + CPF + WhatsApp OTP, and public SHA-256 document authenticity verification — including **100% browser-local PDF SHA-256 hashing** (`window.crypto.subtle.digest`) without uploading user PDFs.
- **Stack (verified from [`package.json`](./package.json)):**
  - **Framework:** Angular `^22.3.0` (Standalone Components only, zero `NgModule`, `ChangeDetectionStrategy.OnPush`, Signals-first state, static SPA without SSR, lazy-loaded routes).
  - **Language & Compiler:** TypeScript `~6.0.2` (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `strictTemplates`) · RxJS `~7.8.0`.
  - **UI & Styling:** PrimeNG `21.1.10` · `@primeng/themes` `21.0.4` (Aura preset customized in [`src/app/core/theme/kitmanager.preset.ts`](./src/app/core/theme/kitmanager.preset.ts)) · `primeicons` `7.0.0` · `chart.js` `^4.6.2` · modular semantic SCSS ([`src/styles/`](./src/styles/)). **Strict prohibition:** zero Tailwind CSS, PrimeFlex, or Bootstrap.
  - **OpenAPI Codegen:** `openapi-typescript` `^7.13.0` via [`scripts/sync-openapi.mjs`](./scripts/sync-openapi.mjs) (`openapi/openapi.yaml` → `src/app/core/api/schema.d.ts`).
  - **Runtime & Build Toolchain:** Node.js **24 LTS** (pinned in [`netlify.toml`](./netlify.toml) and [`Dockerfile`](./Dockerfile)) · npm 10+.
  - **Testing & Formatting:** Vitest `^5.0.0` + `jsdom` `^31.0.0` via `@angular/build:unit-test` · Node built-in `node --test` for deployment scripts ([`scripts/generate-netlify-redirects.spec.mjs`](./scripts/generate-netlify-redirects.spec.mjs)) · Prettier `^3.8.1` ([`.prettierrc`](./.prettierrc)).
- **Language Policy:**
  - All code, filenames, TypeScript types, tests, comments, AI engineering docs (`AGENTS.md`, `CLAUDE.md`, `ARCHITECTURE.md`, `docs/SECURITY_CHECKLIST.md`, `docs/TESTING_GUIDE.md`), and git commits MUST be in **English**.
  - All user-facing UI labels, badges, validation messages, masks, legal consent copy, error banners, and product/onboarding docs (`README.md`, `docs/PROJECT.md`, `docs/SETUP_AND_WORKFLOW.md`) MUST be in **Brazilian Portuguese (`pt-BR`)**.

---

## 2. Documentation Map (Single Source of Truth)

Do not guess conventions — consult the exact source file before modifying a subsystem:

| Need | Read First |
| :--- | :--- |
| Module layout, routing tree, interceptors, guards, state/signal patterns, OpenAPI pipeline | [`ARCHITECTURE.md`](./ARCHITECTURE.md) |
| Product scope, RBAC/Portal/Public flows, and complete module/screen roadmap (Phases 1–6) | [`docs/PROJECT.md`](./docs/PROJECT.md) |
| Local setup, `proxy.conf.json`, OpenAPI sync & codegen workflow, build/test commands, troubleshooting | [`docs/SETUP_AND_WORKFLOW.md`](./docs/SETUP_AND_WORKFLOW.md) |
| Security, auth isolation, XSS/Blob safety, LGPD, anti-loop, rate limits, and public token hygiene checklist | [`docs/SECURITY_CHECKLIST.md`](./docs/SECURITY_CHECKLIST.md) |
| Verification commands, anti-loop & interceptor test standards, and feature test matrix | [`docs/TESTING_GUIDE.md`](./docs/TESTING_GUIDE.md) |
| Concise overview, verified stack table, quickstart, essential npm scripts, and documentation map | [`README.md`](./README.md) |
| Canonical local OpenAPI 3.0 contract synced from the backend repository | [`openapi/openapi.yaml`](./openapi/openapi.yaml) |
| Original design-system & styling constraints (Crisp White / Aura Noir preset & semantic SCSS tokens) | [`FRONTEND_ARCHITECTURE.md`](./FRONTEND_ARCHITECTURE.md) |

---

## 3. Non-Negotiable Engineering Invariants

1. **Strict Auth & Route Isolation (Zero Cross-Session Leakage):**
   - Staff routes (`/dashboard`, `/properties`, `/tenants`, `/leases`, `/signatures`, `/billing/invoices`, `/expenses`, `/reports/*`, `/maintenance`, `/notifications`, `/settings/*`) MUST ONLY use Staff JWT auth (`AuthStore`, `authInterceptor`, `authGuard`, `roleGuard`).
   - Tenant Portal routes (`/portal/*`) MUST ONLY use Tenant Portal JWT/cookie auth (`PortalAuthStore`, `portalAuthInterceptor`, `portalAuthGuard`, `portalPasswordChangedGuard`) — NEVER Staff JWT.
   - Public routes (`/sign/:token`, `/verify`, `/verify/:hash`) and public API paths (`/api/v1/public/signatures/*`, `/api/v1/signatures/verify/*`) MUST bypass **all** auth interceptors via `SKIP_AUTH_INTERCEPTOR` ([`http-context.tokens.ts`](./src/app/core/api/http-context.tokens.ts)) AND `isPublicSignatureApiPath()` ([`public-endpoint.util.ts`](./src/app/core/api/public-endpoint.util.ts)), set `withCredentials: false`, NEVER attach `Authorization` headers, and NEVER trigger refresh-token flows or redirects to `/login` or `/portal/login` on `401`/`404`/`410`/`429`.
   - `provideAppInitializer` in [`src/app/app.config.ts`](./src/app/app.config.ts) MUST skip session refresh on `/sign*` and `/verify*`.
2. **OpenAPI Single Source of Truth & Strict JSON Payloads:**
   - ALWAYS sync [`openapi/openapi.yaml`](./openapi/openapi.yaml) and regenerate [`src/app/core/api/schema.d.ts`](./src/app/core/api/schema.d.ts) using `npm run api:sync` BEFORE implementing or modifying any API integration. NEVER hand-edit `schema.d.ts`; export domain DTOs from `components['schemas']` and `paths` via [`src/app/core/api/api-types.ts`](./src/app/core/api/api-types.ts) (and re-export in feature model files like [`src/app/core/signatures/signature.models.ts`](./src/app/core/signatures/signature.models.ts)).
   - The Go backend enforces `DisallowUnknownFields` on JSON decoding: NEVER send undocumented JSON keys. Always sanitize request payloads and **omit empty optional fields** (e.g., omit `email` instead of sending `email: ""`) so backend validators never reject them with `422`.
3. **Strict Anti-Loop & Rate-Limit Discipline:**
   - NEVER fire HTTP requests from template getters, impure pipes, or reactive `effect()` blocks that write to signals read by the same `effect()`.
   - Load route-driven detail views strictly once per route param change using `route.paramMap.pipe(map(...), filter(...), distinctUntilChanged(), switchMap(id => api.get(id).pipe(catchError(...))), takeUntilDestroyed(destroyRef))` — always place `catchError` **inside** `switchMap` so one HTTP error never terminates subsequent route navigation.
   - NEVER auto-retry `429 Too Many Requests` in loops; parse `Retry-After` (delta-seconds or HTTP-date) and render clear `pt-BR` wait feedback.
4. **Exact Integer Cents & Brazilian Formatting:**
   - Monetary fields from the API are integer `*_cents` (`int64`) and economic rates are integer `*_micros`.
   - Never use IEEE-754 floating-point math on money. Always parse/format via [`src/app/core/utils/money.util.ts`](./src/app/core/utils/money.util.ts) (`parseBrlInputToCents`, `formatCentsToBrl`), [`CentsToBrlPipe`](./src/app/shared/pipes/cents-to-brl.pipe.ts), [`BrlMoneyInputDirective`](./src/app/shared/directives/brl-money-input.directive.ts), and pair monetary cells with `.km-numeric` (`tabular-nums`).
   - Use strictly ASCII decimal digits (`0-9`) for CPF, CNPJ, phone, CEP, and 6-digit OTP parsers/validators.
5. **Strict RBAC Enforcement in UI & Routes:**
   - Gate `ADMIN`-only routes via `roleGuard(['ADMIN'])` and conditionally render write/mutation controls via `*kmHasRole="['ADMIN', 'MANAGER']"` or `*kmHasRole="['ADMIN']"` ([`has-role.directive.ts`](./src/app/shared/directives/has-role.directive.ts)).
   - `VIEWER` MUST remain strictly read-only (never rendering create/edit/delete/sign/cancel/regenerate/retry-seal/sync controls). `MANAGER` MUST NOT access `ADMIN`-only settings (plan/subscription, company profile/logo, team, payment gateways, WhatsApp settings, portal provisioning, tenant LGPD anonymization, BCB index sync).
6. **Safe DOM, XSS, PCI & PDF Blob Lifecycle:**
   - NEVER use raw `innerHTML` or `DomSanitizer.bypassSecurityTrustHtml` on API or user strings.
   - Restrict `DomSanitizer.bypassSecurityTrustResourceUrl` strictly to locally generated `blob:` URLs for PDF previews, and ALWAYS revoke temporary Object URLs via `URL.revokeObjectURL(...)` using [`ManagedBlobUrl`](./src/app/core/signatures/signature.utils.ts) / `DestroyRef` / [`triggerBlobDownload`](./src/app/core/utils/download.util.ts).
   - Validate external payment/enterprise URLs and Pix QR data URIs via [`src/app/core/utils/payment-security.util.ts`](./src/app/core/utils/payment-security.util.ts) (`https://` only, strict PNG base64).
   - **PCI-DSS Scope Reduction:** SaaS subscription checkout ([`PlanSettingsComponent`](./src/app/features/settings/plan-settings.component.ts)) MUST tokenize credit cards exclusively client-side via **MercadoPago.js v2** (`createCardToken`), send ONLY `card_token_id` to `POST /api/v1/subscription/checkout`, clear raw card/CVV fields on dialog close, and NEVER log or persist PAN/CVV.
7. **LGPD & Secret Hygiene:**
   - Access tokens (`AuthStore`, `PortalAuthStore`) live **exclusively in memory** — NEVER persist JWTs, refresh tokens, public signing tokens (`/sign/:token`), raw CPFs, phones, or OTP codes to `localStorage`/`sessionStorage` or log them to `console.*`.
   - Respect one-time `public_sign_url` display UX immediately after envelope creation (`201`) and signer link regeneration (`200`).
   - Public PDF authenticity verification (`/verify`) MUST compute SHA-256 100% locally in the browser via `window.crypto.subtle.digest('SHA-256', arrayBuffer)` ([`computeBlobSha256Hex`](./src/app/core/signatures/signature.utils.ts)) and enforce the `15 MiB` client cap — NEVER upload user PDFs to the backend.
8. **Consistent RFC 7807 Error Handling & Paywall `402`:**
   - Parse backend `application/problem+json` errors via [`problem-detail.util.ts`](./src/app/core/api/problem-detail.util.ts) and domain mappers ([`signature-error.util.ts`](./src/app/core/signatures/signature-error.util.ts), [`payment-error.util.ts`](./src/app/core/api/payment-error.util.ts), [`financial-error.util.ts`](./src/app/core/api/financial-error.util.ts)), cleanly translating `400`, `401`, `402`, `403`, `404`, `409`, `410 Gone`, `413`, `422`, `429`, and `503` into `pt-BR` without exposing stack traces or raw upstream error strings.
   - On `402 Payment Required`, [`errorInterceptor`](./src/app/core/auth/error.interceptor.ts) calls `SubscriptionStore.markPaywalled()` and suppresses noisy toasts on `GET` reads so blurred [`KmPaywallGateComponent`](./src/app/shared/components/paywall-gate/km-paywall-gate.component.ts) overlays handle the locked state cleanly.
   - For `responseType: 'blob'` downloads, unwrap JSON error blobs via `unwrapBlobHttpError` / `mapSignatureErrorAsync`.
9. **Feature Modularity & Angular Conventions:**
   - Every component MUST be standalone with `changeDetection: ChangeDetectionStrategy.OnPush`, `inject()` DI, Angular built-in control flow (`@if`, `@for`, `@switch`), Signals for UI state, and Reactive Forms for complex forms.
   - Keep global PrimeNG overrides strictly in [`src/app/core/theme/kitmanager.preset.ts`](./src/app/core/theme/kitmanager.preset.ts) and design tokens in [`src/styles/_tokens.scss`](./src/styles/_tokens.scss). Do NOT install Tailwind/PrimeFlex/Bootstrap.
10. **Responsive Mobile-First UX for Portal & Public Flows:**
    - Tenant Portal (`/portal/*`) and public signature pages (`/sign/:token`, `/verify`, `/verify/:hash`) MUST work cleanly on mobile viewports, including mobile card layouts and direct **"Baixar PDF"** download fallbacks alongside inline `<iframe>` PDF viewers.

---

## 4. Mandatory Development Workflow

1. **Branch First:** Create a dedicated feature/fix/docs branch from `main` (e.g., `git checkout -b feat/<topic>`) before modifying code, unless explicitly asked to work directly on `main`.
2. **Sync OpenAPI First:** Whenever backend endpoints, DTOs, or enums change, run `npm run api:sync` before editing services or components.
3. **Preserve Local Files:** Never commit secrets, temporary artifacts, or unrelated untracked files.
4. **Commit Hygiene:** Make small, atomic commits in **English** using Conventional Commits (`feat(...)`, `fix(...)`, `test(...)`, `docs(...)`, `refactor(...)`, `chore(...)`). Never push or merge unless explicitly requested.
5. **Required Verification Before Every Commit / Handoff:**
   ```bash
   # 1. Sync OpenAPI & regenerate TypeScript types (whenever backend spec changed)
   npm run api:sync

   # 2. Strict TypeScript type-checking (app + spec — must exit 0 with zero errors)
   npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json

   # 3. Code style formatting check on changed files (Prettier)
   npx prettier --check "src/**/*.{ts,html,scss}"

   # 4. Deployment script unit tests (Node built-in test runner)
   node --test scripts/generate-netlify-redirects.spec.mjs

   # 5. Full Vitest unit test suite (must pass 100%)
   npm test -- --watch=false

   # 6. Production static bundle build + Angular strict template check (must exit 0)
   npm run build
   ```

---

## 5. Known Gotchas (Real Bugs Previously Caught)

Keep these proven failure modes top-of-mind when coding or reviewing:

1. **Runaway HTTP Request Flood on Tenant Portal Detail Views:** A real bug previously caused opening a Portal invoice detail drawer to flood `GET /api/v1/portal/invoices/{id}` at >100 req/s (which also led to backend per-account rate limiting of 60 req/min). Always use single-shot loading (`distinctUntilChanged` + `switchMap` or explicit open-transition tracking with `untracked()`) AND write a unit test asserting strictly **1 GET request** on mount and zero duplicate requests across repeated `detectChanges()` / param re-emissions.
2. **Implementing Against a Stale `openapi.yaml`:** Coding UI DTOs before running `npm run api:sync` causes subtle contract drift — for example `envelope_id` (public) vs `id` (staff/portal), `cpf_masked`/`phone_masked` (staff) vs `signer_cpf_masked`/`signer_phone_masked` (public) vs `masked_cpf` (verify), `source_attachment_id` (response) vs `attachment_id` (request), and backend runtime notification events (`SIGNATURE_REQUESTED`, `SIGNATURE_COMPLETED`, `SIGNATURE_ENVELOPE`). Always sync first and bind DTOs directly to `schema.d.ts`.
3. **Sending Empty Optional Strings (`email: ""`) or Whitespace-Only Optional Emails:** The Go backend's `go-playground/validator` rejects `email: ""` with `422`, and Angular's built-in `Validators.email` marks `'   '` invalid even when optional. Always trim optional strings, use `optionalTrimmedEmailValidator` where appropriate, and omit empty optional keys from request payloads (see [`signature-payload.util.ts`](./src/app/core/signatures/signature-payload.util.ts)).
4. **Auth Interceptors Leaking JWTs or Redirecting on Public Routes:** If a user has an active Staff or Portal session in the same browser and opens `/sign/:token` or `/verify/:hash`, both `authInterceptor` and `portalAuthInterceptor` MUST be bypassed via `SKIP_AUTH_INTERCEPTOR` AND `isPublicSignatureApiPath()`. Verify with [`signature-interceptor-isolation.spec.ts`](./src/app/core/signatures/signature-interceptor-isolation.spec.ts).
5. **Unrevoked PDF Blob URLs Causing Browser Memory Leaks:** Repeatedly previewing or downloading contracts, receipts, amendments, or signed PDFs leaks memory unless every `URL.createObjectURL(blob)` is paired with `URL.revokeObjectURL(url)` on modal close, replacement, and `DestroyRef`. Always use [`ManagedBlobUrl`](./src/app/core/signatures/signature.utils.ts) or [`downloadSignaturePdfBlob`](./src/app/core/signatures/signature.utils.ts) / [`triggerBlobDownload`](./src/app/core/utils/download.util.ts).
6. **Outer `route.paramMap` Stream Terminating on HTTP Error:** Placing `catchError` outside `switchMap` (or relying on `.subscribe({ error })`) kills the `route.paramMap` subscription permanently after the first `404`/`500`, breaking subsequent parameter navigation. Always place `catchError` **inside** `switchMap(...)`.
7. **Exact Public Route Parity With Backend QR Codes & WhatsApp Links:** Backend WhatsApp notifications and PDF audit-manifest QR Codes hardcode `{SIGNATURE_PUBLIC_BASE_URL}/sign/{token}` and `{SIGNATURE_PUBLIC_BASE_URL}/verify/{sha256}`. NEVER rename `/sign/:token`, `/verify`, or `/verify/:hash` in [`src/app/app.routes.ts`](./src/app/app.routes.ts).
8. **WhatsApp-Only Electronic Signature OTP:** Electronic signature OTP supports strictly channel `WHATSAPP` with a 60-second resend cooldown (`resend_available_at`), 10-minute expiration, 5-attempt lockout, and strict 6 ASCII digits. Never expose email OTP channels or permit double-submission while `signFn` is in flight.
9. **Refresh Token Rotation Race (Reuse Detection):** Both Staff (`POST /api/v1/auth/refresh`) and Portal (`POST /api/v1/portal/auth/refresh`) enforce server-side Refresh Token Reuse Detection. Two simultaneous refresh calls revoke the entire token family — NEVER bypass `AuthRefreshCoordinator` / `PortalAuthRefreshCoordinator` single-flight locks.
10. **Electronic Signature Re-Signing Guard (`409 Conflict` Prevention):** Contracts, readjustment amendments, and inspection attachments with an existing `COMPLETED`, `PENDING`, or `SEALING` envelope MUST NOT allow creating a duplicate envelope — replace the trigger with a direct status badge/shortcut to the existing envelope and disable already-covered documents in [`CreateEnvelopeModalComponent`](./src/app/features/signatures/create-envelope-modal.component.ts) (re-enabling automatically if the previous envelope is `CANCELED` or `EXPIRED`).
11. **MercadoPago.js v2 Checkout Auto-Formatting & Error Mapping:** Always auto-format card number (`4-4-4-4`), expiry (`MM/AA`), CVV (3–4 ASCII digits), and holder CPF/CNPJ in [`PlanSettingsComponent`](./src/app/features/settings/plan-settings.component.ts), clear card/CVV inputs when closing the dialog, and map Mercado Pago rejection/402 errors cleanly in `pt-BR` without exposing raw gateway payloads.
12. **Same-Origin Static Deploy & Redirect Rule Safety:** Keep all API traffic on relative `/api/v1/*` and `/healthz` paths via same-origin reverse proxy ([`deploy/Caddyfile.vertra`](./deploy/Caddyfile.vertra) or [`scripts/generate-netlify-redirects.mjs`](./scripts/generate-netlify-redirects.mjs)) so `HttpOnly; SameSite=Strict` cookies never degrade cross-origin; always validate `API_UPSTREAM_URL` as strict `https://` with zero whitespace/credentials/query to prevent `_redirects` injection.
