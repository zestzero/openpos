# Tasks

## 1. Design tokens and Elyx linkage

- [x] 1.1 Map `design/tokens/erp.elyx` colors/spacing used on the dashboard to CSS variables or Tailwind theme entries consumed by ERP dashboard and shell components.
- [x] 1.2 Add `meta.code` on `design/screens/erp-dashboard.elyx#dashboard` and `@elyx` backlinks on `ErpDashboardPage`, `ErpLayout`, and `ErpNav`.

## 2. Backend dashboard summary

- [x] 2.1 Add sqlc queries (and migration/views if needed) for 7-day daily paid totals, today totals with payment-method mix, four latest paid transactions today, and stock attention counts/items.
- [x] 2.2 Implement `internal/dashboard` (or reporting extension) service + chi handler `GET /api/dashboard/summary` with owner auth.
- [x] 2.3 Add Go handler/service tests covering populated, empty, and error paths.

## 3. Frontend API and types

- [x] 3.1 Add `frontend/src/lib/dashboard-api.ts` with types matching the API (amounts as integers in satang).
- [x] 3.2 Add `useDashboardSummary` TanStack Query hook with stable `['erp', 'dashboard', 'summary']` key.

## 4. ERP shell alignment

- [x] 4.1 Refactor `ErpNav` to match `design/blocks/sidebar.elyx` (232px width, logo block, vertical nav rows, bottom POS/logout).
- [x] 4.2 Remove global header from `ErpLayout`; apply workspace padding consistent with Elyx gutter spacing.
- [x] 4.3 Update `frontend/src/erp/__tests__/erp-shell.test.tsx` for new chrome (no management shell header; sidebar actions).

## 5. Dashboard UI

- [x] 5.1 Replace `ErpDashboardPage` layout with workspace sections from `design/screens/erp-dashboard.elyx` (heading, sales overview row, follow-up row).
- [x] 5.2 Implement `SalesTrendPanel`, `SalesTodayPanel`, `RecentTransactionsPanel`, and `StockAttentionPanel` per `design/blocks/dashboard.elyx`.
- [x] 5.3 Wire actions: Review inventory → `/erp/inventory`; View sales → `/erp/reports`; loading/error/retry per panel or page.
- [x] 5.4 Add i18n strings in `en.ts` / `th.ts`; remove obsolete placeholder dashboard description.

## 6. Verification

- [x] 6.1 Add Vitest coverage for `ErpDashboardPage` (mocked summary data, empty states, error retry).
- [x] 6.2 Run `mise run test` and `pnpm --dir frontend test` for affected packages.
- [x] 6.3 Visual check: compare `/erp` to `elyx render design/screens/erp-dashboard.elyx --ref dashboard` at desktop width.