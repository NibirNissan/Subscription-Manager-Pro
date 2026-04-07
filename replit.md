# The Subspot Pro

## Overview

A full-stack **multi-tenant SaaS** subscription business management platform. Sellers register their own business, get an isolated MongoDB database per tenant, and manage subscriptions for their customers. Each seller gets a public `/portal/:sellerUsername` customer portal. Super admin has a SaaS Network view of all tenants. Multi-currency support with admin-configurable primary/secondary currencies and exchange rate (default: BDT/USD at 120). Users can toggle currencies via sidebar switch; manual toggles override IP-based detection.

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
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + @dnd-kit (drag-and-drop)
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

### Products & Categorization (Dynamic — Database-Driven)
- **Category Manager** (`/admin/categories`): Admin-only UI to create/edit/delete product categories. Each category has a name, type (Shared Account or Individual), and slot count.
- **Shared Account Categories**: Profiles grouped by Gmail account with configurable max slot count (e.g. Netflix = 5 slots). Full/Available badge uses live slot count from DB.
- **Individual Categories**: Each customer has their own subscription entry (e.g. VPN, Canva Pro, Game Top-up).
- **Dashboard tabs**: Dynamically built from live categories — "All" + each category name + "Today's Reminders". No hardcoded product names.
- **Add Subscription form**: Product dropdown fetched from categories API — shows slot info. Shared categories show Gmail + profile name fields; individual categories show optional email/password fields.
- **Shift Account button**: Shown only for shared-category products (determined at runtime from categories, not hardcoded).
- **Product-wise CSV Export**: Export buttons per section, labelled by active tab.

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
20. **Admin (Seller)**: Full access to all pages including Employees management
21. **Employee**: Dashboard + add subscriptions only
22. **Super Admin**: All admin features + SaaS Network view of all sellers

## Multi-Tenant Architecture

- **Master DB** (`MONGO_URI`): Stores `Seller`, `Employee`, `Session` documents
- **Tenant DB** (per seller): Each seller has their own MongoDB URI (`tenantMongoUri` on Seller). Stores `Subscription`, `Customer`, `FinanceRecord`, `Expense`, `PriceList`, `Product`
- **Default admin**: `tenantMongoUri = MONGO_URI` for backward compatibility
- `req.tenantDb` is set by `requireAuth` middleware by resolving seller's tenant connection
- Model factories in `lib/tenantDb.ts`: `getSubscriptionModel(db)`, `getCustomerModel(db)`, etc.
- Connection caching in `tenantDb.ts` to avoid excess connections

## Database (MongoDB)

**Master DB Models** (`artifacts/api-server/src/models/`):
- `Seller` — Business accounts with `tenantMongoUri`, `isSuperAdmin`
- `Employee` — Staff accounts with `sellerId` reference to seller
- `Session` — Database-backed auth token storage with `userType` field

**Tenant DB Models** (created via factories in `lib/tenantDb.ts`):
- `Subscription` — Subscription profiles per seller's tenant
- `FinanceRecord` — Sales log per seller's tenant
- `Expense` — Cost tracking per seller's tenant
- `Customer` — Customer archive per seller's tenant
- `PriceList` — Price items per seller's tenant
- `Product` — Shop products per seller's tenant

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

- `POST /api/auth/login` — Login (returns Bearer token, works for seller + employee)
- `POST /api/auth/logout` — Logout
- `POST /api/auth/register` — Register new seller (requires tenantMongoUri)
- `GET /api/auth/me` — Current user (includes `isSuperAdmin`)
- `GET /api/employees` — List employees (admin only)
- `POST /api/employees` — Add employee (admin only)
- `DELETE /api/employees/:id` — Remove employee (admin only)
- `GET /api/saas/sellers` — All sellers (super admin only)
- `GET /api/portal/:sellerUsername/info` — Public seller info
- `GET /api/portal/:sellerUsername/check-status` — Public status check by phone (flexible phone matching: strips to core digits, end-anchored regex, filters deleted/cancelled, returns isOneTime flag)
- `GET /api/portal/:sellerUsername/pricelist` — Public seller pricelist
- `GET /api/portal/:sellerUsername/products` — Public seller products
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
- `POST /api/subscriptions/bulk-import` — Bulk CSV import (admin only); accepts `{ rows: [] }`, returns `{ total, succeeded, failed, errors }`
- `POST /api/subscriptions/fix-phone-numbers` — Migration endpoint to fix double-prefix phone numbers in subscriptions and customers (admin only)
- `PATCH /api/sellers/branding` — Now also accepts `email` field; validates format, uniqueness, lowercases before save
- `PATCH /api/sellers/password` — Change password (admin only); bcrypt hashes with cost 12 before saving
- Login supports both bcrypt-hashed and legacy plaintext passwords (backward compatible)
- `GET /api/auth/me` — Now returns `email` field for sellers + `planStatus`, `planType`, `trialEndsAt`, `planEndsAt`, `suspended`
- `PATCH /api/saas/sellers/:id/plan` — Super admin set plan (planType, planStatus, planEndsAt)
- `POST /api/saas/sellers/:id/suspend` — Suspend seller (blocks login)
- `POST /api/saas/sellers/:id/reinstate` — Reinstate suspended seller
- `POST /api/saas/sellers/:id/impersonate` — Create impersonation session token
- `DELETE /api/saas/sellers/:id` — Delete seller (super admin only)

## Plan/Trial System

- New sellers get 30-day free trial (`planStatus: "trial"`, `trialEndsAt = now + 30 days`)
- `planStatus`: `trial` | `active` | `expired`
- `planType`: `trial` | `starter` | `standard` | `yearly` | `custom`
- Expired/trial sellers are redirected to `/pricing` if plan is expired
- `requireActivePlan` middleware returns HTTP 402 for trial/expired users on `/employees`, `/finance/partners`, `/ai/knowledge-base`
- Super admin and employees bypass plan check

## Feature Locking (Frontend)

- Pro nav items: Shop Manager, Employees, AI Support, Feature Requests shown with lock icon for trial/expired users
- **Manual Payment Workflow**: bKash/Nagad payment submission (`/payment` page), 24h waiting screen with countdown, admin approve/deny in SaaS Network → Pending Payments tab, TrxID uniqueness enforcement, denial reason shown to seller, auto plan activation on approval
- **Dynamic Payment Numbers**: GlobalSettings model stores bKash/Nagad numbers in MongoDB; `GET /api/settings/payment-numbers` (public) serves them to the payment page; admin updates via SaaS Network → Settings tab; numbers update for sellers instantly
- **Denied Payment Re-submit**: Denied sellers see reason + "Submit New Payment" button; `showResubmitForm` state shows fresh form without page reload
- Clicking a locked item opens upgrade modal with feature description and pricing CTA
- Trial banner shown in sidebar (progress bar, Upgrade Now button) and top header bar
- `/pricing` page: Starter ৳1,200/mo, Standard ৳900/mo (6-month), Best Value ৳500/mo (12-month), Custom ৳10,000 one-time
