# Architecture — KitnetManager Web (Angular Frontend)

This document is the technical architecture reference for `kitmanager-web`, the static SPA Angular frontend for **KitnetManager**. For high-level engineering invariants and agent rules, read [`AGENTS.md`](./AGENTS.md) first; for PrimeNG design-system tokens and styling rules, see [`FRONTEND_ARCHITECTURE.md`](./FRONTEND_ARCHITECTURE.md).

---

## 1. High-Level Architecture & Deployment Model

- **Static SPA (Zero SSR):** Compiled by `@angular/build:application` into static assets (`dist/kitmanager-web/browser/`), served directly by Caddy/Nginx in production with zero Node.js runtime RAM overhead ([`deploy/Caddyfile.example`](./deploy/Caddyfile.example)).
- **Same-Origin API Proxy:** All API calls target relative `/api/v1/*` paths via [`ApiClientService`](./src/app/core/api/api-client.service.ts).
  - **Development:** [`proxy.conf.json`](./proxy.conf.json) proxies `/api` and `/healthz` to `http://localhost:8080` (`changeOrigin: false`, `secure: false`), enabling `HttpOnly` refresh cookies on `http://localhost:4200`.
  - **Production:** Caddy serves the SPA bundle and reverse-proxies `/api/*` and `/healthz` to `127.0.0.1:8080` on the same domain, preserving `HttpOnly; Secure; SameSite=Strict` cookies without CORS hacks.
- **Locale & Design System:** `LOCALE_ID = 'pt-BR'` with `registerLocaleData(localePt, 'pt-BR')` and full PrimeNG Portuguese translations ([`src/app/core/theme/primeng-pt-br.ts`](./src/app/core/theme/primeng-pt-br.ts)). Theme customization lives exclusively in [`src/app/core/theme/kitmanager.preset.ts`](./src/app/core/theme/kitmanager.preset.ts) + [`src/styles/`](./src/styles/), with Light/Dark switching via [`ThemeStore`](./src/app/core/theme/theme.store.ts) (`.km-dark` selector).

---

## 2. Verified Directory Tree

```text
kitmanager-web/
├── openapi/
│   └── openapi.yaml                    # Local synced copy of backend OpenAPI 3.0 contract
├── scripts/
│   └── sync-openapi.mjs                # Syncs backend openapi.yaml -> openapi/openapi.yaml -> schema.d.ts
├── deploy/
│   └── Caddyfile.example               # Production static SPA + same-origin reverse proxy template
├── proxy.conf.json                     # Dev server proxy (/api & /healthz -> http://localhost:8080)
└── src/
    ├── index.html                      # SPA entry HTML (pt-BR)
    ├── main.ts                         # bootstrapApplication(App, appConfig)
    ├── styles.scss                     # Global stylesheet entry
    ├── styles/                         # Modular semantic SCSS (ZERO Tailwind/PrimeFlex/Bootstrap)
    │   ├── _tokens.scss                # :root + .km-dark CSS custom properties & chart tokens
    │   ├── _typography.scss            # Inter font stack, heading scale, .km-numeric (tabular-nums)
    │   ├── _layout.scss                # .km-page, .km-card, .km-form-grid, .km-actions-row
    │   ├── _badges.scss                # Semantic pastel status pills (.km-pill--*)
    │   └── _toggles.scss               # Dark/light toggle primitives
    └── app/
        ├── app.config.ts               # Router, HttpClient interceptors, AppInitializer, PrimeNG, pt-BR
        ├── app.routes.ts               # Lazy-loaded routing tree (Public, Portal, Staff)
        ├── app.ts / app.html           # Root shell mounting Toast, ConfirmDialog, RouterOutlet
        ├── layout/
        │   └── app-shell.component.*   # Staff sidebar, topbar, alerts popover, user menu
        ├── core/
        │   ├── api/                    # ApiClientService, schema.d.ts, api-types.ts, error mappers, tokens
        │   ├── auth/                   # Staff AuthStore, authInterceptor, errorInterceptor, guards
        │   ├── portal-auth/            # PortalAuthStore, portalAuthInterceptor, portal guards
        │   ├── routing/                # KitManagerTitleStrategy
        │   ├── signatures/             # 3 isolated signature API services, models, payload/error/crypto utils
        │   ├── state/                  # DashboardAlertsStore, ShellAlertsStore
        │   ├── theme/                  # KitManagerPreset, ThemeStore, PRIMENG_PT_BR
        │   └── utils/                  # money, document, download, period, whatsapp, attachment, payment-security
        ├── shared/
        │   ├── components/             # km-empty-state, km-kpi-card, km-page-header, km-segmented-bar,
        │   │                           # km-status-pill, km-theme-toggle, signature-signing-form
        │   ├── directives/             # HasRoleDirective (*kmHasRole), BrlMoneyInputDirective
        │   └── pipes/                  # CentsToBrlPipe, CpfCnpjPipe, PhoneBrPipe
        └── features/                   # Lazy-loaded domain routes
            ├── auth/                   # login, register
            ├── dashboard/              # KPI overview, occupancy/financial charts, alerts
            ├── properties/             # Properties & units CRUD, unit attachments, inspection sign trigger
            ├── tenants/                # Tenants CRUD, history, LGPD anonymization, portal provisioning
            ├── leases/                 # Leases CRUD, contract PDF, readjustment drawer, signatures drawer
            ├── billing/                # invoices (2ª via Pix/Boleto, manual settlement) & expenses
            ├── maintenance/            # Maintenance tickets & attachments
            ├── notifications/          # WhatsApp delivery audit history (STAFF)
            ├── reports/                # Financial Intelligence (cashflow, profitability, delinquency,
            │                           # financial-statement, tax-summary IRPF, economic-indices BCB)
            ├── settings/               # ADMIN-only: team, payment-gateway (+ Mercado Pago OAuth callback),
            │                           # notification-settings
            ├── signatures/             # Staff Electronic Signatures (list, create wizard, detail)
            ├── portal/                 # Isolated Tenant Portal (auth, layout, home, invoices, leases,
            │                           # maintenance, signatures)
            └── public-signatures/      # Unauthenticated Public UI (/sign/:token, /verify, /verify/:hash)
```

---

## 3. Routing Architecture (`src/app/app.routes.ts`)

All feature screens are lazy-loaded via `loadComponent`. Routes are partitioned into **3 isolated security boundaries**:

### A. Unauthenticated Public Routes (Zero Auth Guards, Zero Session Bootstrap)
| Path | Component | Purpose |
| :--- | :--- | :--- |
| `/sign/:token` | `PublicSignPageComponent` | Public 256-bit signer link (masked metadata, PDF preview/download, WhatsApp OTP + CPF signing) |
| `/verify` | `PublicVerifyPageComponent` | Manual SHA-256 hash input & browser-local Web Crypto PDF verifier |
| `/verify/:hash` | `PublicVerifyPageComponent` | Auto-verifies 64-char SHA-256 hex hash from QR Code / verification link |

> **URL Parity Invariant:** `/sign/:token` and `/verify/:hash` match the backend's `SIGNATURE_PUBLIC_BASE_URL` links embedded in WhatsApp invites and PDF audit-manifest QR Codes verbatim.

### B. Isolated Tenant Portal Routes (`/portal/*`)
| Path | Guards | Component |
| :--- | :--- | :--- |
| `/portal/login` | `portalGuestGuard` | `PortalLoginComponent` |
| `/portal/change-password` | `portalAuthGuard` | `PortalChangePasswordComponent` |
| `/portal` (shell) | `portalAuthGuard`, `portalPasswordChangedGuard` | `PortalShellComponent` |
| `/portal/home` | *(inherited)* | `PortalHomeComponent` (summary, overdue banner, pending signatures CTA, WhatsApp preferences) |
| `/portal/invoices` | *(inherited)* | `PortalInvoicesComponent` + `PortalInvoiceDrawerComponent` (2ª via Pix/Boleto, receipt PDF) |
| `/portal/leases` | *(inherited)* | `PortalLeasesComponent` (lease details + contract PDF) |
| `/portal/signatures` | *(inherited)* | `PortalSignaturesListComponent` |
| `/portal/signatures/:id` | *(inherited)* | `PortalSignatureDetailComponent` |
| `/portal/maintenance` | *(inherited)* | `PortalMaintenanceComponent` (tickets + private attachments) |

### C. Authenticated Staff Routes (Behind `authGuard`)
| Path | Extra Guard | Component |
| :--- | :--- | :--- |
| `/login`, `/register` | `guestGuard` | `LoginComponent`, `RegisterComponent` |
| `/dashboard` | — | `DashboardComponent` |
| `/properties` | — | `PropertiesPageComponent` |
| `/tenants` | — | `TenantsPageComponent` |
| `/leases` | — | `LeasesPageComponent` |
| `/signatures`, `/signatures/:id` | — | `SignaturesListPageComponent`, `SignatureDetailPageComponent` |
| `/billing/invoices` (`/invoices` redirect) | — | `InvoicesPageComponent` |
| `/expenses` (`/billing/expenses` redirect) | — | `ExpensesPageComponent` |
| `/reports/*` (`cashflow`, `profitability`, `delinquency`, `financial-statement`, `tax-summary`, `economic-indices`) | `roleGuard(['ADMIN', 'MANAGER', 'VIEWER'])` | `ReportsShellComponent` + child views |
| `/maintenance` | — | `MaintenancePageComponent` |
| `/notifications` | — | `NotificationsHistoryPageComponent` |
| `/settings/*` (`team`, `payments`, `payments/mercadopago/callback`, `notifications`) | `roleGuard(['ADMIN'])` | `SettingsShellComponent` + child views |

---

## 4. Authentication, Session Lifecycle & HTTP Interceptor Chain

### Bootstrap Session Restoration ([`app.config.ts`](./src/app/app.config.ts))
`provideAppInitializer` inspects `window.location.pathname` **before** issuing any refresh call:
1. `/sign`, `/sign/*`, `/verify`, `/verify/*` → **returns immediately** (zero auth calls).
2. `/portal`, `/portal/*` → calls `PortalAuthStore.refreshSession()` (`POST /api/v1/portal/auth/refresh` using `HttpOnly` cookie `kitnets_tenant_refresh_token`).
3. All other paths → calls `AuthStore.refreshSession()` (`POST /api/v1/auth/refresh` using `HttpOnly` cookie `kitnets_refresh_token`).

Access tokens for both stores are stored **exclusively in in-memory Angular signals** (`_accessToken`) — never in `localStorage` or `sessionStorage`.

### HTTP Interceptor Chain Order
Registered in [`app.config.ts`](./src/app/app.config.ts):
```ts
provideHttpClient(withInterceptors([authInterceptor, portalAuthInterceptor, errorInterceptor]))
```

1. **[`authInterceptor`](./src/app/core/auth/auth.interceptor.ts) (Staff Only):**
   - Skips when `SKIP_AUTH_INTERCEPTOR` is set, URL is not `/api/v1/*`, URL is `/api/v1/portal/*`, URL is a public Staff auth endpoint (`/api/v1/auth/login|register|refresh`), OR `isPublicSignatureApiPath(req.url)` is true.
   - Attaches `Authorization: Bearer <staffAccessToken>`.
   - On `401` (and `!IS_AUTH_RETRY`), delegates to root-scoped `AuthRefreshCoordinator` (single-flight Refresh Token Lock preventing concurrent rotation reuse revocation). On refresh failure, clears Staff session and redirects to `/login`.
2. **[`portalAuthInterceptor`](./src/app/core/portal-auth/portal-auth.interceptor.ts) (Tenant Portal Only):**
   - Skips when `SKIP_AUTH_INTERCEPTOR` is set, URL is not `/api/v1/portal/*`, URL is `/api/v1/portal/auth/login|refresh|logout`, OR `isPublicSignatureApiPath(req.url)` is true.
   - Attaches `Authorization: Bearer <portalAccessToken>`.
   - On `401` (and `!IS_PORTAL_AUTH_RETRY`), delegates to `PortalAuthRefreshCoordinator` (single-flight lock; on failure clears Portal session and redirects to `/portal/login`).
   - On `403` with `problem.type` containing `password-change-required`, marks `mustChangePassword` and redirects to `/portal/change-password`.
3. **[`errorInterceptor`](./src/app/core/auth/error.interceptor.ts) (Global Toast Fallback):**
   - Skips when `SKIP_ERROR_TOAST` is set, or for `401`, `422`, or forced password-change `403`.
   - Parses RFC 7807 `ProblemDetail` via [`parseProblemDetail`](./src/app/core/api/problem-detail.util.ts) and displays a PrimeNG Toast (`warn` for `429`, `error` otherwise, appending `requestId` on `5xx`).

### Public Endpoint Defense-in-Depth
Unauthenticated signature requests are protected by **three independent layers**:
1. [`PublicSignatureApiService`](./src/app/core/signatures/public-signature-api.service.ts) sets `withCredentials: false` and `HttpContext().set(SKIP_AUTH_INTERCEPTOR, true).set(SKIP_ERROR_TOAST, true)`.
2. Both `authInterceptor` and `portalAuthInterceptor` check [`isPublicSignatureApiPath(req.url)`](./src/app/core/api/public-endpoint.util.ts) (`/api/v1/public/signatures*` and `/api/v1/signatures/verify*`) so even raw `HttpClient` calls never attach tokens or trigger refresh/redirects.
3. [`app.config.ts`](./src/app/app.config.ts) skips app-initializer session refresh on `/sign*` and `/verify*`.

---

## 5. OpenAPI 3.0 Sync & Type Generation Pipeline

```text
Backend repo (../kitmanager/docs/openapi.yaml or $OPENAPI_SOURCE)
        │
        │  npm run api:sync  (node scripts/sync-openapi.mjs)
        ▼
./openapi/openapi.yaml       (committed local contract snapshot)
        │
        │  npx openapi-typescript ./openapi/openapi.yaml -o ./src/app/core/api/schema.d.ts
        ▼
./src/app/core/api/schema.d.ts   (auto-generated paths & components['schemas'] — NEVER hand-edit)
        │
        ▼
./src/app/core/api/api-types.ts  (curated domain aliases re-exported to services & components)
./src/app/core/signatures/signature.models.ts (re-exports all 17 signature schemas + query types)
```

- **Strict Payload Sanitization:** Because the Go backend uses `DisallowUnknownFields`, request builders (such as [`signature-payload.util.ts`](./src/app/core/signatures/signature-payload.util.ts)) construct clean objects containing **only** documented OpenAPI properties and omit blank optional strings (e.g., empty `email`).

---

## 6. State Management, Forms & Anti-Loop Patterns

- **Signals-First UI State:** Components hold local state in `signal()` / `computed()` with `ChangeDetectionStrategy.OnPush`. Root-scoped stores (`AuthStore`, `PortalAuthStore`, `ThemeStore`, `DashboardAlertsStore`, `ShellAlertsStore`, `ReportsFilterStore`) expose readonly signals.
- **RxJS for HTTP & Route Streams:** HTTP pipelines use `ApiClientService` + `finalize()` + explicit subscription cleanup (`DestroyRef` / `takeUntilDestroyed`).
- **Single-Shot Detail Loading (Anti-Loop Pattern):**
  ```ts
  this.route.paramMap
    .pipe(
      map((params) => params.get('id')?.trim() ?? ''),
      filter((id) => id.length > 0),
      distinctUntilChanged(),
      tap((id) => { /* reset local view signals */ }),
      switchMap((id) =>
        this.api.getItem(id).pipe(
          catchError((err: unknown) => {
            this.error.set(mapError(err));
            return of(null);
          }),
        ),
      ),
      takeUntilDestroyed(this.destroyRef),
    )
    .subscribe((item) => { /* update signal */ });
  ```
- **Reactive Modal Effects:** When watching a `visible` signal input inside an `effect()` (e.g., `CreateEnvelopeModalComponent`), track edge transitions (`!wasVisible && open`) and wrap imperative initialization inside `untracked(() => ...)` so signal mutations never re-trigger the effect.

---

## 7. Shared Utilities & Security Primitives

| Module | File | Responsibilities |
| :--- | :--- | :--- |
| **Zero-Float BRL Money** | [`src/app/core/utils/money.util.ts`](./src/app/core/utils/money.util.ts) | `parseBrlInputToCents`, `formatCentsToBrl`, `formatBrlInputRealtime` (pure integer math) |
| **Brazilian Documents & Phones** | [`src/app/core/utils/document.util.ts`](./src/app/core/utils/document.util.ts) | CPF/CNPJ mod-11 validation & formatting, Brazilian phone validation/formatting, CEP formatting |
| **RFC 7807 Error Mapper** | [`src/app/core/api/problem-detail.util.ts`](./src/app/core/api/problem-detail.util.ts) | Translates `application/problem+json` titles, details, field errors, and Blob error payloads to `pt-BR` |
| **Domain Error Mappers** | [`signature-error.util.ts`](./src/app/core/signatures/signature-error.util.ts), [`payment-error.util.ts`](./src/app/core/api/payment-error.util.ts), [`financial-error.util.ts`](./src/app/core/api/financial-error.util.ts) | Specialized `pt-BR` handling for `400`/`404`/`409`/`410`/`413`/`422`/`429` (`Retry-After`) / `503` |
| **Payment Security** | [`src/app/core/utils/payment-security.util.ts`](./src/app/core/utils/payment-security.util.ts) | HTTPS-only Mercado Pago OAuth host allowlist, safe external payment URLs, strict PNG Pix QR base64 validation |
| **PDF Blob & Web Crypto SHA-256** | [`download.util.ts`](./src/app/core/utils/download.util.ts), [`signature.utils.ts`](./src/app/core/signatures/signature.utils.ts) | `triggerBlobDownload`, `downloadSignaturePdfBlob`, `ManagedBlobUrl` (`DestroyRef`-bound revocation), `computeBlobSha256Hex` (Web Crypto API) |
| **Shared Signing Form** | [`signature-signing-form.component.ts`](./src/app/shared/components/signature-signing-form/signature-signing-form.component.ts) | Reusable WhatsApp-only OTP countdown, 6-digit ASCII OTP, mod-11 CPF, verbatim legal consent, double-submit lock |

---

## 8. Domain Module Map (Phases 1–5 Part 2)

| Domain | Path | Key Capabilities |
| :--- | :--- | :--- |
| **Auth** | `src/app/features/auth/` | Staff login & organization registration with password policy feedback |
| **Dashboard** | `src/app/features/dashboard/` | Occupancy & financial KPIs, Chart.js visualizations (dark/light reactive), overdue/expiring alerts |
| **Properties & Units** | `src/app/features/properties/` | Properties/units CRUD, ViaCEP lookup, attachment uploads, contextual **"Enviar Vistoria p/ Assinatura"** trigger |
| **Tenants** | `src/app/features/tenants/` | Tenants CRUD, lease/punctuality history, `ADMIN` LGPD anonymization, `ADMIN` Tenant Portal access provisioning |
| **Leases & Readjustments** | `src/app/features/leases/` | Lease creation/termination, contract PDF download, annual IPCA/IGP-M/Fixed readjustment simulator & amendment PDF, contextual **"Assinar Contrato"** & **"Enviar Aditivo p/ Assinatura"** triggers, per-lease signatures drawer |
| **Billing & Expenses** | `src/app/features/billing/` | Invoices list, Pix/Boleto charge issuance, idempotent manual settlement (`Idempotency-Key`), receipt PDF, expenses CRUD |
| **Maintenance** | `src/app/features/maintenance/` | Maintenance ticket workflow, completion with linked expense, attachments |
| **Notifications** | `src/app/features/notifications/` | Read-only WhatsApp delivery audit history (LGPD-masked phones, anonymized/redacted previews, `SIGNATURE_REQUESTED` / `SIGNATURE_COMPLETED` / `SIGNATURE_ENVELOPE` pt-BR labels) |
| **Reports (Financial Intelligence)** | `src/app/features/reports/` | Cashflow, Property/Unit Profitability & ROI, Delinquency Aging, Financial Statement, **IRPF / Carnê-Leão** tax summary (JSON/PDF/CSV), BCB SGS Economic Indices sync |
| **Settings (`ADMIN` only)** | `src/app/features/settings/` | Team RBAC, Payment Gateway config (Asaas API v3 + Mercado Pago OAuth 2.0 + PKCE callback), WhatsApp Notification settings & test trigger |
| **Electronic Signatures (Staff)** | `src/app/features/signatures/` | Envelopes list with filters & pagination, 3-document-type creation wizard with one-time public links modal, detail page (PDF preview/download, landlord WhatsApp OTP signing, regenerate link, retry seal, cancel, audit timeline, public verification link) |
| **Tenant Portal** | `src/app/features/portal/` | Isolated tenant login/password-change, home dashboard with pending signatures CTA, contracts, invoices + 2ª via, WhatsApp preferences, maintenance tickets, in-portal electronic signatures list & WhatsApp OTP signing detail |
| **Public Signatures & Verification** | `src/app/features/public-signatures/` | Unauthenticated `/sign/:token` signing workflow and `/verify` + `/verify/:hash` authenticity verifier with local browser SHA-256 PDF hashing |
