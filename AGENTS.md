# OpenPOS agent guide

Start here. Choose the row that matches your change and open only the linked section you need.
Use the [agent index](docs/agents/README.md) for additional references.

## Where to work

| Task | Source | Instructions and checks |
| --- | --- | --- |
| POS routing | [POS](frontend/src/pos/), [routes](frontend/src/routes/) (`pos*.tsx`) | [Routes](docs/agents/start-coding.md#routes) and [frontline UX](PRODUCT.md) |
| ERP routing | [ERP](frontend/src/erp/), [routes](frontend/src/routes/) (`erp*.tsx`) | [Routes](docs/agents/start-coding.md#routes) |
| POS or ERP UI | [Shared components](frontend/src/components/ui/), feature folders above | [Frontend](docs/agents/start-coding.md#frontend). For POS, follow [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md). |
| Go API | [Server wiring](cmd/server/bootstrap.go), `internal/{domain}/service.go` and `handler.go` | [Go endpoints](docs/agents/start-coding.md#go-endpoints) |
| SQL | [Migrations](db/migrations/), [queries](db/queries/) | [Migrations and sqlc](docs/agents/start-coding.md#migrations-and-sqlc) |
| Offline sales or adjustments | [Dexie storage](frontend/src/lib/db.ts), [POS hooks](frontend/src/pos/hooks/) | [Offline sync](docs/agents/start-coding.md#offline-sync) |
| Documentation only | The affected documents and sources for changed claims | Check links, anchors and factual claims. Run `git diff --check` on the edited files. No app setup required. |

## Data rules

Use the [domain vocabulary](CONTEXT.md#core-domain-vocabulary) and [data rules](CONTEXT.md#non-negotiable-data-rules) when changing domain behavior.

- **Product → Variant**. Sell and stock the Variant, which owns the SKU and barcode.
- Derive stock from `SUM(quantity_change)` in `inventory_ledger`. Never add a mutable stock quantity column.
- Store money as integer satang throughout the database, Go and TypeScript. Format only for display.
- Preserve each order item's sale-time price and cost snapshots so catalog edits cannot change historical reports.
- Sync offline operations as deltas. Never replace stock with an absolute value.
- Give each offline order a stable client-generated UUID. Reuse it on retries to prevent duplicate sales.

## Files that need special care

- Pair every schema migration with `.up.sql` and `.down.sql`. Production migrations are forward-only.
- Edit SQL in `db/queries/`. Run `mise run sqlc` after changes. Never edit generated `db/sqlc/` by hand.
- [frontend/src/routeTree.gen.ts](frontend/src/routeTree.gen.ts) is **hand-maintained**. Register every new route there.

## Working conventions

- Use [mise.toml](mise.toml) for tools and tasks, and pnpm for frontend commands. See [local setup](docs/agents/start-coding.md#local-setup) when you need to run the app.
- Follow the checks in the relevant recipe. Run `mise run test` for the full Go and frontend suites.
- Keep temporary files inside the repository unless there is a concrete, unavoidable reason to use another location.
- Keep commits atomic and use concise, imperative subjects.

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

Always use the code-review-graph MCP tools before Grep/Glob/Read to explore the codebase.
Fall back to Grep/Glob/Read only when the graph doesn't cover what you need (for example, raw text patterns).
See the [graph tools and workflow examples](docs/agents/start-coding.md#mcp-tools-code-review-graph).
