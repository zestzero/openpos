# Proposal

## Why

The ERP home route (`/erp`) is still a placeholder hero card while `design/screens/erp-dashboard.elyx` defines the intended owner workspace: sales trends, today’s totals, recent receipts, and stock attention panels inside the ERP shell. Implementing that design closes the gap between design and product and gives owners actionable context on login instead of redirecting them to other pages for every insight.

## What Changes

- Replace `ErpDashboardPage` placeholder with the **workspace** from `design/screens/erp-dashboard.elyx` (page heading, sales overview row, follow-up row).
- Implement dashboard panels aligned with `design/blocks/dashboard.elyx` and shared ERP components/tokens (`design/tokens/erp.elyx`, `design/components/erp.elyx`, `design/components/dashboard.elyx`).
- Refactor **ERP shell chrome** (`ErpLayout`, `ErpNav`) toward `design/blocks/sidebar.elyx` as shown on the dashboard board (232px sidebar, vertical nav with glyphs, bottom POS/logout group). Remove the global “Management shell” header bar so each route owns its page heading—matching the dashboard frame and existing reports/products patterns.
- Add **backend read APIs** (or extend reporting) for dashboard metrics: rolling daily sales, today’s paid summary with payment-method mix, recent paid transactions today, and variants needing stock review.
- Wire navigation affordances from the design: “Review inventory” → inventory route; “View sales” → best available sales destination (sales handoff remains disabled until a route exists).
- Add Elyx ↔ code links (`meta.code` / `@elyx` backlinks) on the dashboard screen and key React modules.
- Update i18n strings, Vitest coverage (dashboard + adjusted shell tests), and remove obsolete placeholder copy.

## Capabilities

### New Capabilities

- `erp-management-shell`: ERP layout and persistent navigation behavior and visual structure for owner routes.
- `erp-dashboard`: ERP home dashboard content, metrics, loading/error states, and primary actions.

### Modified Capabilities

- _(none — no main specs exist under `frontend/openspec/specs/` yet)_

## Impact

- **Frontend**: `frontend/src/erp/dashboard/`, `frontend/src/erp/layout/ErpLayout.tsx`, `frontend/src/erp/navigation/ErpNav.tsx`, new dashboard subcomponents/hooks, `frontend/src/lib/` API client(s), i18n, tests.
- **Backend**: new `internal/` dashboard or reporting read models, sqlc queries/migrations if aggregates are not derivable from existing views, chi routes under authenticated ERP/reporting groups.
- **Design**: optional `meta.code` on `design/screens/erp-dashboard.elyx` / blocks (no Elyx structure changes required for implementation).
- **Dependencies**: may reuse Recharts patterns from reports for the 7-day bar trend, styled to match Elyx (not monthly report layout).

## Assumptions

- Low-stock threshold matches the inventory UI (`stockLevel` &gt; 0 and &lt; 10); out of stock is `0`.
- “Today” and rolling 7-day windows use the server’s business timezone (default UTC until a store timezone exists).
- Dashboard metrics include only **paid** orders (consistent with POS receipt completion).
- Until a dedicated sales list route exists, “View sales” navigates to `/erp/reports` or shows a non-destructive disabled state with tooltip—decision captured in `design.md`.