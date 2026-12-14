# Frontend Security & LGPD Audit Checklist — KitnetManager Web

Run this executable checklist on every feature PR, security audit, and release candidate touching `kitmanager-web`. Every applicable item MUST pass with code-level evidence or an automated test.

---

## 1. Authentication, Route Guards & Interceptor Isolation (Staff vs Portal vs Public)

- [ ] **In-Memory Tokens Only:** Staff (`AuthStore`) and Tenant Portal (`PortalAuthStore`) access tokens live strictly in memory (Angular `signal`), NEVER in `localStorage`, `sessionStorage`, or non-`HttpOnly` cookies.
- [ ] **Single-Flight Refresh Token Locks:** Both [`AuthRefreshCoordinator`](../src/app/core/auth/auth.interceptor.ts) and [`PortalAuthRefreshCoordinator`](../src/app/core/portal-auth/portal-auth.interceptor.ts) serialize concurrent `401` refresh calls so backend Refresh Token Reuse Detection never revokes active sessions.
- [ ] **Staff vs Portal Boundary:**
  - `authInterceptor` skips all `/api/v1/portal/*` requests.
  - `portalAuthInterceptor` processes ONLY `/api/v1/portal/*` requests (never Staff `/api/v1/*` routes).
  - `/portal/*` routes are guarded exclusively by `portalAuthGuard` + `portalPasswordChangedGuard` (and `portalGuestGuard` on `/portal/login`).
  - Staff routes are guarded exclusively by `authGuard` (and `guestGuard` on `/login`, `/register`).
- [ ] **Strict Public Route & API Isolation:**
  - `/sign/:token`, `/verify`, and `/verify/:hash` in [`src/app/app.routes.ts`](../src/app/app.routes.ts) have **zero** auth guards.
  - `provideAppInitializer` in [`src/app/app.config.ts`](../src/app/app.config.ts) skips both `AuthStore.refreshSession()` and `PortalAuthStore.refreshSession()` on `/sign*` and `/verify*`.
  - [`PublicSignatureApiService`](../src/app/core/signatures/public-signature-api.service.ts) sets `withCredentials: false` and `SKIP_AUTH_INTERCEPTOR = true` on all 5 public endpoints.
  - Both `authInterceptor` and `portalAuthInterceptor` also check [`isPublicSignatureApiPath()`](../src/app/core/api/public-endpoint.util.ts) so even raw `HttpClient` requests to `/api/v1/public/signatures/*` or `/api/v1/signatures/verify/*` NEVER attach `Authorization` headers, NEVER call `/refresh`, and NEVER redirect to `/login` or `/portal/login` on `401`/`404`/`410`/`429`.
- [ ] **OAuth Redirect & Callback Hardening:** Mercado Pago authorization URLs are validated strictly against `isTrustedMercadoPagoAuthorizeUrl()` (`https://*.mercadopago.com(.br)`, no credentials, no custom port) in [`payment-security.util.ts`](../src/app/core/utils/payment-security.util.ts), and OAuth `code`/`state` query params are scrubbed from the browser URL immediately without storing secrets in storage.
- [ ] **Same-Origin Reverse Proxy & `HttpOnly; SameSite=Strict` Cookies:** Production deployments ([`deploy/Caddyfile.vertra`](../deploy/Caddyfile.vertra), [`scripts/generate-netlify-redirects.mjs`](../scripts/generate-netlify-redirects.mjs)) reverse-proxy `/api/*` and `/healthz` on the exact same origin so refresh cookies stay `HttpOnly; Secure; SameSite=Strict`; `normalizeUpstreamUrl()` strictly enforces `https://` and rejects embedded credentials, query strings, fragments, and whitespace/control characters to prevent `_redirects` injection.

---

## 2. RBAC & Privilege Separation (`ADMIN` / `MANAGER` / `VIEWER`)

- [ ] **Route-Level Guards:** `/settings/*` is gated by `roleGuard(['ADMIN'])`; `/reports/*` is gated by `roleGuard(['ADMIN', 'MANAGER', 'VIEWER'])`.
- [ ] **`VIEWER` Strictly Read-Only:** `*kmHasRole="['ADMIN', 'MANAGER']"` hides all mutating controls across properties, units, tenants, leases, readjustments, invoices, expenses, maintenance, and electronic signatures (`+ Novo Envelope`, `Assinar como Locador`, `Gerar Novo Link Público`, `Tentar Selagem Novamente`, `Cancelar Envelope`, contextual `Assinar Contrato` / `Enviar Aditivo` / `Enviar Vistoria`).
- [ ] **`ADMIN`-Only Controls:** SaaS plan/subscription checkout (`/settings/plan`), company profile & brand logo (`/settings/company`), team management, payment gateway configuration, WhatsApp notification settings (`Configurar WhatsApp`), Tenant Portal provisioning, LGPD tenant anonymization, and BCB economic index sync are gated by `*kmHasRole="['ADMIN']"` (never rendered or called by `MANAGER` or `VIEWER`).
- [ ] **Backend-First Authority & Paywall Enforcement:** Both UI RBAC and blurred paywall overlays ([`KmPaywallGateComponent`](../src/app/shared/components/paywall-gate/km-paywall-gate.component.ts) + [`SubscriptionStore`](../src/app/core/subscription/subscription.store.ts)) are UX/defense-in-depth layers; backend `402 Payment Required` and `403 Forbidden` responses are authoritative and handled cleanly without crashing or looping.

---

## 3. OpenAPI Contract Hygiene & Input Validation

- [ ] **OpenAPI Synced Before Coding:** `./openapi/openapi.yaml` and `./src/app/core/api/schema.d.ts` are freshly regenerated via `npm run api:sync`, and services/DTOs import generated types via [`api-types.ts`](../src/app/core/api/api-types.ts) / [`signature.models.ts`](../src/app/core/signatures/signature.models.ts).
- [ ] **Zero Unknown JSON Fields (`DisallowUnknownFields`):** Every POST/PUT/PATCH payload builder sends strictly documented OpenAPI keys (see [`signature-payload.util.ts`](../src/app/core/signatures/signature-payload.util.ts)).
- [ ] **Empty Optional Strings Omitted:** Optional string fields (especially `email`, `title`, `reason`, `notes`) are trimmed and omitted when empty rather than sending `""` (which triggers backend `422` validation errors).
- [ ] **Strict ASCII Digits & Format Validation:**
  - CPF/CNPJ validators ([`document.util.ts`](../src/app/core/utils/document.util.ts), [`signature.utils.ts`](../src/app/core/signatures/signature.utils.ts)) enforce mod-11 check digits and strictly ASCII `0-9` (rejecting Unicode numerals such as `١٢٣`).
  - WhatsApp OTP inputs accept strictly 6 ASCII digits (`inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength="6"`).
  - SHA-256 verification hashes validate `^[0-9a-f]{64}$` client-side before requesting `/api/v1/signatures/verify/{hash}`.
- [ ] **Zero Float Money Input/Display Drift:** All monetary amounts use integer `*_cents` via [`money.util.ts`](../src/app/core/utils/money.util.ts) and [`BrlMoneyInputDirective`](../src/app/shared/directives/brl-money-input.directive.ts); idempotent manual settlements attach a stable `Idempotency-Key` (`crypto.randomUUID()`).

---

## 4. XSS, DOM Safety & PDF Blob Lifecycle

- [ ] **Zero Unsafe HTML Injection:** No raw `[innerHTML]`, `outerHTML`, or `DomSanitizer.bypassSecurityTrustHtml` on API strings, notification previews, tenant names, or error details (Angular interpolation escapes all text safely).
- [ ] **Strict `blob:`-Only Resource URLs:** `DomSanitizer.bypassSecurityTrustResourceUrl` is called ONLY on locally created `blob:` URLs (`url.startsWith('blob:')`) for PDF `<iframe>` previews.
- [ ] **External Links & QR Images Hardened:** External payment links and enterprise contact links (`PlanSettingsComponent`) pass through `sanitizeExternalHttpsUrl()` (`https://` only, `rel="noopener noreferrer"`), and Pix QR images pass through `buildSafePixQrDataUrl()` (strict `data:image/png;base64,...`, rejecting SVG/HTML/JS URIs).
- [ ] **CSP & Security Headers:** Both [`deploy/Caddyfile.vertra`](../deploy/Caddyfile.vertra) and [`scripts/generate-netlify-redirects.mjs`](../scripts/generate-netlify-redirects.mjs) emit `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a strict `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, explicit allowlist for Mercado Pago SDK/APIs, ViaCEP, and R2 storage).
- [ ] **Guaranteed Blob URL Revocation:** Every `URL.createObjectURL(blob)` is revoked via [`ManagedBlobUrl`](../src/app/core/signatures/signature.utils.ts) (bound to `DestroyRef` + close/replace) or `finally` in [`triggerBlobDownload`](../src/app/core/utils/download.util.ts) / [`downloadSignaturePdfBlob`](../src/app/core/signatures/signature.utils.ts).
- [ ] **Safe Error Translation:** Backend `application/problem+json` and Blob JSON error responses are translated via [`problem-detail.util.ts`](../src/app/core/api/problem-detail.util.ts) / [`signature-error.util.ts`](../src/app/core/signatures/signature-error.util.ts) without exposing raw SQL errors, stack traces, or upstream provider dumps.

---

## 5. Anti-Loop, Rate Limiting (`429 Retry-After`) & Performance

- [ ] **Zero HTTP Calls in Template Getters / Impure Pipes / Self-Triggering `effect()`:** No component issues HTTP calls from template expressions or `effect()` callbacks that mutate signals read by the same effect.
- [ ] **Single-Shot Route Loading:** Detail views use `route.paramMap` with `distinctUntilChanged()` + `switchMap` (with inner `catchError` so errors do not kill future route navigation) + `takeUntilDestroyed(destroyRef)`, issuing strictly **1 GET** per unique ID/token/hash.
- [ ] **Direct State Update After Mutations:** Portal and public signing (`POST .../sign`) update component state directly from the `200 OK` response without triggering redundant GET loops.
- [ ] **No Auto-Retry on `429 Too Many Requests`:** All views stop cleanly on `429`, extract `Retry-After` (delta-seconds or HTTP-date), start any OTP resend cooldown timer, and display clear `pt-BR` wait guidance.
- [ ] **Zero Polling Timers & Clean Timer Teardown:** No background polling loops exist on Portal Home or Signature pages; OTP countdown `setInterval` and copy-badge `setTimeout` timers are cleared in `DestroyRef.onDestroy`.

---

## 6. LGPD, PII Masking & Electronic Signature Security

- [ ] **Zero Secret / PII Logging or Storage:** Raw JWTs, `/sign/:token` values, CPFs, phone numbers, and 6-digit OTP codes are NEVER written to `console.*`, `localStorage`, or `sessionStorage`.
- [ ] **LGPD Data Minimization in UI:** Public signing (`/sign/:token`), public verification (`/verify/:hash`), Tenant Portal co-signers, and Staff Notification History render server-masked names, CPFs, phones, and redacted `/sign/[REDACTED]` previews without requesting unnecessary raw PII.
- [ ] **One-Time `public_sign_url` UX:** Created envelopes (`201`) and regenerated signer links (`200`) display the one-time public signing URL immediately with a clear `pt-BR` warning and one-click copy action; links are never cached across modal reopens.
- [ ] **WhatsApp-Only OTP & Double-Submit Lock:** Zero references to email OTP channels exist; [`SignatureSigningFormComponent`](../src/app/shared/components/signature-signing-form/signature-signing-form.component.ts) enforces the live `resend_available_at` cooldown, verbatim `consent_text`, mandatory `accepted_terms` checkbox, and in-flight submit locking.
- [ ] **Zero-Upload Local PDF Verification:** [`PublicVerifyPageComponent`](../src/app/features/public-signatures/public-verify-page.component.ts) enforces `.pdf` + `<= 15 MiB` client checks, computes SHA-256 strictly in-browser via `window.crypto.subtle.digest('SHA-256', arrayBuffer)`, displays the `pt-BR` privacy notice, and calls ONLY `GET /api/v1/signatures/verify/{hash}`.
- [ ] **Electronic Signature Re-Signing Guard:** Contracts, readjustment amendments, and inspection attachments with an existing `COMPLETED`, `PENDING`, or `SEALING` envelope cannot be re-submitted from contextual triggers or [`CreateEnvelopeModalComponent`](../src/app/features/signatures/create-envelope-modal.component.ts); triggers switch to a direct envelope status badge/shortcut and backend `409 Conflict` responses are mapped cleanly in `pt-BR`.

---

## 7. SaaS Checkout (PCI-Safe Tokenization) & Upload Limits

- [ ] **PCI-DSS Scope Reduction (`MercadoPago.js v2`):** [`PlanSettingsComponent`](../src/app/features/settings/plan-settings.component.ts) loads `https://sdk.mercadopago.com/js/v2`, tokenizes card inputs strictly client-side via `createCardToken()`, sends ONLY `card_token_id` to `POST /api/v1/subscription/checkout`, auto-formats card/expiry/CVV/CPF-CNPJ inputs, clears `cardNumber` and `securityCode` on modal close, and NEVER logs or persists PAN/CVV.
- [ ] **Client-Side Upload Caps & Dry-Run Validation:** Brand logo upload ([`CompanySettingsComponent`](../src/app/features/settings/company-settings.component.ts)) and CSV portfolio import ([`ImportPortfolioDialogComponent`](../src/app/features/dashboard/import-portfolio-dialog.component.ts)) enforce `<= 2 MiB` client caps; CSV import executes a mandatory dry-run validation preview before committing writes.
