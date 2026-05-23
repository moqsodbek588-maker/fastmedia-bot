# Video Code Vault

A private video distribution tool where an admin uploads videos with secret codes, and anyone with a code can instantly access the video and its caption.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React + Vite + TailwindCSS + shadcn/ui

## Where things live

- DB schema: `lib/db/src/schema/videos.ts`
- API contract: `lib/api-spec/openapi.yaml`
- API routes: `artifacts/api-server/src/routes/videos.ts`
- Frontend: `artifacts/app/src/pages/`
  - `home.tsx` — public code entry page
  - `admin.tsx` — admin upload + manage page

## Architecture decisions

- Admin identity is verified server-side only: the frontend passes the Telegram user ID in the request body/query; the server checks it against the hardcoded `ADMIN_TELEGRAM_ID = "5634337045"`.
- No frontend auth gate — the UI shows the admin page to anyone, but all mutations/reads are rejected by the server unless the correct Telegram ID is provided.
- Video codes are unique (enforced by DB unique constraint + server 409 check).
- Videos are stored as URL references — no file upload/object storage needed.

## Product

- **Public view (`/`)**: Enter a secret code to unlock and watch a video with its caption.
- **Admin view (`/admin`)**: Upload new videos (code + URL + caption + Telegram ID), see all uploaded videos, delete any video.

## User preferences

- Admin Telegram user ID: 5634337045

## Gotchas

- Always run codegen after OpenAPI spec changes: `pnpm --filter @workspace/api-spec run codegen`
- `pnpm --filter @workspace/db run push` after schema changes (dev only)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
