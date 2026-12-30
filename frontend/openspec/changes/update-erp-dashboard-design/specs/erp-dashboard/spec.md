# Spec Delta

## Purpose

The ERP home dashboard gives owners an at-a-glance view of recent sales performance, today’s payment activity, latest receipts, and inventory items that need attention, using live store data.

## ADDED Requirements

### Requirement: Dashboard page heading

The dashboard SHALL show a primary title “Dashboard” (localized), the current calendar date formatted for the active locale, and a primary action to review inventory.

#### Scenario: Review inventory action

- **WHEN** the owner activates Review inventory
- **THEN** the application navigates to the inventory management route

### Requirement: Seven-day sales trend panel

The dashboard SHALL display a panel titled for sales over time with a rolling seven-day date range label, a THB sales amount axis, and one bar per day for total paid sales in that day.

#### Scenario: Populated trend

- **WHEN** paid sales exist in the last seven days
- **THEN** each day in the range shows a bar proportional to that day’s total paid amount
- **AND** amounts are formatted in THB

#### Scenario: Empty trend

- **WHEN** no paid sales exist in the last seven days
- **THEN** the panel still renders with zero-height or minimal bars
- **AND** copy indicates no sales rather than failing the page

### Requirement: Sales today summary panel

The dashboard SHALL display today’s total paid sales amount, the count of paid transactions today, and a payment-method mix visualization with per-method amount and share.

#### Scenario: Mixed payments

- **WHEN** today has paid orders with more than one payment method
- **THEN** the mix bar reflects each method’s share of today’s paid total
- **AND** each method row shows percentage and THB amount

#### Scenario: No sales today

- **WHEN** there are no paid orders today
- **THEN** totals show zero
- **AND** the payment mix area explains that there is no activity

### Requirement: Recent transactions table

The dashboard SHALL list up to four of the most recent paid transactions from today with receipt identifier, time of payment, payment method, and total in THB, plus a secondary action to view more sales activity.

#### Scenario: Transactions available

- **WHEN** at least one paid transaction exists today
- **THEN** rows are ordered from newest to oldest
- **AND** at most four rows are shown

#### Scenario: View sales action

- **WHEN** the owner activates View sales
- **THEN** the application navigates to the configured sales destination documented in the change design (reports or future sales route)

### Requirement: Stock to review panel

The dashboard SHALL list catalog variants that are out of stock or low stock (per inventory rules), showing product context and stock quantity, with a summary line counting out-of-stock and low-stock items.

#### Scenario: Stock attention items

- **WHEN** variants match out-of-stock or low-stock criteria
- **THEN** they appear in the list ordered with out-of-stock before low stock, then by ascending stock level
- **AND** the heading summary reflects the counts

#### Scenario: Healthy stock

- **WHEN** no variants require attention
- **THEN** the panel shows an empty state encouraging review from inventory

### Requirement: Dashboard data loading and errors

The dashboard SHALL load its metrics from the server and SHALL NOT block the shell while loading; failures SHALL be recoverable without a full page reload.

#### Scenario: Loading

- **WHEN** metrics are being fetched
- **THEN** panels show loading placeholders or skeletons
- **AND** previously loaded data is not required to clear

#### Scenario: API failure

- **WHEN** a metrics request fails
- **THEN** the affected panel shows an error message with a retry action
- **AND** other panels may still render if their requests succeeded