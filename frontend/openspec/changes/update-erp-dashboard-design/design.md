# Design

## Context

- **Design source**: `design/screens/erp-dashboard.elyx` (`dashboard` frame: `sidebar` instance + `workspace`). Panel structure lives in `design/blocks/dashboard.elyx` (`salesTrend`, `salesToday`, `recentTransactions`, `inventoryAttention`). Sidebar reference: `design/blocks/sidebar.elyx` with `shell="products"` context on related files.
- **Current code**: `ErpDashboardPage` is a single accent hero. `ErpLayout` adds a top “Management shell” header (search, POS, logout) beside a compact icon rail `ErpNav`. Reporting (`ReportDashboard` + `reporting-api`) serves **monthly** aggregates only; `internal/sales` exposes create/sync/get by id—no list or daily aggregates.
- **Tokens**: ERP Elyx tokens in `design/tokens/erp.elyx` (`background`, `surface`, `line`, `lime`, `ink`, `muted`, `divider`, `subtle`, spacing). Map to Tailwind theme extensions or component-level CSS variables in `frontend/src/app.css` where they diverge from existing shadcn tokens—prefer semantic aliases (`erp-surface`, `erp-lime`) over hard-coded RGB from the design file.

## Goals / Non-Goals

**Goals:**

- Render `/erp` workspace per Elyx layout: heading row → sales overview (trend + today side by side) → follow-up (transactions + inventory attention).
- Align ERP shell with `sidebar.elyx` for all owner ERP routes in this change.
- Deliver real metrics via new read APIs; amounts in satang end-to-end, THB display via `formatTHB` / `Intl`.
- Add `meta.code` on `design/screens/erp-dashboard.elyx#dashboard` → `frontend/src/erp/dashboard/ErpDashboardPage.tsx#ErpDashboardPage` and backlinks on shell components.

**Non-Goals:**

- Redesigning Products, Inventory, Reports, or Settings page interiors (only shell chrome changes globally).
- Sales handoff workflow or a new sales list route (nav item may remain non-link; “View sales” uses `/erp/reports` until a list exists).
- Replacing monthly reporting charts or PDF/XLSX export behavior.
- Offline/PWA dashboard caching.
- Timezone configuration UI (use server default).

## Decisions

### 1. API shape — single dashboard endpoint

**Decision**: Add `GET /api/dashboard/summary` (or `/api/erp/dashboard`) returning one JSON payload:

```json
{
  "data": {
    "trend": { "startDate", "endDate", "days": [{ "date", "totalSatang" }] },
    "today": { "totalSatang", "transactionCount", "methods": [{ "method", "totalSatang", "sharePct" }] },
    "recentTransactions": [{ "receiptId", "paidAt", "method", "totalSatang" }],
    "stockAttention": { "outOfStockCount", "lowStockCount", "items": [{ "variantId", "label", "sku", "stockLevel", "status" }] }
  }
}
```

**Rationale**: One TanStack Query on the dashboard page; atomic snapshot for “today” panels; simpler auth/RBAC check once.

**Alternatives**: Four separate endpoints—more flexible caching but more round trips and inconsistent timestamps.

**Implementation**: New `internal/dashboard` (or `internal/reporting` extension) service using sqlc:

- Aggregate paid orders by `date(paid_at)` for 7-day trend and today totals/mix (join payments / payment method).
- `ORDER BY paid_at DESC LIMIT 4` for recent today.
- Stock: join catalog variants with inventory snapshot; filter `stock_level = 0` OR (`0 < stock_level < 10`), limit list length (e.g. 5) with counts in summary.

Migration: SQL view(s) `daily_sales_summary`, `dashboard_stock_attention` if queries are heavy; otherwise inline SQL in `db/queries/dashboard.sql`.

### 2. Chart rendering — custom bars vs Recharts

**Decision**: Build the 7-day panel as semantic HTML/CSS flex bars sized by `height%` relative to max day total, matching Elyx `parts.salesDay` (not Recharts ComposedChart).

**Rationale**: Design uses fixed 354px panel with divider grid lines and pill period chip; monthly Recharts styling would fight pixel spec.

**Alternative**: Recharts `<BarChart>` with stripped axes—acceptable fallback if a11y needs an SVG chart role; document in code comment.

### 3. Shell refactor

**Decision**:

- Move POS + Logout from `ErpLayout` header into `ErpNav` bottom group (icons from `design/assets` or Lucide equivalents already used).
- Widen nav to `w-[232px]`, switch to horizontal nav rows (glyph + label) per `ui.nav` / `ui.current` styling.
- Remove `ErpLayout` header block entirely; keep `<main>` padding using `t.space.gutter` equivalent (`px-6` / `gap-6`/`gap-8` from tokens).
- Mobile: stack sidebar as collapsible drawer or retain horizontal scroll short-term—**match existing md: breakpoint behavior** but update styles; full mobile Elyx not in file—use reasonable collapse.

### 4. “View sales” destination

**Decision**: Link to `/erp/reports` with query `?from=dashboard` optional for analytics later; label stays “View sales”.

**Rationale**: No sales list route; reports is the closest owner sales insight today.

### 5. Component structure (frontend)

```
frontend/src/erp/dashboard/
  ErpDashboardPage.tsx          # layout stacks, useQuery summary
  DashboardPageHeading.tsx
  SalesTrendPanel.tsx
  SalesTodayPanel.tsx
  RecentTransactionsPanel.tsx
  StockAttentionPanel.tsx
  useDashboardSummary.ts        # query + types mirroring API
frontend/src/lib/dashboard-api.ts
```

Reuse `Card`/`Button` shadcn primitives styled to ERP corners (`rounded-[var(--erp-panel)]`). Extract shared bits (`SectionHeading`, `PaymentRow`) only if duplicated twice.

### 6. Internationalization

Add keys under `erp.dashboard.*` for panel titles, empty states, errors, column headers—not hardcoded English from Elyx sample content. Date line uses `Intl.DateTimeFormat(locale, { weekday, day, month, year })`.

### 7. Testing

- Vitest: render `ErpDashboardPage` with MSW/mock `dashboard-api`—assert panels, formatting, navigation hooks.
- Update `erp-shell.test.tsx` for removed management header and sidebar labels (“OpenPOS” brand mark per design vs current “O” circle—use design copy).
- Go: handler test for summary endpoint with fixture DB or sqlmock rows.

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| No paid orders in dev DB → empty UI | Seed-friendly tests; empty states in spec |
| Shell change breaks tests expecting search header | Update tests; search deferred (not in Elyx dashboard)—may add later to products route |
| Aggregate SQL performance | Start with indexed `paid_at`; add views if slow |
| Sidebar SVG icons | Import from `design/assets/icons` via Vite SVG or map to Lucide equivalents |

## Open Questions

_None blocking—View sales → reports and server UTC for “today” recorded as decisions above._