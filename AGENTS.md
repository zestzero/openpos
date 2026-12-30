# OpenPOS agent guide

Start here. Choose the row that matches your change and open only the linked section you need.
Use the [agent index](docs/agents/README.md) for additional references.

## Product

See [PRODUCT.md](PRODUCT.md) for who OpenPOS serves, what the POS must do well, and what it will not do.

## Design

See [DESIGN.md](DESIGN.md) for how POS and ERP surfaces should look, read, and behave. ERP UI follows the same tokens unless a doc says otherwise.

## Security

- Protect cashier and owner accounts, JWT sessions, and business data in PostgreSQL. Set a non-default `JWT_SECRET` outside local development.
- Money and stock integrity matter more than convenience: integer satang everywhere, ledger-derived stock, offline sync as deltas only (see [Data rules](#data-rules) and [CONTEXT.md](CONTEXT.md#non-negotiable-data-rules)).
- Checks and agent work use throwaway data. Do not point tests or smoke scripts at production databases, real customer uploads, or a person's home-directory stores.
- Deploying, rotating secrets, or changing who has access is not routine agent work.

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

## Check your work

`mise run check` (or `./scripts/check.sh`) is the one command before merge. It runs Go formatting, `go vet`, all Go tests, and the frontend Vitest suite. A green run means exit code 0.

It exercises the real codebase: Go service and handler tests run business logic (orders, inventory, auth) with fakes; frontend tests run React routes and POS contracts. It does not start PostgreSQL or the full dev stack; use [local setup](docs/agents/start-coding.md#local-setup) for manual smoke (`curl` `/health`, login flow).

These rules must stay true:

- Order totals and prices use integer satang; display formatting is separate.
- Offline orders use a stable client UUID; retries must not duplicate a sale.
- Stock changes are ledger deltas, not absolute quantity columns.

When a check fails, fix the cause and run it again. Never skip, delete, or loosen a check to make it pass.

## How we work

- One agent leads the task the person asked for; factory roles stay separate on the same change.
- One task, one branch when practical; review and the full check run before merge.
- A second agent, in a fresh session that did not write the change, reviews before merge (see `.claude/agents/reviewer.md` or an equivalent review workflow). End the final message with `Reviewed by: <agent and findings>` or `Not reviewed`. Watch for auth/RBAC gaps, satang/stock rules, and offline sync contracts—not style nits.
- After you open a pull request, read failed checks and comments, fix the cause, and continue until it is through.
- The agent merges once `mise run check` is green and review has nothing open. The person decides merge when the change touches something under [Ask first](#ask-first).
- When a person corrects you, a review finds a real problem, or a check fails for a reason you should have known, add the missing fact to the file it belongs in, in the same pull request.

## The factory

Read [factory/](factory/) for roles, workflows, and extensions. Your role page is under `factory/roles/`; pick the workflow that matches the work under `factory/workflows/`.

## Ask first

Reading, tests, builds, edits inside this repo, branches, and merges described above go without asking. Ask before deleting production or user data, sending messages on behalf of someone, spending money, deploying or changing production configuration, or changing who has access.

## Working conventions

- Use [mise.toml](mise.toml) for tools and tasks, and pnpm for frontend commands. See [local setup](docs/agents/start-coding.md#local-setup) when you need to run the app.
- Follow the checks in the relevant recipe. Run `mise run check` before merge and `mise run test` when you only need the test suites.
- Keep temporary files inside the repository unless there is a concrete, unavoidable reason to use another location.
- Keep commits atomic and use concise, imperative subjects.

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

Always use the code-review-graph MCP tools before Grep/Glob/Read to explore the codebase.
Fall back to Grep/Glob/Read only when the graph doesn't cover what you need (for example, raw text patterns).
See the [graph tools and workflow examples](docs/agents/start-coding.md#mcp-tools-code-review-graph).
