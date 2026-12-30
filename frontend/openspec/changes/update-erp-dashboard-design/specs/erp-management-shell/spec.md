# Spec Delta

## Purpose

Owner-facing ERP routes share persistent navigation and workspace framing so every screen matches the Elyx ERP shell and leaves room for route-specific headings and content.

## ADDED Requirements

### Requirement: ERP sidebar navigation

The ERP application SHALL render a persistent left sidebar on authenticated owner routes that lists Dashboard, Products, Categories, Inventory, Sales handoff (when not yet routable), Reports, and Settings with icon+label items matching the destinations already registered in the ERP route tree.

#### Scenario: Active route highlighting

- **WHEN** the owner views any `/erp` child route
- **THEN** the sidebar marks the matching nav item as the current item
- **AND** other items appear in the default inactive style

#### Scenario: Dashboard home link

- **WHEN** the owner activates the Dashboard nav item
- **THEN** the application navigates to `/erp`

### Requirement: ERP sidebar dimensions and chrome

The sidebar SHALL use the ERP surface background, a right border, and a fixed desktop width of 232 CSS pixels, with vertical padding consistent with `design/blocks/sidebar.elyx`.

#### Scenario: Desktop layout

- **WHEN** the viewport is at least the medium breakpoint used by the current ERP layout
- **THEN** the sidebar is visible as a column on the left
- **AND** main content fills the remaining horizontal space

### Requirement: ERP utility actions in sidebar

The sidebar SHALL expose POS entry and Log out actions in a bottom group separate from primary navigation items.

#### Scenario: POS handoff

- **WHEN** the owner activates POS
- **THEN** the application navigates to the POS application entry (`/pos`)

#### Scenario: Log out

- **WHEN** the owner activates Log out
- **THEN** the authenticated session ends using the existing auth logout behavior

### Requirement: Workspace content region

The ERP layout SHALL render route content in a main workspace region without a global “Management shell” title or search header above all pages; each route supplies its own page heading inside the workspace.

#### Scenario: Dashboard route

- **WHEN** the owner opens `/erp`
- **THEN** the first visible heading in the workspace is the dashboard title from the dashboard spec
- **AND** no additional ERP-wide hero header appears above it