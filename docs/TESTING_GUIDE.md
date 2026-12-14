# Testing & Verification Guide — KitnetManager Web

Every feature, contract update, and bug fix in `kitmanager-web` MUST ship with deterministic Vitest unit tests covering API contracts, auth/interceptor isolation, RBAC visibility, anti-loop behavior, and Brazilian formatting/error handling.

---

## 1. Mandatory Verification Commands

Run all commands below before committing or handing off a branch (every command must exit `0`):

```bash
# 1. Sync OpenAPI & regenerate TypeScript types (whenever backend spec changes)
npm run api:sync

# 2. Strict TypeScript type-checking (application + test configs — 0 errors)
npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.spec.json

# 3. Prettier formatting check on modified files
npx prettier --check "src/**/*.{ts,html,scss}"

# 4. Deployment script unit tests (Node built-in test runner — 100% pass)
node --test scripts/generate-netlify-redirects.spec.mjs

# 5. Full unit test suite via Angular + Vitest (100% pass, non-watch)
npm test -- --watch=false

# 6. Production static SPA build + Angular strict template check (0 errors)
npm run build
```

> **Note:** To run a single spec file rapidly during development:
> ```bash
> npx ng test --watch=false --include src/app/core/signatures/signature-services.spec.ts
> ```

---

## 2. Five-Layer Testing Architecture

The repository uses **Vitest (`^5.0.0`)** + **`jsdom` (`^31.0.0`)** via `@angular/build:unit-test`, with `provideHttpClientTesting()` (`HttpTestingController`) for deterministic, zero-network HTTP verification across Angular component, service, store, interceptor, and utility specs, alongside Node.js built-in `node --test` coverage for deployment scripts.

| Layer | Location | What It Verifies |
| :--- | :--- | :--- |
| **1. OpenAPI & API Service Contract Tests** | `src/app/core/signatures/signature-services.spec.ts`, `src/app/features/*/*.service.spec.ts` | Exact HTTP verbs, paths, query params, `responseType: 'blob'`, compile-time exact parity with `schema.d.ts`, and `DisallowUnknownFields` payload sanitization (unknown keys & empty optional strings stripped). |
| **2. HTTP Interceptor & Guard Isolation Tests** | `src/app/core/auth/auth.interceptor.spec.ts`, `src/app/core/portal-auth/portal-auth.interceptor.spec.ts`, `src/app/core/portal-auth/portal-guards.spec.ts`, `src/app/core/signatures/signature-interceptor-isolation.spec.ts` | Single-flight Refresh Token Locks, Staff vs Portal JWT isolation, forced password-change `403` redirect, and zero `Authorization` headers / zero refreshes / zero login redirects on `/api/v1/public/signatures/*` and `/api/v1/signatures/verify/*` even when both Staff and Portal sessions are active. |
| **3. Utility, Validation, Crypto & Error Mapper Tests** | `src/app/core/utils/*.spec.ts`, `src/app/core/api/*-error.util.spec.ts`, `src/app/core/signatures/signature*.spec.ts`, `src/app/shared/directives/*.spec.ts` | Zero-float BRL integer-cent math, strict ASCII mod-11 CPF/CNPJ & phone validators, Web Crypto SHA-256 hex digest, `ManagedBlobUrl` & `downloadSignaturePdfBlob` revocation, payment URL/QR XSS sanitization, and RFC 7807 `pt-BR` error mapping (`400`/`404`/`409`/`410`/`413`/`422`/`429 Retry-After`/`503`). |
| **4. Component, Form & RBAC Tests** | `src/app/features/**/*.component.spec.ts`, `src/app/shared/components/**/*.spec.ts`, `src/app/layout/app-shell.component.spec.ts` | `ADMIN` / `MANAGER` / `VIEWER` button visibility, form validation (duplicate CPFs, optional blank email omission, max signers, deflation floor), WhatsApp OTP countdown timer teardown, XSS plain-text escaping, and one-time link dialogs. |
| **5. Anti-Loop Single-Fetch Regression Tests** | `portal-invoice-drawer.component.spec.ts`, `portal-signature-detail.component.spec.ts`, `signature-detail-page.component.spec.ts`, `public-sign-page.component.spec.ts`, `public-verify-page.component.spec.ts` | Asserts strictly **1 GET** on mount, **0 extra GETs** on repeated `fixture.detectChanges()` or duplicate `paramMap` emissions, **0 redundant GETs** after signing, and **0 auto-retries** on `429 Too Many Requests`. |

---

## 3. Feature-Specific Test Matrix

| Feature Area | Spec Files | Required Scenarios Covered |
| :--- | :--- | :--- |
| **Staff Auth, Shell & SaaS Subscription** | `auth.interceptor.spec.ts`, `app-shell.component.spec.ts`, `subscription.store.spec.ts`, `theme.store.spec.ts`, `km-theme-toggle.component.spec.ts`, `app.spec.ts` | Single-flight refresh lock, `401` retry once, logout redirect, `SubscriptionStore` trial/paid/paywall state transitions, 14-day trial banner, theme persistence & `.km-dark` toggle, navigation section titles. |
| **Deployment Scripts (Node `test`)** | `scripts/generate-netlify-redirects.spec.mjs` | Strict `https://` `API_UPSTREAM_URL` validation, injection rejection (whitespace/control chars/credentials/query/hash), `_redirects` proxy rules, and `_headers` CSP/cache output. |
| **Properties, Units & Tenants** | `properties-page.component.spec.ts`, `property-form-dialog.component.spec.ts`, `unit-form-dialog.component.spec.ts`, `viacep.service.spec.ts`, `tenants-page.component.spec.ts`, `tenant-form-dialog.component.spec.ts`, `tenant-portal-access-panel.component.spec.ts` | ViaCEP autofill, unit attachments, `VIEWER`/`MANAGER`/`ADMIN` RBAC, LGPD anonymization gating, Portal access provisioning. |
| **Leases & Annual Readjustment** | `leases.service.spec.ts`, `lease-readjustment-drawer.component.spec.ts`, `period.util.spec.ts` | Deflation floor badge, negative rate `allow_negative` gate, 11-month `force` confirmation, `VIEWER` read-only + amendment PDF Blob download. |
| **Billing, Payments & Gateways** | `invoices-page.component.spec.ts`, `manual-settlement-dialog.component.spec.ts`, `mercadopago-callback.component.spec.ts`, `settings.spec.ts`, `payment-security.util.spec.ts`, `payment-error.util.spec.ts` | Multi-provider (`MERCADO_PAGO` vs `ASAAS`) billing type gating, `Idempotency-Key`, unsafe URL & QR rejection, OAuth callback handling, `MANAGER` blocked from `GET /settings/payment-gateway`. |
| **Notifications & WhatsApp** | `notification-settings.component.spec.ts`, `notifications-history-page.component.spec.ts`, `notifications.service.spec.ts`, `whatsapp.util.spec.ts` | Quota/test-notification error mapping, XSS-safe preview rendering, LGPD masking, `SIGNATURE_REQUESTED` / `SIGNATURE_COMPLETED` / `SIGNATURE_ENVELOPE` `pt-BR` labels & `/sign/[REDACTED]` previews. |
| **Maintenance & Dashboard** | `maintenance-page.component.spec.ts`, `dashboard.component.spec.ts` | Ticket lifecycle & attachments, KPI cards, alert store sync & navigation. |
| **Financial Intelligence & Reports** | `reports.service.spec.ts`, `reports-components.spec.ts`, `financial-error.util.spec.ts` | Cashflow, Profitability/ROI, Delinquency, Financial Statement, IRPF/Carnê-Leão JSON/PDF/CSV exports, BCB SGS sync RBAC. |
| **Tenant Portal (Isolated)** | `portal-auth.interceptor.spec.ts`, `portal-guards.spec.ts`, `portal-home.component.spec.ts`, `portal-preferences-card.component.spec.ts`, `portal-invoice-drawer.component.spec.ts`, `portal-maintenance.component.spec.ts` | Portal refresh lock, `must_change_password` guard & `403` redirect, single-fetch invoice drawer anti-loop, 2ª via Pix/Boleto, pending signatures CTA banner, self-service WhatsApp opt-in/out. |
| **Electronic Signatures (Staff)** | `signature-services.spec.ts`, `signatures-list-page.component.spec.ts`, `create-envelope-modal.component.spec.ts`, `signature-detail-page.component.spec.ts` | 9 Staff endpoints, `VIEWER` read-only RBAC, 3 document types, duplicate-document re-signing guard (`COMPLETED`/`PENDING`/`SEALING` disabled), max 3 additional signers, duplicate CPF block, blank optional email omission, one-time public links modal, landlord OTP signing, regenerate link, retry seal, cancel, route-error recovery, Blob URL revocation. |
| **Electronic Signatures (Portal & Shared Form)** | `signature-signing-form.component.spec.ts`, `portal-signatures-list.component.spec.ts`, `portal-signature-detail.component.spec.ts` | 5 Portal endpoints, WhatsApp-only 60s countdown + `clearInterval` teardown, 6-digit ASCII OTP + mod-11 CPF + consent gate, double-submit lock, `409`/`410`/`422`/`429`/`503` banners, single-fetch anti-loop, zero extra GET after signing, Blob revocation. |
| **Electronic Signatures (Public `/sign` & `/verify`)** | `signature-interceptor-isolation.spec.ts`, `public-sign-page.component.spec.ts`, `public-verify-page.component.spec.ts`, `signature.utils.spec.ts`, `signature-error.util.spec.ts` | 5 Public endpoints with zero `Authorization` headers & `withCredentials: false`, `404`/`410` canceled vs expired/`429` without auto-retry, local Web Crypto SHA-256 PDF hashing without upload, `> 15 MiB` & non-PDF rejection, malformed hash `400`, `valid=true`/`valid=false` & TSA/LGPD signer display. |

---

## 4. Regression Testing Rule

Every bug discovered in manual testing, code review, or security audits MUST include a **dedicated regression test** that:
1. Reproduces the failure reliably before the fix (e.g., an extra GET call, an unrevoked `URL.revokeObjectURL`, an unexpected `Authorization` header, or a rejected whitespace email).
2. Passes cleanly under `npm test -- --watch=false` after the fix.
3. Is committed alongside the fix in the same atomic Conventional Commit (`fix(<scope>): ...`).
