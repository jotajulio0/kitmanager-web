# Projeto KitnetManager Web — Visão de Produto & Módulos

O **KitnetManager Web** (`kitmanager-web`) é a interface web SPA em **Angular 22 + PrimeNG 21** para a plataforma SaaS multi-tenant **KitnetManager**, voltada à gestão completa de kitnets, imóveis residenciais e pequenas propriedades no Brasil (proprietários autônomos CPF, construtoras e imobiliárias CNPJ).

---

## 1. Perfis de Acesso e Áreas Isoladas

A aplicação separa estruturalmente **três experiências independentes** (rotas, autenticação, interceptors HTTP e layouts distintos):

| Área | Rotas | Perfis / Acesso | Finalidade |
| :--- | :--- | :--- | :--- |
| **Painel Administrativo (Equipe)** | `/dashboard`, `/properties`, `/tenants`, `/leases`, `/signatures`, `/billing/invoices`, `/expenses`, `/reports/*`, `/maintenance`, `/notifications`, `/settings/*` | `ADMIN`, `MANAGER`, `VIEWER` (JWT Staff em memória + cookie `HttpOnly`) | Operação completa da organização com controle granular por papel (RBAC). |
| **Portal do Inquilino Isolado** | `/portal/login`, `/portal/change-password`, `/portal/home`, `/portal/invoices`, `/portal/leases`, `/portal/signatures`, `/portal/signatures/:id`, `/portal/maintenance` | Inquilino autenticado (`TENANT_PORTAL` JWT em memória + cookie `HttpOnly` exclusivo) | Autoatendimento 100% restrito aos contratos, faturas, chamados e assinaturas do próprio inquilino. |
| **Páginas Públicas (Sem Login)** | `/sign/:token`, `/verify`, `/verify/:hash` | Acesso público não autenticado (zero cabeçalhos `Authorization`) | Assinatura eletrônica por link exclusivo (256 bits) e verificação pública de autenticidade de documentos por hash SHA-256. |

### Matriz de Permissões da Equipe (RBAC na Interface)

| Capacidade | `ADMIN` | `MANAGER` | `VIEWER` |
| :--- | :---: | :---: | :---: |
| Consultar dashboard, imóveis, inquilinos, contratos, faturas, despesas, manutenção, relatórios, notificações e assinaturas | Sim | Sim | Sim (somente leitura) |
| Criar/editar/excluir imóveis, unidades, inquilinos, contratos, faturas, despesas e chamados | Sim | Sim | Não |
| Simular reajuste anual e baixar PDFs (contrato, termo aditivo, recibo, envelope) | Sim | Sim | Sim |
| Aplicar reajuste anual e gerenciar envelopes de assinatura (criar, assinar como locador, regenerar link, tentar selagem, cancelar) | Sim | Sim | Não |
| Configurações da organização (`/settings/*`): plano e assinatura SaaS, empresa e logotipo, equipe, gateways de pagamento (Asaas / Mercado Pago OAuth) e WhatsApp | Sim | Não | Não |
| Provisionar acesso ao Portal do Inquilino, anonimizar inquilino (LGPD) e sincronizar índices BCB | Sim | Não | Não |

---

## 2. Mapa Completo de Funcionalidades por Fase (Fases 1 a 6)

### Fase 1 — Core MVP (Gestão Imobiliária e Financeira)
- **Autenticação & Onboarding (`/login`, `/register`):** Login de equipe, cadastro de nova organização (CPF/CNPJ) com política de senha, restauração silenciosa de sessão no boot via cookie `HttpOnly` e modo Claro/Escuro (`ThemeStore`).
- **Dashboard (`/dashboard`):** KPIs consolidados de ocupação, receita recebida, inadimplência e despesas, gráficos reativos ao tema (Chart.js) e central de alertas no cabeçalho (faturas vencidas, contratos vencendo e reajustes pendentes).
- **Imóveis & Unidades (`/properties`):** Cadastro mestre-detalhe de imóveis (com busca automática de endereço via ViaCEP) e unidades/kitnets, gerenciamento de status, upload de anexos (incluindo laudos de vistoria `INSPECTION_IN` / `INSPECTION_OUT`) e pré-visualização segura.
- **Inquilinos & LGPD (`/tenants`):** Cadastro completo com validação estrita de CPF e telefone brasileiro, histórico de contratos e pontualidade, anonimização irreversível conforme a LGPD (`ADMIN`) e painel de provisionamento do Portal do Inquilino (`ADMIN`).
- **Contratos (`/leases`):** Criação com prevenção de dupla locação, download da minuta em PDF, rescisão com cálculo pro-rata, gaveta de reajustes e gaveta de envelopes de assinatura eletrônica vinculados ao contrato.
- **Faturas & Despesas (`/billing/invoices`, `/expenses`):** Listagem e detalhamento de faturas com valores exatos em centavos inteiros (`R$`), adição de itens extras, baixa manual protegida por `Idempotency-Key`, download de recibo em PDF e controle de despesas por categoria.
- **Manutenção (`/maintenance`):** Fluxo completo de chamados de manutenção com anexos e conclusão integrada à geração de despesa.

### Fase 2 — Gateway de Pagamentos Multi-tenant
- **Configurações de Pagamento (`/settings/payments`, `/settings/payments/mercadopago/callback`):** Seleção e configuração segura (`ADMIN`) de **Asaas API v3** ou **Mercado Pago (OAuth 2.0 + PKCE)** com validação rigorosa de URLs HTTPS, limpeza de parâmetros OAuth sensíveis e rotação de segredo de webhook.
- **Cobranças Pix e Boleto (`/billing/invoices`):** Emissão de cobrança online na fatura, exibição segura de QR Code Pix (`data:image/png;base64` validado), Pix Copia e Cola e link externo HTTPS do boleto/fatura.

### Fase 4 (Parte 1) — Portal do Inquilino Isolado
- **Acesso & Troca Obrigatória de Senha (`/portal/login`, `/portal/change-password`):** Fluxo isolado com troca obrigatória de senha temporária no primeiro acesso (`portalPasswordChangedGuard`).
- **Início do Portal (`/portal/home`):** Saudação personalizada, banner prioritário de fatura em aberto/atraso, banner de documentos aguardando assinatura eletrônica, cartões resumo (contrato, faturas, chamados) e card de preferências de notificações WhatsApp (opt-in/opt-out).
- **Faturas & 2ª Via (`/portal/invoices`):** Gaveta de detalhes com carregamento único (anti-loop), geração de 2ª via Pix/Boleto, cópia segura do código e download do recibo em PDF para faturas pagas.
- **Contrato & Manutenção (`/portal/leases`, `/portal/maintenance`):** Consulta de vigência/valores do contrato, download do contrato em PDF e abertura/acompanhamento de chamados com upload de fotos/PDFs.

### Fase 4 (Parte 2) — Notificações Automatizadas via WhatsApp
- **Configuração de Notificações (`/settings/notifications`):** Controle global (`ADMIN`) de envio via WhatsApp, alertas administrativos, janelas de lembrete de vencimento/reajuste/contrato vencendo, barra de cota mensal e botão de envio de mensagem de teste com feedback contextual.
- **Histórico de Notificações (`/notifications`):** Auditoria paginada somente leitura com filtros por status, tipo de evento (incluindo `SIGNATURE_REQUESTED` e `SIGNATURE_COMPLETED`) e destinatário, números mascarados sob LGPD, badges de template (`Pix`, `Boleto`, `Reajuste`, `Assinatura`), prévia escapada com redação de `/sign/[REDACTED]` e tradução amigável de falhas de entrega.

### Fase 5 (Parte 1) — Inteligência Financeira, Reajuste Anual & IRPF
- **Reajuste Anual de Aluguel (`LeaseReadjustmentDrawerComponent` em `/leases`):** Simulação com índices oficiais (IPCA / IGP-M) ou taxa manual, selo de piso antideflação, guarda explícita para taxa negativa (`allow_negative`) e reajuste extraordinário (< 11 meses com `force`), aplicação transacional, histórico e download do **Termo Aditivo em PDF**.
- **Inteligência Financeira (`/reports/*`):**
  - **Fluxo de Caixa (`/reports/cashflow`):** Receitas realizadas, despesas e resultado líquido mês a mês com gráfico e exportação.
  - **Rentabilidade & ROI (`/reports/profitability`):** Desempenho por imóvel e unidade/kitnet com valor estimado.
  - **Inadimplência (`/reports/delinquency`):** Faixas de atraso (*aging buckets*) e faturas em aberto.
  - **Demonstrativo Financeiro (`/reports/financial-statement`):** Extrato consolidado por período com exportação em JSON, PDF e CSV.
  - **IRPF / Carnê-Leão (`/reports/tax-summary`):** Apuração anual em horário de Brasília (BRT) com recibos e exportação segura em PDF/CSV.
  - **Índices Econômicos BCB (`/reports/economic-indices`):** Consulta de séries históricas IPCA (433) e IGP-M (189) e sincronização sob demanda (`ADMIN`).

### Fase 5 (Parte 2) — Assinatura Eletrônica Nativa Avançada
Em conformidade com a **MP nº 2.200-2/2001**, **Lei nº 14.063/2020** e **art. 784, § 4º do CPC**, com verificação de identidade via **CPF + código OTP exclusivamente via WhatsApp**, selagem **PAdES** e carimbo de tempo **RFC 3161 TSA**:
- **Gestão pela Equipe (`/signatures`, `/signatures/:id`):**
  - Listagem com filtros por tipo de documento (`LEASE_CONTRACT`, `READJUSTMENT_AMENDMENT`, `INSPECTION_REPORT`), status, filtro opcional por contrato (`?lease_id=`), progresso de signatários e selo `RFC 3161`.
  - Wizard de criação para os **3 tipos de documento** (Locador + Locatário automático + até 3 signatários adicionais entre Fiador/Testemunha, total máximo de 5 signatários com CPFs únicos), exibindo imediatamente o modal de **Links Públicos de Exibição Única** após o `201 Created`.
  - Gatilhos contextuais em **Contratos** (`Assinar Contrato` + gaveta de assinaturas), **Reajustes** (`Enviar Aditivo p/ Assinatura`) e **Anexos de Vistoria PDF** em Imóveis (`Enviar Vistoria p/ Assinatura`).
  - Tela de detalhes com hashes `SHA-256` original e final, status/autoridade/carimbo TSA em BRT, cópia e abertura do link público de verificação, trilha de auditoria cronológica em `pt-BR`, pré-visualização/download de PDFs (original e selado) e ações `ADMIN`/`MANAGER` (assinar como locador via WhatsApp OTP, gerar novo link público de exibição única, tentar selagem novamente em `SEALING` e cancelar envelope em `PENDING`).
- **Assinatura no Portal do Inquilino (`/portal/signatures`, `/portal/signatures/:id`):**
  - Lista responsiva (tabela desktop + cards mobile) com badges de ação (`Sua assinatura pendente`, `Aguardando outras partes`, `Selando documento`, `Concluído e Selado`), download rápido do PDF selado e detalhe com leitor de PDF embutido, fallback de download e assinatura via WhatsApp OTP com atualização direta da tela sem chamadas duplicadas.
- **Link Público do Signatário (`/sign/:token`):**
  - Página limpa e não autenticada para qualquer signatário (Locador, Inquilino, Fiador ou Testemunha) visualizar dados mascarados sob LGPD, ler/baixar o PDF, validar o código OTP de 6 dígitos no WhatsApp (com contador de 60s), confirmar CPF, aceitar o termo legal e baixar o PDF final selado com link direto para `/verify/:final_sha256`. Trata `404`, `410` (cancelado vs expirado) e `429` em `pt-BR`.
- **Verificador Público de Autenticidade (`/verify`, `/verify/:hash`):**
  - Validação automática pela URL do QR Code (`/verify/:hash`), consulta manual de hash SHA-256 (64 caracteres hex) e **verificação local de arquivo PDF no navegador** via `Web Crypto API` (calcula SHA-256 localmente até 15 MiB sem enviar o PDF ao servidor), indicando correspondência exata com PDF Original ou Final Selado, dados do carimbo RFC 3161 (BRT e UTC) e tabela de signatários mascarados conforme LGPD.
- **Proteção contra Re-assinatura:** Contratos, aditivos de reajuste e laudos de vistoria já assinados (`COMPLETED`) ou em andamento (`PENDING`/`SEALING`) têm o botão de nova assinatura substituído por badge/atalho direto para o envelope existente e ficam desabilitados no modal de criação (reativando automaticamente apenas se o envelope anterior for cancelado ou expirar).

### Fase 6 — Launch Readiness, Assinaturas SaaS & Produtividade Comercial
- **Assinaturas SaaS & Paywall (`/settings/plan`):** Cadastro obrigatório com CPF/CNPJ + trial gratuito de 14 dias (1 imóvel/1 unidade + contratos e faturas liberados; WhatsApp, equipe, assinaturas e importação CSV com *blur* paywall até assinatura paga), catálogo de 4 planos e checkout recorrente PCI-safe com **MercadoPago.js v2** (com auto-formatação de cartão, validade, CVV e CPF/CNPJ).
- **Empresa e Marca (`/settings/company`):** Perfil comercial com ViaCEP, CRECI, upload de logotipo em S3/R2 e preferências de exibição nos PDFs.
- **Financeiro & Locação Aprimorados:** Faturas manuais (`"Já recebi"`, IPTU, filtro `5d/10d/30d`), **Acordos de Dívida** parcelados, inquilinos PF/PJ + fiador, índice oficial **INPC**, cláusulas rápidas de contrato e status de unidade **`Aviso prévio` (`NOTICE_PERIOD`)**.
- **Onboarding, Importação & Projeções:** Card guiado *"Comece em 5 minutos"*, importador CSV de carteira com *dry-run* no Dashboard e nova aba **Projeções (12m)** (`/reports/projections`) com gráfico Chart.js e exportação CSV.

---

## 3. Padrões de Interface, Idioma e Contrato

- **Idioma da Interface (`pt-BR`):** 100% dos textos visíveis ao usuário (rótulos, badges, máscaras `CPF`/`CNPJ`/`Telefone`/`R$`, mensagens RFC 7807 traduzidas, termos legais e datas em `dd/MM/yyyy` / BRT) estão em Português do Brasil.
- **Design System Próprio:** Estética **Crisp White / Aura Noir** (com suporte a Modo Escuro `.km-dark`) construída exclusivamente com **PrimeNG 21 Design Tokens** ([`src/app/core/theme/kitmanager.preset.ts`](../src/app/core/theme/kitmanager.preset.ts)) e **SCSS modular semântico** ([`src/styles/`](../src/styles/)), sem Tailwind CSS, PrimeFlex ou Bootstrap.
- **Contrato OpenAPI 3.0:** Todas as integrações HTTP seguem rigorosamente [`openapi/openapi.yaml`](../openapi/openapi.yaml) e os tipos gerados em [`src/app/core/api/schema.d.ts`](../src/app/core/api/schema.d.ts), garantindo zero campos desconhecidos no backend Go (`DisallowUnknownFields`).
