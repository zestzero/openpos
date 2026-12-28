# POS checkout UI update

Use the [Elyx checkout board](../../../design/screens/pos-checkout-flow.elyx) as the visual reference for the phone-first POS. Deliver home, stock, browse, cart, cash payment and receipt as the first release. Carry the existing PromptPay capability into the redesigned screens and deliver slip review in a follow-up release. The rendered board uses 390 × 800 artboards. Use fluid layouts that also work at 320px and on wider cashier screens.

## Screen map

| Elyx screen | OpenPOS implementation |
| --- | --- |
| `landing` | Make `/pos` the task picker with Start sale and Manage stock. Show Resume sale when checkout has work in progress. Keep language, account, and latest receipt actions accessible through `PosHeader`. |
| `browse` | Move the existing selling floor to `/pos/sale`. Use a flat variant list, a labeled Scan button, add feedback, and a cart summary with the item count and total. Preserve category filtering, frequently sold items, search, camera fallback and keyboard barcode scans. |
| `review` | Update `CartPanel` and `CartItemRow` with quantities, line totals, discount, and total due. Cash and QR advance directly to the matching payment screen. Keep remove and clear actions discoverable. An empty cart links back to browse. |
| `takeCash` | Show amount due, tendered amount, exact cash and useful denomination shortcuts, plus the decimal keypad. Confirm is available only for valid, sufficient tender. |
| `complete` | Show the saved receipt with change as the dominant amount, including zero for exact cash. Offer Print receipt and Start new sale. |
| `showQr` | Show the configured store and exact sale total with the generated PromptPay QR. Handle missing configuration and QR generation failure in the screen. |
| `attachSlip`, `verifySlip` | Add the empty and attached states, camera capture or file selection, replacement, and cashier review. |
| `transferComplete` | Show the paid receipt and the status supported by the recorded payment and evidence. Offer the same print and next-sale actions as cash. |
| `stock` | Restyle the finder at `/pos/inventory` with search, a labeled scan action, variant stock counts and an edit affordance. Preserve the existing adjustment editor and saved/retry states. |

## Implementation sequence

### 1. POS shell and task entry

- Use `elyx css design/screens/pos-checkout-flow.elyx --ref <screen>` to inspect each screen's token, spacing and layout rules. Map the shared palette, type, dividers, buttons and amount panels to POS-scoped tokens and the existing shadcn primitives. Use the project font stack with a Thai-capable fallback. Use real product imagery where available and the existing fallback for missing images.
- Add the selling route and wire it into the hand-maintained `frontend/src/routeTree.gen.ts`. Update `PosHeader` links and apply the POS access guard to home, sale and direct inventory entry. Keep both owner and cashier access.
- Extend `PosLayout` with optional checkout progress and a bottom action area that accounts for device safe areas. Show steps 1–4 on sale screens. Home and stock use the common header without progress, matching the rendered board. Use `usePosCopy` and the Thai/English dictionaries for UI strings.
- Restore the current cart, checkout stage and receipt when the cashier returns. Keep barcode listeners active only on the applicable browse or stock finder screen. Discard late scan responses after navigation so payment amounts cannot change under the cashier.

### 2. Browse, cart, cash and receipt

- Keep one cart and the existing `usePosCheckoutSession` as the checkout source of truth. Keep review, payment and completion under `/pos/sale`. In-app Back returns to the previous step while preserving the order. Preserve legacy and version 2 sessions, including the client UUID, tender, discounts, receipts and offline state.
- Split the large `CartPanel` into screen-level views where needed and share one completion path across payment methods. Keep satang throughout, format through the existing currency helper, and build cash shortcuts from the live total. Keep the tender control usable with a keyboard as well as the on-screen keypad.
- Reuse `createOrder` and `completePayment` online and `useOfflineOrders` for durable offline sales. Keep the client UUID stable across retries and lock duplicate submission. If order creation succeeds and payment fails, retry against the same order and prevent cart or tender changes that conflict with the pending attempt. Clear the cart and show completion only after a payment receipt returns or the offline sale is saved. Preserve the cart on storage or submission failure.
- Take receipt details from `ReceiptSnapshot`. Use the existing order reference when a dedicated receipt number is unavailable. Use the board's explicit Print receipt action and keep latest-receipt reprint in the task menu. If printing is canceled or fails, keep the paid receipt on screen with a working print action. Starting a new sale returns to browse with a fresh order ID.

### 3. Stock finder

- Reuse the catalog query and variant data in `pos.inventory.tsx`. Show current stock from the existing ledger-derived stock level and open the existing editor from a result, camera scan or keyboard scan. Use a clear empty state for no matches and distinguish unavailable stock from a known zero.
- Preserve signed delta and reason codes via `useOfflineAdjustments`. Keep negative-stock validation, unsaved-edit confirmation, offline save and failed-adjustment retry. Keep the task independent of the cart. The stock render already omits the hidden cart layers.

### 4. PromptPay and slip review

- Use the current PromptPay generator with a configured merchant ID and exact satang total. Replace the placeholder merchant fallback with a clear unavailable state and a path back to cash. Keep the existing cashier confirmation available in the first release with copy that accurately describes manual confirmation. Display a test QR only in test/demo contexts.
- Add attach, replace and review views in the follow-up. The proposed first version is cashier review of the amount, recipient, and readable reference. A selected file only enables review. Require explicit cashier confirmation before completing the order. Reset confirmation if the file, total, or merchant changes, and let the cashier retry or return to the cart on a mismatch. Handle missing, invalid, oversized, unreadable and canceled file selections.
- The current payment, receipt and offline sync contracts carry the payment method and tendered amount. If the receipt must retain an attachment or verification status across devices, agree on evidence retention and access, then add an authenticated evidence contract tied to the order, private storage, receipt fields, and a retry-safe Dexie/sync path before releasing the evidence-backed flow. Keep large image data out of localStorage. If evidence is session-only, ask for reattachment after a refresh and record the sale as cashier-confirmed without claiming durable evidence.
- Bank or provider verification would require its own contract and confirmed response before showing a provider-verified result. Confirm whether that is required before starting slip implementation. Keep cash checkout available when evidence or verification is unavailable.

## Verification and release

- Update the POS shell, inventory, cart, receipt replay and sync contract tests. Cover owner and cashier access, anonymous direct-route redirects, legacy/current session restore, back navigation, empty carts, scan handling, catalog errors, discount math, exact/decimal/insufficient tender, offline queue failure, partial online failure, duplicate taps, and receipt printing or reprint failure.
- Exercise cash end to end from a populated cart in at most five deliberate actions through receipt. Complete a cash sale offline, reload, reconnect, and verify one order, one payment and one set of inventory deductions. For stock, verify both a valid delta and a rejected removal.
- In the QR follow-up, test missing merchant settings, attach/replace, mismatch or failed review, offline behavior and repeated submission. If the evidence contract changes, cover unauthorized file access, retry and receipt integrity in Go handler/service tests.
- Compare with the Elyx render at 390 × 800. Check 320px, a wider screen and a real phone in Thai and English. Verify touch targets, focus after each step, keyboard and camera fallback, long names, visible errors, safe-area spacing and the absence of horizontal scrolling.
- Run `pnpm --dir frontend test -- --run`, `pnpm --dir frontend build` and `mise run test` before releasing. Merge the cash/stock release with the existing PromptPay path usable, then release the slip flow when its payment and evidence checks pass.
