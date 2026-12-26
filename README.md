# LendLoop — Neighborhood Tool-Lending Board with Automated Workflows

> *"Borrow what you need. Lend what you don't."*

**LendLoop** is a neighborhood-scale tool-lending platform built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, **TypeScript**, **Clerk v7** (Authentication), **Convex 1.49** (Reactive Database, HTTP Actions & Internal Functions), and **n8n** (Workflow Automation), tested with **Node 24 / `node --test`**.

It pairs a privacy-first public catalog with server-enforced Role-Based Access Control (RBAC), fail-closed HMAC-SHA256 webhook verification over raw request bytes, loan state machine & overlap guards, and idempotent daily overdue reminders.

---

## Architecture & Tech Stack

```text
   ┌──────────────────────────────────────────────────────┐
   │             Next.js 16 App Router (React 19)         │
   │    Tailwind CSS v4 · TypeScript · Lucide · proxy.ts  │
   └────────────────────────┬──────────────────────▲──────┘
                            │                      │
                            ▼                      │
                 ┌────────────────────┐            │
                 │  Clerk v7 Auth     │            │ Realtime Queries
                 │  (JWT: "convex")   │            │ & Mutations
                 └──────────┬─────────┘            │
                            │ Verified Identity    │
                            ▼                      │
   ┌───────────────────────────────────────────────┴──────┐
   │               Convex 1.49 Backend Engine             │
   │  - Public data-minimized catalog query               │
   │  - Server-side RBAC (user / admin)                   │
   │  - Loan state machine & date-overlap checks          │
   │  - internalQuery / internalMutation boundaries       │
   │  - Web Crypto HMAC-SHA256 sign & verify              │
   │  - HTTP Actions + idempotent automationLogs          │
   └────────────────────────┬──────────────────────▲──────┘
                            │                      │
   POST N8N_NOTIFICATION_   │                      │ GET  /api/overdue-loans (Bearer)
   WEBHOOK_URL              │                      │ POST /api/n8n/reminder-callback
   X-LendLoop-Signature     │                      │      X-N8N-Signature (raw JSON HMAC)
   (loan.created/approved/  │                      │      idempotencyKey
    declined/returned)      ▼                      │
   ┌───────────────────────────────────────────────┴──────┐
   │                n8n Workflow Automation               │
   │  1. request-notification-workflow.json               │
   │     rawBody HMAC (timingSafeEqual) -> route -> 200   │
   │  2. overdue-reminders-workflow.json                  │
   │     Schedule 09:00 -> fetch -> notify -> write-back  │
   │  3. error-workflow.json                              │
   │     errorTrigger -> redacted structured error log    │
   └──────────────────────────────────────────────────────┘
```

### Tech Stack
- **Frontend**: Next.js 16 (`16.4.5`, App Router, `src/proxy.ts`), React 19 (`19.3.0`), Tailwind CSS v4, TypeScript 5, `lucide-react`, `date-fns`
- **Authentication**: Clerk v7 (`@clerk/nextjs`) with a `"convex"` JWT template
- **Backend & DB**: Convex (`1.49.0`) with `internalQuery` / `internalMutation` isolation, HTTP Actions (`.convex.site`), and Web Crypto HMAC-SHA256
- **Automation**: Self-hosted n8n (`docker.n8n.io/n8nio/n8n:1.82.3`, pinned image tag in [docker-compose.yml](./docker-compose.yml))
- **Testing**: Node 24 built-in test runner (`node --test`)

---

## Security & Data-Minimization Decisions

1. **Public Catalog Data Minimization**:
   - Anonymous and unauthenticated visitors only receive strictly non-PII listing metadata (`name`, `category`, availability status).
   - Lender names, emails, Clerk user IDs, addresses, and borrowing histories are stripped server-side inside Convex before returning responses.
2. **Server-Enforced Role-Based Access Control (RBAC)**:
   - Authorization is enforced inside Convex queries/mutations (never solely hidden in the UI).
   - `user`: Manages their own tool listings and approves/declines/marks returned loans targeting their own tools.
   - `admin`: Can remove non-compliant listings, oversee active/overdue loans, and toggle trusted-lender badges.
3. **Fail-Closed Bi-Directional HMAC-SHA256**:
   - **Zero hardcoded secrets anywhere** (no fallback secret in Convex, Docker Compose, or n8n). Missing `N8N_SHARED_SECRET` fails closed with an error.
   - **Convex -> n8n**: Dispatches `POST ${N8N_NOTIFICATION_WEBHOOK_URL}` for `loan.created`, `loan.approved`, `loan.declined`, and `loan.returned` signed with `X-LendLoop-Signature` (Web Crypto HMAC-SHA256 hex).
   - **n8n Webhook Verification**: Uses Webhook v2 `options.rawBody: true`, reads the exact raw request bytes, checks strict 64-char hex format, verifies with `crypto.timingSafeEqual`, parses the verified raw bytes, applies data minimization, and responds explicitly (`200` / `400` / `401` / `500`).
   - **n8n -> Convex**: `GET ${CONVEX_HTTP_URL}/api/overdue-loans` authenticates with `Authorization: Bearer ${N8N_SHARED_SECRET}`; `POST ${CONVEX_HTTP_URL}/api/n8n/reminder-callback` verifies `X-N8N-Signature` against the exact raw JSON body string (`payloadString`) signed in n8n.
4. **Internal Function Isolation**:
   - Automation fetch/write-back and outgoing webhook dispatch use Convex `internalQuery` / `internalMutation` so clients cannot invoke privileged backend helpers directly.
5. **Log Redaction & Error Observability**:
   - Notification and overdue reminder nodes log minimal structured JSON (masking borrower emails and never outputting `N8N_SHARED_SECRET`).
   - [n8n/error-workflow.json](./n8n/error-workflow.json) captures execution failures, redacts bearer tokens and 64-char hex digests, and emits structured `console.error` telemetry ready to wire to Slack/Discord/Email/PagerDuty.

---

## State Machine, Overlap & Idempotency Guarantees

- **Loan Lifecycle Events**: Every transition is emitted via webhook with a strict event enum:
  `loan.created` -> `loan.approved` / `loan.declined` -> `loan.returned`.
- **Overlap & Transition Guards**: Concurrent or invalid transitions and overlapping approved loan date ranges are guarded server-side inside Convex mutations.
- **Idempotent Overdue Write-Backs**:
  - The daily `0 9 * * *` workflow dispatches the reminder notice **before** calling back into Convex.
  - It builds a deterministic UTC key: `overdue-${loanId}-${YYYY-MM-DD}`.
  - Convex records the key in `automationLogs` so retries or duplicate schedule triggers never double-increment reminder counts.
- **Retries**: Delivery and HTTP nodes enable `retryOnFail` (`maxTries: 3`, `waitBetweenTries: 1000–2000ms`).

---

## Local Setup & Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure `.env.local` and `.env`
Copy [`.env.example`](./.env.example) to both `.env.local` (Next.js) and `.env` (Docker Compose for n8n):
```bash
cp .env.example .env.local
cp .env.example .env
```

Generate a strong shared secret:
```bash
openssl rand -hex 32
```

Required environment variable names (kept 100% consistent across Next.js, Convex, Docker Compose, and n8n):

| Variable | Where to Set | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk publishable key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk secret key |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Issuer URL from Clerk `"convex"` JWT template |
| `ADMIN_CLERK_IDS` | Convex env *(optional)* | Comma-separated Clerk user IDs for admin role bootstrap |
| `CONVEX_DEPLOYMENT` | `.env.local` | Convex deployment identifier (written by `npx convex dev`) |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex client URL (`.convex.cloud`) |
| `CONVEX_HTTP_URL` | Docker Compose `.env` | Convex HTTP Actions base URL (`.convex.site`) |
| `N8N_SHARED_SECRET` | Convex env & Docker Compose `.env` | Required HMAC-SHA256 & Bearer shared secret (fail closed) |
| `N8N_NOTIFICATION_WEBHOOK_URL` | Convex env | Target n8n POST URL (`.../webhook/lendloop-request-event`) |

### 3. Configure Clerk JWT Template (`"convex"`)
1. In the **Clerk Dashboard**, go to **JWT Templates** -> **New template** -> select **Convex** and keep the template name **`convex`**.
2. Copy the **Issuer** URL (e.g., `https://your-instance.clerk.accounts.dev`).
3. Set that value as `CLERK_JWT_ISSUER_DOMAIN` in Convex (Step 5).

### 4. Start Convex & Regenerate Generated Types
Run Convex in development mode:
```bash
npx convex dev
```
This pushes your schema/functions and regenerates `convex/_generated/` against your live deployment. Leave it running in its own terminal, and note your `.convex.site` URL for `CONVEX_HTTP_URL` in `.env`.

### 5. Set Convex Environment Variables
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-instance.clerk.accounts.dev"
npx convex env set N8N_SHARED_SECRET "<your-generated-hex-secret>"
npx convex env set N8N_NOTIFICATION_WEBHOOK_URL "http://localhost:5678/webhook/lendloop-request-event"

# Optional: comma-separated Clerk user IDs to bootstrap admin access
npx convex env set ADMIN_CLERK_IDS "user_2abc...,user_2def..."
```

> **Localhost Note:** When Convex Cloud dispatches webhooks to a locally running n8n container, expose `http://localhost:5678` through a tunnel (e.g., Cloudflare Tunnel or ngrok) and set `N8N_NOTIFICATION_WEBHOOK_URL` to `<tunnel-url>/webhook/lendloop-request-event`.

### 6. Assign the `admin` Role
Admin privileges are granted when either of the following is true:
1. **Clerk JWT Claim**: Add `publicMetadata.role = "admin"` to the user in Clerk Dashboard (and ensure the `"convex"` JWT template maps `publicMetadata` / role claim), **or**
2. **Allowlist Bootstrap**: Add the user's Clerk ID to `ADMIN_CLERK_IDS` via `npx convex env set ADMIN_CLERK_IDS "user_..."`.

### 7. Start n8n & Import Workflows (Error Workflow First)
```bash
docker compose up -d
```
`docker-compose.yml` pins `docker.n8n.io/n8nio/n8n:1.82.3` (upgrade intentionally after testing workflow compatibility), enables `NODE_FUNCTION_ALLOW_BUILTIN=crypto`, sets `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`, and mounts `./n8n` read-only at `/workflows`.

Open **`http://localhost:5678`** and import the workflows in this order:
1. **First**, import [`n8n/error-workflow.json`](./n8n/error-workflow.json), save it, and copy its numeric/string workflow ID from the browser URL.
2. **Next**, import:
   - [`n8n/request-notification-workflow.json`](./n8n/request-notification-workflow.json)
   - [`n8n/overdue-reminders-workflow.json`](./n8n/overdue-reminders-workflow.json)
3. In both imported workflows, open **Settings -> Error Workflow**, select **LendLoop - Error Handler Workflow** (replacing `REPLACE_WITH_IMPORTED_ERROR_WORKFLOW_ID`), save, and activate them.

*(Both notification steps and the error alert sink ship as structured `console.log` / `console.error` mock nodes ready to swap for SMTP, Resend, SendGrid, Slack, or Discord.)*

### 8. Run the App, Tests, Typecheck, Lint & Build
```bash
npm run dev
npm test
npx tsc --noEmit
npx eslint .
npm run build
```
Open **`http://localhost:3000`** in your browser.

---

## Webhook & HTTP Endpoint Contract

| Direction | Endpoint | Auth Header | Payload / Response |
| --- | --- | --- | --- |
| Convex -> n8n | `POST ${N8N_NOTIFICATION_WEBHOOK_URL}` (path: `lendloop-request-event`) | `X-LendLoop-Signature` (HMAC-SHA256 hex of raw body) | `{ event, loanId, status, toolName, lenderClerkId, borrowerClerkId, startDate, endDate, timestamp }` |
| n8n -> Convex | `GET ${CONVEX_HTTP_URL}/api/overdue-loans` | `Authorization: Bearer ${N8N_SHARED_SECRET}` | `{ success: true, count, data: [{ loanId, toolName, dueDate, borrowerName, borrowerEmail, lenderName, reminderCount }] }` |
| n8n -> Convex | `POST ${CONVEX_HTTP_URL}/api/n8n/reminder-callback` | `X-N8N-Signature` (HMAC-SHA256 hex of exact raw JSON string) | `{ loanId, idempotencyKey, summaryMessage }` |

---

## Production Readiness Considerations

1. **Real Notification Delivery & Secret Rotation**:
   - Replace the mock/log notification nodes in `n8n/` with a transactional provider (Resend, Postmark, SendGrid, Slack) and establish periodic rotation for `N8N_SHARED_SECRET`.
2. **Queue Buffering & Rate Limiting**:
   - For high loan volume, buffer outgoing webhooks through a durable queue (e.g., SQS or BullMQ) ahead of n8n to absorb bursts and third-party API throttling.
3. **Hardened Alerting & Audit Trails**:
   - Wire `n8n/error-workflow.json` to PagerDuty/Slack and maintain immutable audit records for admin moderation actions.
4. **End-to-End Verification & Backups**:
   - Add Playwright E2E tests confirming zero PII leaks in unauthenticated catalog responses and configure automated encrypted backups for `n8n_data` plus Convex point-in-time recovery.
5. **Pin & Upgrade Dependencies Deliberately**:
   - The n8n image tag in `docker-compose.yml` (`1.82.3`) is pinned for reproducibility; review n8n breaking changes (especially Code node sandbox flags and binary buffer APIs) before bumping.
