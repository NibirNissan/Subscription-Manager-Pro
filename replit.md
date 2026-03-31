# The Subspot Pro

## Overview

A full-stack subscription business management web app for managing family account subscriptions with role-based access control. Supports multiple products (Netflix, Prime Video, Canva, etc.) with product-based categorization. All currency in ৳ BDT.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 with Bearer token auth (MongoDB-backed sessions)
- **Database**: MongoDB Atlas + Mongoose (connected via `MONGO_URI` env var)
- **Validation**: Zod (`zod/v4`)
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui
- **Routing**: Wouter
- **State**: TanStack Query

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server
│   └── subspot-pro/        # React+Vite frontend (served at /)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   └── api-zod/            # Generated Zod schemas from OpenAPI
├── scripts/
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application Features

### Products & Categorization
- **Shared Account Products**: Netflix (5 profiles/Gmail), Prime Video (6 profiles/Gmail) — grouped by Gmail with slot counters
- **General Tools**: Canva Pro, ChatGPT, YouTube Premium, Spotify, Microsoft 365, VPN, Other — displayed as individual subscription cards
- **Individual with Account**: Netflix Crack — individual subscriptions (not grouped by Gmail) but captures account email + password
- **Product tabs on Dashboard**: All, Netflix, Prime Video, Netflix Crack, General Tools, Today's Reminders
- **Product-wise CSV Export**: Separate export buttons per product tab section

### Dashboard
1. **Device Name**: Captured and displayed for every subscription
2. **Search by phone**: Highlights matching profiles and Gmail accounts
3. **Edit Subscription**: Edit profile name, customer name, WhatsApp, device name, price
4. **Flexible Duration**: 1-12 months (expiry = startDate + months × 30 days)
5. **Late Payment Renewal**: Renewal adds days from original expiry date, not from payment date (supports negative days)
6. **Add Extra Days**: Free time compensation for account issues
7. **Shift Account**: Move a user's profile and remaining days to a different Gmail (shared products only)
8. **Days Left Counter**: Shows "Expired Xd ago" for negative days

### Finance Page
9. **Currency**: All amounts in ৳ BDT
10. **Expense Tracking**: Manual expense entry (Ad Cost, Account Buying, Tools, Other)
11. **Net Profit**: Monthly and All-Time (Revenue − Expenses)
12. **Search & Filter**: Search by customer name/Gmail, filter by date range (This Month, Last Month), filter by product
13. **Pagination**: 20 records per page
14. **CSV Export**: Download all finance records as CSV
15. **Revenue Charts**: Bar chart (last 6 months revenue) and Pie chart (revenue by product) using Recharts

### Master Customer List
15. **Purchase Count**: Tracks total purchases per phone number (e.g. "3x")
16. **Last Product**: Shows which product the customer last purchased
17. **Delete**: Admin can delete customers from the list
18. **CSV Export**: Download customer list as CSV
19. **De-duplication**: Same phone number updates existing customer record

### Auth & Roles
20. **Admin**: Full access to all pages
21. **Employee**: Dashboard + add subscriptions only

## Database (MongoDB)

Models in `artifacts/api-server/src/models/`:
- `User` — Login accounts with role (admin/employee)
- `Subscription` — Subscription profiles with product, gmail, profileName, deviceName, expiryDate, durationMonths, accountPassword
- `FinanceRecord` — Sales log with product field for every transaction
- `Expense` — Cost/expense tracking (ad costs, account buying, tools, etc.)
- `Customer` — Permanent archive with purchaseCount, lastProduct, status, firstSeen, lastSeen
- `Session` — Database-backed auth token storage (persists across server restarts/autoscale)

Connection: `artifacts/api-server/src/models/db.ts` — uses `process.env.MONGO_URI` with TLS enabled
IDs: MongoDB ObjectId strings (not numeric)

## Theme (Dark Premium SaaS)
- **Background**: Deep charcoal `#0B0F1A` (`hsl(228, 30%, 7%)`)
- **Primary accent**: Indigo `#6366F1` (`hsl(239, 84%, 67%)`) with gradient (indigo → violet)
- **Cards**: Glassmorphism effect (translucent dark + backdrop blur + thin slate-800 border + subtle indigo glow)
- **Sidebar**: Glass effect with gradient (dark navy → deep indigo)
- **Buttons**: Gradient (indigo → violet), rounded-xl, shadow glow
- **Stats cards**: Gradient backgrounds with thin border-slate-800 and soft indigo glow on hover
- **Chart colors**: Indigo-first palette (`#6366f1`, `#06b6d4`, `#8b5cf6`, `#10b981`, `#ec4899`)
- **Font**: Inter

## Default Login Credentials

- **Admin**: `admin` / `admin`
- **Employee**: `emp` / `emp`

## API Routes

- `POST /api/auth/login` — Login (returns Bearer token)
- `POST /api/auth/logout` — Logout
- `GET /api/auth/me` — Current user
- `GET /api/subscriptions` — Returns { sharedAccounts, generalSubscriptions }
- `POST /api/subscriptions` — Add subscription (with product, deviceName)
- `PUT /api/subscriptions/update-account` — Batch update account email/password for all subs in a group (admin only)
- `PUT /api/subscriptions/:id` — Update subscription (customer-specific fields only)
- `DELETE /api/subscriptions/:id` — Delete subscription
- `POST /api/subscriptions/:id/renew` — Renew (accrued: adds from original expiry)
- `POST /api/subscriptions/:id/add-days` — Add free extra days (admin only)
- `POST /api/subscriptions/:id/shift` — Move to different Gmail (admin only)
- `GET /api/finance` — Revenue, expenses, net profit (admin only)
- `POST /api/finance/expenses` — Add expense (admin only)
- `DELETE /api/finance/expenses/:id` — Delete expense (admin only)
- `DELETE /api/finance/records/:id` — Delete finance record (admin only)
- `GET /api/customers` — Customer list with purchaseCount, lastProduct (admin only)
- `DELETE /api/customers/:id` — Delete customer (admin only)
- `GET /api/dashboard/summary` — Stats with productCounts breakdown
