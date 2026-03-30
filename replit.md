# The Subspot Pro

## Overview

A full-stack subscription business management web app for managing family account subscriptions with role-based access control.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 with Bearer token auth (in-memory token store)
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui
- **Routing**: Wouter
- **State**: TanStack Query

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── subspot-pro/        # React+Vite frontend (served at /)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application Features

1. **Login & Roles**: Admin (full access) and Employee (dashboard + add customers only)
2. **5-Profile Dashboard**: Family accounts grouped by Gmail, 5 slots per Gmail
3. **Automated Expiry**: 30-day auto-expiry, Days Left countdown, expired rows highlighted RED
4. **Finance/Sell Sheet**: Admin-only page tracking all sales with monthly revenue totals
5. **Marketing Archive**: Master Customer List with "Copy All Numbers" button
6. **Quick WhatsApp**: Pre-filled WhatsApp message button per profile

## Database Schema

- `users` — Login accounts with role (admin/employee)
- `subscriptions` — Subscription profiles (grouped by gmail)
- `finance_records` — Sales log for every new subscription and renewal
- `customers` — Permanent customer archive (never deleted)

## Default Login Credentials

- **Admin**: `admin` / `admin`
- **Employee**: `emp` / `emp`

## API Routes

- `POST /api/auth/login` — Login
- `POST /api/auth/logout` — Logout
- `GET /api/auth/me` — Current user
- `GET /api/subscriptions` — All family accounts (grouped by Gmail)
- `POST /api/subscriptions` — Add new subscription
- `PUT /api/subscriptions/:id` — Update subscription
- `DELETE /api/subscriptions/:id` — Delete subscription
- `POST /api/subscriptions/:id/renew` — Renew + log finance record
- `GET /api/finance` — Finance records + revenue (admin only)
- `GET /api/customers` — Master customer list (admin only)
- `GET /api/dashboard/summary` — Stats for dashboard
