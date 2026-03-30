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
3. **Search Bar**: Search by phone number on dashboard, highlights matching Gmail account/profile
4. **Edit Subscriptions**: Edit button per profile to correct customer details or profile names
5. **Flexible Duration**: Subscription duration selectable from 1-12 months (expiry = startDate + months*30 days)
6. **Accrued Renewal**: Renewal adds new time on top of remaining days (not a reset)
7. **Finance/Sell Sheet**: Admin-only page with revenue tracking, expense tracking, and net profit calculation
8. **Expense Tracking**: Manually add costs/expenses (ad cost, account buying, tools, etc.)
9. **Net Profit**: Summary cards showing Gross Revenue - Total Expenses = Net Profit
10. **Marketing Archive**: Master Customer List capturing Active, Expired, and Cancelled customers
11. **De-duplication**: Same phone number won't create duplicate customers; status and lastSeen are updated instead
12. **Quick WhatsApp**: Pre-filled WhatsApp message button per profile
13. **Days Left Counter**: Supports any duration (30, 60, 90+ days)

## Database Schema

- `users` — Login accounts with role (admin/employee)
- `subscriptions` — Subscription profiles (grouped by gmail), includes expiryDate and durationMonths
- `finance_records` — Sales log for every new subscription and renewal
- `expenses` — Cost/expense tracking (ad costs, account buying, tools, etc.)
- `customers` — Permanent customer archive with status (active/expired/cancelled), firstSeen, lastSeen

## Default Login Credentials

- **Admin**: `admin` / `admin`
- **Employee**: `emp` / `emp`

## API Routes

- `POST /api/auth/login` — Login (returns Bearer token)
- `POST /api/auth/logout` — Logout (invalidates token)
- `GET /api/auth/me` — Current user
- `GET /api/subscriptions` — All family accounts (grouped by Gmail)
- `POST /api/subscriptions` — Add new subscription (with durationMonths)
- `PUT /api/subscriptions/:id` — Update subscription details
- `DELETE /api/subscriptions/:id` — Delete subscription
- `POST /api/subscriptions/:id/renew` — Renew (accrued: adds to remaining days)
- `GET /api/finance` — Finance records + expenses + net profit (admin only)
- `POST /api/finance/expenses` — Add expense (admin only)
- `DELETE /api/finance/expenses/:id` — Delete expense (admin only)
- `GET /api/customers` — Master customer list with computed status (admin only)
- `GET /api/dashboard/summary` — Stats for dashboard
