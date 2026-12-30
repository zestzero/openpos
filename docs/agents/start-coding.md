# OpenPOS development reference

[AGENTS.md](../../AGENTS.md) is the entry point. Use individual sections below as needed.

[SQL](#migrations-and-sqlc) · [Routes](#routes) · [Frontend](#frontend) · [Go](#go-endpoints) · [Offline sync](#offline-sync) · [Local setup](#local-setup) · [Graph tools](#mcp-tools-code-review-graph)

## Migrations and sqlc

1. For a schema change, run `migrate create -ext sql -dir db/migrations -seq {name}` with a descriptive name. Write both `.up.sql` and `.down.sql`. Apply the new migration to local PostgreSQL with `mise run migrate`. Production migrations move forward only.
2. Edit [db/queries/{domain}.sql](../../db/queries/) with sqlc annotations such as `-- name: GetOrder :one`. Use `:many`, `:exec` or `:execresult` as appropriate. A query-only edit needs no new migration.
3. Run `mise run sqlc` after changing queries or their schema. Review changes in [db/sqlc/](../../db/sqlc/) alongside the SQL. Never edit generated files by hand.
4. Run `go test ./...`. For sales changes, check inventory movements and historical reporting against the order item snapshots.

## Routes

1. Define the TanStack route in [frontend/src/routes/](../../frontend/src/routes/). Match the parent and `beforeLoad` access guard of a sibling route. Check [root redirects](../../frontend/src/routes/__root.tsx) for login and role changes.
2. Import the route and add it to the correct parent's children in [routeTree.gen.ts](../../frontend/src/routeTree.gen.ts). The tree is hand-maintained. [Vite](../../frontend/vite.config.ts) has no router plugin to register files automatically.
3. For POS, follow [PRODUCT.md](../../PRODUCT.md). Keep selling easy to reach and preserve the current order across navigation. For visual changes, also follow [DESIGN.md](../../DESIGN.md).
4. Cover direct navigation and redirects in [route tests](../../frontend/src/routes/__tests__/). Run `pnpm --dir frontend test -- --run` and `pnpm --dir frontend build`.

## Frontend

- Keep route files thin. Put React function components in [pos/](../../frontend/src/pos/) or [erp/](../../frontend/src/erp/), shared hooks in [hooks/](../../frontend/src/hooks/) and API clients in [lib/](../../frontend/src/lib/).
- Use TanStack Query for server state and strict TypeScript types matching Go JSON responses. Use [formatCurrency](../../frontend/src/lib/formatCurrency.ts) to display satang as Thai baht.
- Use [shadcn/ui primitives](../../frontend/src/components/ui/) instead of direct Radix imports. Define Tailwind v4 theme tokens in CSS with `@theme`.
- Keep POS wording short and Thai by default, with an English fallback. Use [POS copy](../../frontend/src/pos/lib/copy.ts), [product rules](../../PRODUCT.md) and the [design system](../../DESIGN.md).
- Add Vitest coverage near the feature. Run `pnpm --dir frontend test -- --run` and `pnpm --dir frontend build` for UI, type or contract changes.

## Go endpoints

1. Put application logic under `internal/{domain}/`. Use a lowercase singular package name. Inject dependencies through constructors and call other domain services directly in process.
2. For persistence changes, follow [Migrations and sqlc](#migrations-and-sqlc). Pass `context.Context` first to services and database calls. Return errors with operation context and `%w` rather than panicking.
3. Use chi and `encoding/json` in `handler.go`. Follow existing HTTP status conventions. Mount the domain router in [bootstrap.go](../../cmd/server/bootstrap.go). Check JWT and role middleware there as well as frontend guards when changing access.
4. Add table-driven service tests and `httptest` handler tests. Format with `gofmt`, then run `go vet ./...`, `go test ./...` and `go build ./cmd/server`.

## Offline sync

- **Orders** — The [root route](../../frontend/src/routes/__root.tsx) mounts `PosOrderSync` for `/pos` and paths starting with `/pos/`. It calls `useSync('orders')`. A cashier can sync paid orders without opening inventory.
- **Stock adjustments** — The [inventory route](../../frontend/src/routes/pos.inventory.tsx) calls `useSync('adjustments')`.
- [useSync.ts](../../frontend/src/pos/hooks/useSync.ts) runs the selected queue when online. Check [order payloads](../../frontend/src/pos/hooks/syncContract.ts) against [POST /api/orders/sync](../../internal/sales/handler.go) and [adjustment payloads](../../frontend/src/lib/api.ts) against [POST /api/inventory/sync](../../internal/inventory/handler.go).
- Trace persistence from [Dexie](../../frontend/src/lib/db.ts) through [useOfflineOrders](../../frontend/src/pos/hooks/useOfflineOrders.ts) or [useOfflineAdjustments](../../frontend/src/pos/hooks/useOfflineAdjustments.ts). For offline page loads, check the [service worker](../../frontend/public/sw.js) and its cached navigation fallback.
- Test online success, offline queueing and retry after reconnect. Verify the same client UUID cannot duplicate a sale and stock changes remain deltas. Run `mise run test` for both client and server.

## Local setup

Use this section when you need a running app. [mise.toml](../../mise.toml) defines tool versions, local environment defaults and tasks.

1. Install the configured tools with `mise install`.
2. Start local PostgreSQL with `mise run db` (Podman Compose) or `docker compose up -d db` (Docker Compose).
3. Run `mise run migrate` against your local `DATABASE_URL`.
4. Run `mise run dev` for the API and Vite together, or use `mise run backend` and `mise run frontend` in separate terminals.
5. Check `curl -s http://localhost:8080/health` and open [the login page](http://localhost:5173/login). For a local test owner, see the [registration example](../../README.md#verify-setup).

Use an explicit `JWT_SECRET` outside local development. Check [server configuration](../../internal/config/config.go) for environment defaults and [README.md](../../README.md#quick-start) for the Docker stack.

## Exploration tools

If the graph MCP is unavailable, use targeted reads of the paths in the [task map](../../AGENTS.md#where-to-work) and [repository guide](../repo-understanding.md).

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### Why Use the Code-Review-Graph

The codebase has both frontend and backend components with complex interdependencies:

- **Frontend**: React components, hooks, routes, API clients, service workers
- **Backend**: Go services, handlers, database queries, migrations
- **Offline**: IndexedDB syncing, delta operations, service workers

Blindly exploring with `grep` or `glob` leads to:

1. **Token waste**: Reading entire files when you only need a function signature
2. **Missed context**: Manual scanning misses indirect dependencies (e.g., a handler that calls a service)
3. **Incomplete impact analysis**: You might fix a bug in one place but miss 5 other call sites
4. **Broken tests**: Changes that look local can affect distant tests you didn't know existed
5. **Architecture blindness**: No visibility into which code communities are tightly coupled

The graph solves all of this by pre-computing:

- **Call graphs**: Who calls what, and in what order (flows)
- **Import chains**: Dependency relationships across files and packages
- **Test coverage**: Which tests exercise which code (critical for ensuring changes don't break things)
- **Communities**: Logical groupings of related code (helps you understand architecture)
- **Hotspots**: Hub nodes with high connectivity (changes here have wide blast radius)
- **Bridge nodes**: Code that sits between communities (critical for stability)

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes` or `query_graph` instead of Grep
  - Example: Looking for where authentication is handled? Search for "auth" nodes instead of grepping
  - Much faster and returns structured relationships, not just raw text matches
- **Understanding impact**: `get_impact_radius` instead of manually tracing imports
  - Example: You changed a service function. How many call sites are affected? The graph tells you immediately
- **Code review**: `detect_changes` + `get_review_context` instead of reading entire files
  - Example: A PR changes 5 files. Instead of reading all 5, the graph shows what actually changed and what depends on it
- **Finding relationships**: `query_graph` with callers_of/callees_of/imports_of/tests_for
  - Example: Finding who calls a function? Don't manually search — use callers_of
- **Architecture questions**: `get_architecture_overview` + `list_communities`
  - Example: "How is the auth flow structured?" The graph shows the full execution path with call chains
- **Refactoring**: `refactor_tool` mode="rename" or mode="dead_code"
  - Example: Renaming a function? Preview shows every location that needs updating
- **Debugging**: `traverse_graph` to understand code flow around an error
  - Example: "This API call fails, what calls it and what does it call?" Traverse the graph to see the context

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need (e.g., searching raw text patterns).

### Key Tools

| Tool | Use when | Example |
|------|----------|---------|
| `detect_changes` | Reviewing code changes — gives risk-scored analysis | PR review: what changed and what's the blast radius? |
| `get_review_context` | Need source snippets for review — token-efficient | Showing snippets alongside impact analysis |
| `get_impact_radius` | Understanding blast radius of a change | Changing inventory ledger logic → what calls this? |
| `get_affected_flows` | Finding which execution paths are impacted | Changed product service → which user flows break? |
| `query_graph` | Tracing callers, callees, imports, tests, dependencies | Find all tests for a handler, all handlers in a service |
| `semantic_search_nodes` | Finding functions/classes by name or keyword | Search "sync" to find offline sync logic |
| `get_architecture_overview` | Understanding high-level codebase structure | Visualize frontend vs backend structure |
| `list_communities` | Finding logical code groupings | Which files belong together? |
| `get_hub_nodes_tool` | Finding architectural hotspots | Which functions have the most dependencies? |
| `get_bridge_nodes_tool` | Finding code that connects communities | Which functions sit between frontend/backend? |
| `refactor_tool` (rename) | Planning renames with full-codebase awareness | Rename function, preview all locations that need updating |
| `refactor_tool` (dead_code) | Finding unused functions and classes | What code can safely be deleted? |
| `traverse_graph` | Free-form exploration from a starting point | "Start from this error handler, what does it call?" |

### Workflow Patterns

#### Pattern 1: Code Review
1. Run `detect_changes` to see what changed and impact score
2. Run `get_review_context` to get risk-scored review guidance
3. Use `get_affected_flows` to see which user flows are impacted
4. Use `query_graph` pattern="tests_for" to verify test coverage

#### Pattern 2: Understanding a Feature
1. Use `semantic_search_nodes` to find main entry point (e.g., handler or component)
2. Use `query_graph` pattern="callees_of" to see what it calls
3. Use `get_flow_tool` to understand the full execution path
4. Use `get_affected_flows` to see which other features depend on this code

#### Pattern 3: Debugging a Bug
1. Use `semantic_search_nodes` to find the buggy function
2. Use `query_graph` pattern="callers_of" to see who calls it
3. Use `query_graph` pattern="tests_for" to see tests that exercise it
4. Use `traverse_graph` with the bug location to understand context

#### Pattern 4: Making a Safe Change
1. Run `get_impact_radius` to see direct and indirect impacts
2. Use `query_graph` pattern="tests_for" to ensure you have test coverage
3. Run `detect_changes` to get a risk assessment before committing
4. Use `refactor_tool` mode="rename" if renaming code

#### Pattern 5: Architectural Questions
1. Run `get_architecture_overview` to see community structure
2. Use `list_communities` to find related code groups
3. Use `get_surprising_connections_tool` to find unexpected cross-community coupling
4. Use `get_bridge_nodes_tool` to find critical connection points

### Graph Maintenance

The graph auto-updates on file changes. But if you need to manually refresh:

```bash
# Rebuild the entire graph (slower, but catches everything)
code-review-graph build --full

# Incremental update (faster, only changed files)
code-review-graph build --incremental
```

For large repos, use the MCP tools which handle updates automatically.
