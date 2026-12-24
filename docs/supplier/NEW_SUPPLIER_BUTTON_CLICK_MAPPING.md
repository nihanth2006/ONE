# NEW_SUPPLIER_BUTTON_CLICK_MAPPING — Supplier Role Technical Audit (Section 5)

Scope: supplier screens only.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Scope and method

Every `onPress=` handler in `app/supplier/**/*.tsx` was extracted by script from source (line number, enclosing control, handler expression). **Total: 94 handlers in 21 files.** The label column is filled only when the control passes a literal `title=` prop (the shared `Button` component), a `testID` or an `accessibilityLabel`; for `Pressable`/`Card` rows the visible text is composed from child elements and is not shown here (marked "—"), so the **handler expression is the authoritative column**. The destination of `router.push/replace` is the literal route string; "data-driven" means the route comes from a variable/array (see the route table and the screen document for the array contents). Handler functions named in "call …()" are defined in the same file; their backend operation is given per screen in `NEW_SUPPLIER_SCREEN_FUNCTIONALITY.md` and the end-to-end chains in `NEW_SUPPLIER_FRONTEND_BACKEND_FLOW.md`.

Not verified: that each handler works at runtime (no authenticated browser/device session was run for this role in this audit).

## 2. Handler count per screen

| Screen | Handlers |
|---|---|
| `newSupplierHubDashboard.tsx` | 17 |
| `newIncomingRequests.tsx` | 14 |
| `newSupplierOrderDetail.tsx` | 8 |
| `newGodownDetail.tsx` | 7 |
| `newVerificationStatus.tsx` | 6 |
| `(tabs)/index.tsx` | 5 |
| `newGodowns.tsx` | 5 |
| `newManageDelivery.tsx` | 5 |
| `newSupplierInvoices.tsx` | 5 |
| `newAddIngredient.tsx` | 4 |
| `newIncomingRequestDetails.tsx` | 3 |
| `newSupplierChatInbox.tsx` | 3 |
| `(tabs)/deliveries.tsx` | 2 |
| `(tabs)/more.tsx` | 2 |
| `newSupplierQuality.tsx` | 2 |
| `(tabs)/orders.tsx` | 1 |
| `newDeliveryDetails.tsx` | 1 |
| `newFpoProfile.tsx` | 1 |
| `newSupplierProfile.tsx` | 1 |
| `newSupplierQuotations.tsx` | 1 |
| `newSupplierSettings.tsx` | 1 |

## 3. Handler tables

### `(tabs)/deliveries.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 68 | — (Pressable/row/icon: no static label) | navigate /supplier/newManageDelivery |
| 90 | — (Pressable/row/icon: no static label) | navigate /supplier/order/[id] |

### `(tabs)/index.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 70 | Open Supplier Hub | navigate /supplier/newSupplierHubDashboard |
| 71 | Add Ingredient | navigate /supplier/newAddIngredient |
| 72 | Manage Godowns | navigate /supplier/newGodowns |
| 73 | Business Chat | navigate /supplier/newSupplierChatInbox |
| 79 | h.title | navigate (data-driven: h.route) |

### `(tabs)/more.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 33 | — (Pressable/row/icon: no static label) | navigate /supplier/profile |
| 44 | item.title | navigate (data-driven: item.route) |

### `(tabs)/orders.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 73 | — (Pressable/row/icon: no static label) | navigate /supplier/order/[id] |

### `newAddIngredient.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 393 | {g.godownName} ({g.city}, {g.state}) | call handleSelectGodown() |
| 468 | Photos are uploaded directly to Supabase Stora | call handleUploadImage() |
| 481 | [a11y Remove uploaded photo] | call handleRemoveImage() |
| 496 | — (Pressable/row/icon: no static label) | call handleSubmit() |

### `newDeliveryDetails.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 74 | busy ? 'Saving…' : 'Mark dispatched' | call dispatch() |

### `newFpoProfile.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 59 | Upload or replace documents | navigate /supplier/newVerificationStatus |

### `newGodownDetail.tsx` — 7 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 116 | — (Pressable/row/icon: no static label) | local state: () => setXfer({ ...x, toId: o.godown_id })}> |
| 123 | Transfer | call doTransfer() |
| 124 | Cancel | local state: () => setXfer(null)} /> |
| 127 | Transfer stock | local state: () => setXfer({ ingredientId: l.id, toId: null, qty: '' })}  |
| 158 | Save godown | call save() |
| 167 | Remove | call savePhotos() |
| 172 | Add godown photo (${photoPaths.length}/${GODOW | call addPhoto() |

### `newGodowns.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 117 | errorMsg | inline: () => (formOpen ? setFormOpen(false) : startCreate())} |
| 163 | — (Pressable/row/icon: no static label) | call handleSave() |
| 196 | — (Pressable/row/icon: no static label) | navigate /supplier/newGodownDetail |
| 200 | Edit Godown | call startEdit() |
| 206 | — (Pressable/row/icon: no static label) | navigate /supplier/newAddIngredient |

### `newIncomingRequestDetails.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 89 | Back | router.back() |
| 148 | Offered Quantity | call handleContactChat() |
| 192 | — (Pressable/row/icon: no static label) | call handleSubmitResponse() |

### `newIncomingRequests.tsx` — 14 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 203 | — (Pressable/row/icon: no static label) | call loadRequests() |
| 220 | — (Pressable/row/icon: no static label) | local state: () => setSearchQuery('')}> |
| 229 | Retry | call loadRequests() |
| 292 | — (Pressable/row/icon: no static label) | call handlePrivateAction() |
| 300 | — (Pressable/row/icon: no static label) | call handlePrivateAction() |
| 311 | — (Pressable/row/icon: no static label) | call handlePrivateAction() |
| 319 | — (Pressable/row/icon: no static label) | navigate /supplier/newDirectManufacturerChat |
| 417 | — (Pressable/row/icon: no static label) | call setSelectedRequest() |
| 427 | — (Pressable/row/icon: no static label) | call handleContactChat() |
| 444 | MANUFACTURER OPEN REQUEST | local state: () => setSelectedRequest(null)}> |
| 445 | MANUFACTURER OPEN REQUEST | inline: (e) => e.stopPropagation()}> |
| 455 | Manufacturer | local state: () => setSelectedRequest(null)} style={styles.closeBtn}> |
| 549 | — (Pressable/row/icon: no static label) | call setSelectedRequest() |
| 558 | — (Pressable/row/icon: no static label) | call handleSubmitQuotation() |

### `newManageDelivery.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 104 | View proof of dispatch | call openProof() |
| 105 | View proof of delivery | call openProof() |
| 133 | proofName ? `Attached: ${proofName | call attach() |
| 137 | Mark ${SHIPMENT_STAGE_LABEL[next].toLowerCase( | call advance() |
| 138 | Cancel shipment | call cancel() |

### `newSupplierChatInbox.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 112 | — (Pressable/row/icon: no static label) | local state: () => setSearchQuery('')} style={styles.clearBtn}> |
| 132 | {tab.label} | local state: () => setFilter(tab.id)} |
| 176 | — (Pressable/row/icon: no static label) | navigate /supplier/newDirectManufacturerChat |

### `newSupplierHubDashboard.tsx` — 17 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 254 | — (Pressable/row/icon: no static label) | navigate /supplier/newAddIngredient |
| 263 | — (Pressable/row/icon: no static label) | navigate /supplier/newGodowns |
| 274 | Supabase Schema Setup Required | navigate /supplier/newSupplierChatInbox |
| 412 | — (Pressable/row/icon: no static label) | call openStockModal() |
| 420 | — (Pressable/row/icon: no static label) | navigate /supplier/newAddIngredient |
| 436 | — (Pressable/row/icon: no static label) | call handleMarkSoldOut() |
| 445 | — (Pressable/row/icon: no static label) | call handleDeleteListing() |
| 501 | — (Pressable/row/icon: no static label) | call handleRequirementAction() |
| 510 | — (Pressable/row/icon: no static label) | call handleRequirementAction() |
| 522 | — (Pressable/row/icon: no static label) | call handleRequirementAction() |
| 532 | — (Pressable/row/icon: no static label) | call openChatWithManufacturer() |
| 546 | — (Pressable/row/icon: no static label) | navigate /supplier/newGodowns |
| 560 | g.godownName | navigate /supplier/newGodowns |
| 642 | — (Pressable/row/icon: no static label) | inline: () => { const cur = Number(stockQtyText) \|\| 0; const next = val === 0  |
| 672 | stockActive ? | local state: () => setStockActive((a) => !a)} |
| 694 | — (Pressable/row/icon: no static label) | local state: () => setStockTarget(null)} |
| 702 | — (Pressable/row/icon: no static label) | call handleSaveStock() |

### `newSupplierInvoices.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 103 | — (Pressable/row/icon: no static label) | navigate /supplier/order/[id] |
| 116 | — (Pressable/row/icon: no static label) | call open() |
| 142 | Record receipt | call record() |
| 146 | Print / save as PDF | inline: () => { if (!printInvoice(r, manufacturerOf(r.purchase_order_id))) sho |
| 147 | View order | navigate /supplier/order/[id] |

### `newSupplierOrderDetail.tsx` — 8 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 105 | Open business chat | navigate /supplier/newDirectManufacturerChat |
| 113 | Grant credit terms | call newSupplierOpsService.grantCredit() |
| 126 | Decline order | call newSupplierOpsService.declinePurchaseOrder() |
| 137 | — (Pressable/row/icon: no static label) | navigate /supplier/newManageDelivery |
| 157 | — (Pressable/row/icon: no static label) | local state: () => setListingId(listingId === l.id ? null : l.id)}> |
| 165 | Start preparing | call newSupplierOpsService.createShipment() |
| 192 | — (Pressable/row/icon: no static label) | navigate /supplier/invoices |
| 221 | invoices.length === 0 ? 'Generate invoice' : ' | call newSupplierOpsService.generateInvoice() |

### `newSupplierProfile.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 57 | Update details and documents | navigate /supplier/newVerificationStatus |

### `newSupplierQuality.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 53 | — (Pressable/row/icon: no static label) | call Linking.openURL() |
| 58 | Upload quality certificate | call upload() |

### `newSupplierQuotations.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 49 | — (Pressable/row/icon: no static label) | navigate /supplier/newDirectManufacturerChat |

### `newSupplierSettings.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 22 | Sign out | call setBusy() |

### `newVerificationStatus.tsx` — 6 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 237 | Refresh status | call handleRefresh() |
| 239 | Open workspace | navigate /supplier/(tabs) |
| 329 | View | call handleView() |
| 336 | — (Pressable/row/icon: no static label) | call handleUpload() |
| 350 | Verification Activity Timeline | call handleSubmit() |
| 379 | — (Pressable/row/icon: no static label) | navigate /auth/login |
