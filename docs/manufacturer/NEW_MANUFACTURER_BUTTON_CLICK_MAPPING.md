# NEW_MANUFACTURER_BUTTON_CLICK_MAPPING — Manufacturer Role Technical Audit (Section 5)

Scope: manufacturer screens only (admin screens in the same folder are included in the extraction and marked ADMIN in the screen document).

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Scope and method

Every `onPress=` handler in `app/manufacturer/**/*.tsx` was extracted by script from source (line number, enclosing control, handler expression). **Total: 407 handlers in 70 files.** The label column is filled only when the control passes a literal `title=` prop (the shared `Button` component), a `testID` or an `accessibilityLabel`; for `Pressable`/`Card` rows the visible text is composed from child elements and is not shown here (marked "—"), so the **handler expression is the authoritative column**. The destination of `router.push/replace` is the literal route string; "data-driven" means the route comes from a variable/array (see the route table and the screen document for the array contents). Handler functions named in "call …()" are defined in the same file; their backend operation is given per screen in `NEW_MANUFACTURER_SCREEN_FUNCTIONALITY.md` and the end-to-end chains in `NEW_MANUFACTURER_FRONTEND_BACKEND_FLOW.md`.

Not verified: that each handler works at runtime (no authenticated browser/device session was run for this role in this audit).

## 2. Handler count per screen

| Screen | Handlers |
|---|---|
| `newCustomerOrders.tsx` | 29 |
| `tools/cost-simulator.tsx` | 26 |
| `(tabs)/index.tsx` | 18 |
| `newCustomerOrderDetails.tsx` | 18 |
| `tools/notebook-digitization.tsx` | 18 |
| `newAdminSupplierApprovals.tsx` | 14 |
| `admin-approvals.tsx` | 12 |
| `newMonthlySalesPlanner.tsx` | 11 |
| `newAdminRecipeReview.tsx` | 10 |
| `newManufacturerReports.tsx` | 10 |
| `newOutStockManagement.tsx` | 10 |
| `taste-submissions.tsx` | 10 |
| `(tabs)/newBusinessChat.tsx` | 9 |
| `newCustomerHomeManagement.tsx` | 9 |
| `newOutletOrders.tsx` | 9 |
| `newStartProduction.tsx` | 9 |
| `newMaterialReceiving.tsx` | 8 |
| `newAdminProductMapping.tsx` | 7 |
| `taste-complaint-classification.tsx` | 7 |
| `newPricePublish.tsx` | 6 |
| `newRecipeTemplateDetails.tsx` | 6 |
| `newSupplierHub.tsx` | 6 |
| `onboarding-status.tsx` | 6 |
| `demand-forecasting.tsx` | 5 |
| `newAdminBusinessReadiness.tsx` | 5 |
| `newCreateOpenRequest.tsx` | 5 |
| `newMakeAvailable.tsx` | 5 |
| `newMyIngredientRequests.tsx` | 5 |
| `newOpenRequestDetails.tsx` | 5 |
| `newPreservationManagement.tsx` | 5 |
| `newProductCostInputs.tsx` | 5 |
| `newProductionManagement.tsx` | 5 |
| `newRecipeDetails.tsx` | 5 |
| `newRegisteredShops.tsx` | 5 |
| `newShopRequests.tsx` | 5 |
| `newRecipeForm.tsx` | 4 |
| `newRecipeTemplates.tsx` | 4 |
| `newShopOutletStock.tsx` | 4 |
| `newSupplierIngredientDetails.tsx` | 4 |
| `taste-approvals.tsx` | 4 |
| `(tabs)/newManufacturerSections.tsx` | 3 |
| `complaints.tsx` | 3 |
| `newAdminOrderRouting.tsx` | 3 |
| `newBatchDetails.tsx` | 3 |
| `newJarPackaging.tsx` | 3 |
| `newOpenRequests.tsx` | 3 |
| `newOutletOffers.tsx` | 3 |
| `newPurchaseOrderDetails.tsx` | 3 |
| `newPurchaseOrders.tsx` | 3 |
| `newQualityFinishedStock.tsx` | 3 |
| `(tabs)/more.tsx` | 2 |
| `(tabs)/newInventory.tsx` | 2 |
| `newAdminIngredientCategories.tsx` | 2 |
| `newIncomingShopRequests.tsx` | 2 |
| `newLeftoverStock.tsx` | 2 |
| `newManufacturerChatInbox.tsx` | 2 |
| `newOpeningStock.tsx` | 2 |
| `newSalesVerification.tsx` | 2 |
| `newVerifiedBatches.tsx` | 2 |
| `newDeliveries.tsx` | 1 |
| `newDeliveryDetails.tsx` | 1 |
| `newMrpPlanner.tsx` | 1 |
| `newOutletDispatch.tsx` | 1 |
| `newOutletInvoices.tsx` | 1 |
| `newOutletSalesHistory.tsx` | 1 |
| `newPickleOutletSales.tsx` | 1 |
| `newProcurementRecords.tsx` | 1 |
| `newRecipeManagement.tsx` | 1 |
| `profile.tsx` | 1 |
| `settings.tsx` | 1 |

## 3. Handler tables

### `(tabs)/index.tsx` — 18 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 52 | [testID home-orders-total] | call go() |
| 53 | [testID home-orders-pending] | call go() |
| 54 | — (Pressable/row/icon: no static label) | call go() |
| 55 | — (Pressable/row/icon: no static label) | call go() |
| 56 | — (Pressable/row/icon: no static label) | call go() |
| 57 | — (Pressable/row/icon: no static label) | call go() |
| 69 | — (Pressable/row/icon: no static label) | call go() |
| 70 | — (Pressable/row/icon: no static label) | call go() |
| 71 | — (Pressable/row/icon: no static label) | call go() |
| 76 | Manage what customers see | call go() |
| 77 | Manage what customers see | call go() |
| 78 | Manage what customers see | call go() |
| 79 | Manage what customers see | call go() |
| 80 | Manage what customers see | call go() |
| 81 | Manage what customers see | call go() |
| 82 | Manage what customers see | call go() |
| 83 | Manage what customers see | call go() |
| 87 | Manage what customers see | call go() |

### `(tabs)/more.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 82 | — (Pressable/row/icon: no static label) | navigate (data-driven: item.route) |
| 115 | avatarInitials | navigate /manufacturer/profile |

### `(tabs)/newBusinessChat.tsx` — 9 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 164 | Direct Chat | local state: () => setDirectoryOpen(true)} |
| 189 | — (Pressable/row/icon: no static label) | local state: () => setSearchQuery('')} style={styles.clearBtn}> |
| 209 | {tab.label} | local state: () => setFilter(tab.id)} |
| 225 | Supplier Hub → | navigate /manufacturer/newSupplierHub |
| 258 | Start Direct Chat | local state: () => setDirectoryOpen(true)} style={styles.browseBtn}> |
| 262 | Supplier Hub | navigate /manufacturer/newSupplierHub |
| 280 | initials | call handleOpenConversation() |
| 348 | — (Pressable/row/icon: no static label) | local state: () => setDirectoryOpen(false)} style={styles.modalCloseBtn}> |
| 380 | {getBusinessInitials(sup.businessName, 'SP')} | call handleStartDirectChat() |

### `(tabs)/newInventory.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 99 | Record opening stock | navigate /manufacturer/newOpeningStock |
| 104 | Tap for this lot’s history | local state: () => setOpenLot(openLot === r.id ? null : r.id)} testID={`r |

### `(tabs)/newManufacturerSections.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 70 | WAITING FOR YOU | local state: () => setOpen((o) => ({ ...o, [next.id]: true }))} style={({ |
| 86 | st.number | local state: () => setOpen((o) => ({ ...o, [st.id]: !isOpen }))} style={s |
| 98 | step.title | navigate (data-driven: step.route) |

### `admin-approvals.tsx` — 12 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 278 | t('actions.goBack') | router.back() |
| 380 | — (Pressable/row/icon: no static label) | call openApplication() |
| 403 | — (Pressable/row/icon: no static label) | local state: () => setSelectedDetail(null)} hitSlop={8}> |
| 469 | showFullBank ? | local state: () => setShowFullBank(!showFullBank)}> |
| 504 | View | call handleOpenDoc() |
| 536 | translateStatus( | call handleAdminAction() |
| 550 | t( | call handleAdminAction() |
| 583 | — (Pressable/row/icon: no static label) | call handleAdminAction() |
| 590 | — (Pressable/row/icon: no static label) | call handleAdminAction() |
| 597 | No Available Review Actions | call handleAdminAction() |
| 604 | No Available Review Actions | call handleAdminAction() |
| 654 | — (Pressable/row/icon: no static label) | local state: () => setPreviewDoc(null)} hitSlop={8}> |

### `complaints.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 60 | — (Pressable/row/icon: no static label) | navigate /manufacturer/preservation |
| 80 | — (Pressable/row/icon: no static label) | call updateComplaintSeverity() |
| 88 | — (Pressable/row/icon: no static label) | call updateComplaintSeverity() |

### `demand-forecasting.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 272 | {opt.label} Buffer | local state: () => setSafetyStockPct(opt.value)} |
| 352 | — (Pressable/row/icon: no static label) | navigate /manufacturer/tools/notebook-digitization |
| 359 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newSalesVerification |
| 555 | — (Pressable/row/icon: no static label) | local state: () => setExpandedProductIds((prev) => ({ ...prev, [item.prod |
| 615 | — (Pressable/row/icon: no static label) | call handleOpenBatchWizard() |

### `newAdminBusinessReadiness.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 55 | Try again | call load() |
| 73 | p.productName | local state: () => setOpen(open === p.productId ? null : p.productId)} ac |
| 86 | Validate shelf life | call router.push() |
| 87 | Assign manufacturer | navigate (data-driven: ROUTES.mapping) |
| 88 | Cost inputs | call router.push() |

### `newAdminIngredientCategories.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 38 | Add category | call add() |
| 46 | c.isActive ? 'Deactivate' : 'Activate' | call toggle() |

### `newAdminOrderRouting.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 100 | [a11y Refresh unmapped order queue] | call loadQueue() |
| 199 | — (Pressable/row/icon: no static label) | local state: () => setSelectedMfgByFulfillment((prev) => ({ ...prev, [row |
| 258 | — (Pressable/row/icon: no static label) | call handleAssign() |

### `newAdminProductMapping.tsx` — 7 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 118 | — (Pressable/row/icon: no static label) | local state: () => setFilter(f)} style={[styles.chip, filter === f && sty |
| 129 | Retry | call refresh() |
| 140 | Product ID: {r.productId} | call open() |
| 166 | Internal notes (optional) | local state: () => setMfgId(m.manufacturerId)} |
| 186 | — (Pressable/row/icon: no static label) | call runAction() |
| 197 | History | call runAction() |
| 200 | Remove assignment | local state: () => setConfirmRemove(true)} /> |

### `newAdminRecipeReview.tsx` — 10 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 123 | — (Pressable/row/icon: no static label) | local state: () => setTab(t)} style={[styles.chip, tab === t && styles.ch |
| 132 | — (Pressable/row/icon: no static label) | local state: () => setStatus(s)} style={[styles.chip, status === s && sty |
| 143 | Retry | call load() |
| 157 | Ingredients per 1 kg finished | call openRecipe() |
| 190 | Rejection reason (required to reject) | call act() |
| 206 | Approval is disabled until every check passes. | call act() |
| 213 | Approval is disabled until every check passes. | call act() |
| 247 | t.productName | call setTplOpen() |
| 277 | — (Pressable/row/icon: no static label) | call act() |
| 289 | Verification needs both values validated. Veri | call act() |

### `newAdminSupplierApprovals.tsx` — 14 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 261 | Go back | router.back() |
| 365 | — (Pressable/row/icon: no static label) | call openApplication() |
| 387 | — (Pressable/row/icon: no static label) | local state: () => setSelectedDetail(null)} hitSlop={8}> |
| 431 | showFullBank ? | local state: () => setShowFullBank(!showFullBank)}> |
| 473 | View | call handleOpenDoc() |
| 476 | Verify | call handleDocStatus() |
| 482 | Approved Supplier Controls | call handleDocStatus() |
| 512 | SUSPENDED | call handleAdminAction() |
| 519 | Reactivate | call handleAdminAction() |
| 541 | Start Review | call handleAdminAction() |
| 543 | Approve | call handleAdminAction() |
| 544 | Request Corrections | call handleAdminAction() |
| 545 | Reject | call handleAdminAction() |
| 587 | — (Pressable/row/icon: no static label) | local state: () => setPreviewDoc(null)} hitSlop={8}> |

### `newBatchDetails.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 122 | Batch Confirmed & Started | navigate /manufacturer/tools/cost-simulator |
| 224 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newVerifiedBatches |
| 230 | — (Pressable/row/icon: no static label) | navigate /manufacturer/tools/cost-simulator |

### `newCreateOpenRequest.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 111 | Required Quantity * | local state: () => setIngredientCategory(c)} |
| 138 | Quality / Grade | local state: () => setUnit(u)} |
| 178 | Delivery Location * | local state: () => setPreferredSupplierType(st)} |
| 228 | — (Pressable/row/icon: no static label) | call handleSubmit() |
| 235 | — (Pressable/row/icon: no static label) | call handleSubmit() |

### `newCustomerHomeManagement.tsx` — 9 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 80 | Move up | call move() |
| 81 | Move down | call move() |
| 82 | Edit text | call openEdit() |
| 83 | Change image | call upload() |
| 88 | Out-of-stock controls & restock alerts | navigate /manufacturer/newOutStockManagement |
| 102 | Save | call run() |
| 103 | Close | local state: () => setEdit(null)} /> |
| 142 | p.name | local state: () => setPicked((cur) => (cur.includes(p.id) ? cur.filter((x |
| 149 | Publish combo | call create() |

### `newCustomerOrderDetails.tsx` — 18 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 276 | — (Pressable/row/icon: no static label) | call loadOrder() |
| 313 | View & Download Order Invoice (PDF) | local state: () => setInvoiceOpen(true)} |
| 349 | Confirm Order | call handleTransition() |
| 365 | Reject Order | call handleTransition() |
| 372 | Cancel Order | call handleTransition() |
| 385 | Start Preparing Order | call handleTransition() |
| 393 | Cancel Order & Release Stock | call handleTransition() |
| 447 | — (Pressable/row/icon: no static label) | local state: () => setSelectedBatchByKey((prev) => ({ ...prev, [itemKey]: |
| 472 | savingBatches ? | call handleSaveBatchAssignments() |
| 488 | Mark Ready for Dispatch | call handleTransition() |
| 524 | Mark Picked Up | call handleTransition() |
| 537 | Mark In Transit | call handleTransition() |
| 551 | Manufacturer Direct | local state: () => setDeliverySource('MANUFACTURER_DIRECT')} |
| 567 | Courier Confirmed | local state: () => setDeliverySource('COURIER_CONFIRMED')} |
| 595 | Confirm Delivery (Mark Delivered) | call handleTransition() |
| 608 | Retry Delivery | call handleTransition() |
| 615 | Mark Returned | call handleTransition() |
| 626 | Complete Return (Mark Returned) | call handleTransition() |

### `newCustomerOrders.tsx` — 29 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 272 | [a11y Refresh customer orders] | call loadOrders() |
| 296 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newAdminOrderRouting |
| 318 | New | local state: () => setSelectedStatus(selectedStatus === 'NEW_ORDER' ? 'AL |
| 326 | Confirmed | local state: () => setSelectedStatus(selectedStatus === 'CONFIRMED' ? 'AL |
| 334 | Preparing | local state: () => setSelectedStatus(selectedStatus === 'PREPARING' ? 'AL |
| 342 | Ready | local state: () => setSelectedStatus(selectedStatus === 'READY_FOR_DISPAT |
| 358 | Picked Up | local state: () => setSelectedStatus(selectedStatus === 'PICKED_UP' ? 'AL |
| 366 | In Transit | local state: () => setSelectedStatus(selectedStatus === 'IN_TRANSIT' ? 'A |
| 374 | Delivered | local state: () => setSelectedStatus(selectedStatus === 'DELIVERED' ? 'AL |
| 382 | Cancelled | local state: () => setSelectedStatus(selectedStatus === 'CANCELLED' ? 'AL |
| 399 | All Orders | call clearAllFilters() |
| 412 | — (Pressable/row/icon: no static label) | local state: () => setPicklePickerOpen(true)} |
| 454 | — (Pressable/row/icon: no static label) | local state: () => setCustomerPickerOpen(true)} |
| 509 | Sort: | local state: () => setSearchQuery('')} |
| 530 | {opt.label} | local state: () => setSortBy(opt.key)} |
| 553 | {st.label} | local state: () => setSelectedStatus(st.key)} |
| 576 | Try Again | call loadOrders() |
| 592 | Show All Orders | call clearAllFilters() |
| 602 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newCustomerOrderDetails |
| 734 | Sort by Pickle | local state: () => setPicklePickerOpen(false)} |
| 738 | Sort by Pickle | inline: (e) => e.stopPropagation()} |
| 744 | [a11y Close Sort by Pickle] | local state: () => setPicklePickerOpen(false)} |
| 764 | All Pickles (Clear Pickle Filter) | call setSelectedPickle() |
| 778 | opt.name | call setSelectedPickle() |
| 805 | Sort by Customer | local state: () => setCustomerPickerOpen(false)} |
| 809 | Sort by Customer | inline: (e) => e.stopPropagation()} |
| 815 | [a11y Close Sort by Customer] | local state: () => setCustomerPickerOpen(false)} |
| 825 | All Customers (Clear Customer Filter) | call setCustomerFilter() |
| 839 | c.name | call setCustomerFilter() |

### `newDeliveries.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 68 | Details | navigate /manufacturer/newDeliveryDetails |

### `newDeliveryDetails.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 73 | Receive material | navigate /manufacturer/newMaterialReceiving |

### `newIncomingShopRequests.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 61 | — (Pressable/row/icon: no static label) | call convertOutletRequestToOrder() |
| 72 | — (Pressable/row/icon: no static label) | call respondOutletRequest() |

### `newJarPackaging.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 79 | All in {s.label}: {all[s.key]} jars | local state: () => setForms((p) => ({ ...p, [b.id]: { [s.key]: String(all |
| 93 | busy === b.id ? 'Saving…' : 'CONFIRM PACKAGING | call save() |
| 97 | Push to Customer Stock → | navigate /manufacturer/newMakeAvailable |

### `newLeftoverStock.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 40 | Available Quantity (kg) * | local state: () => setSelectedProduct(p.name)}> |
| 69 | — (Pressable/row/icon: no static label) | call handleSave() |

### `newMakeAvailable.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 81 | Packaging Calculator → | navigate /manufacturer/newJarPackaging |
| 94 | busy === b.id ? 'Pushing…' : 'Confirm — Push t | call publish() |
| 95 | Cancel | local state: () => setConfirm(null)} /> |
| 99 | PUSH TO CUSTOMER STOCK | local state: () => setConfirm(b.id)} testID={`push-${b.id}`} /> |
| 114 | View customer shop stock → | navigate /manufacturer/newCustomerExploreStock |

### `newManufacturerChatInbox.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 79 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newCreateOpenRequest |
| 120 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newManufacturerChatConversation |

### `newManufacturerReports.tsx` — 10 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 165 | Centralized History | local state: () => setActiveTab('HISTORY')} |
| 173 | Business Reports | local state: () => setActiveTab('REPORTS')} |
| 213 | — (Pressable/row/icon: no static label) | local state: () => setCategoryFilter(cat.key)} |
| 240 | item.category | local state: () => setSelectedRecord({ category: item.category, item: ite |
| 261 | p.label | local state: () => setPreset(p.key)} />)} |
| 318 | Share as CSV | call exportCsv() |
| 332 | Historical Record Details | local state: () => setSelectedRecord(null)}> |
| 333 | Historical Record Details | inline: (e) => e.stopPropagation()}> |
| 339 | Historical Record Details | local state: () => setSelectedRecord(null)}> |
| 347 | Close | local state: () => setSelectedRecord(null)} /> |

### `newMaterialReceiving.tsx` — 8 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 364 | Select Purchase Order | navigate /manufacturer/newDeliveryDetails |
| 379 | [a11y Refresh purchase orders] | call handleRefresh() |
| 413 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newSupplierHub |
| 425 | {o.ingredientName} | call selectOrder() |
| 497 | Awaiting Supplier Dispatch | call handleConfirmCreatePo() |
| 518 | Received Quantity ({activePo.unit}) | call handleConfirmDelivered() |
| 612 | activePo.receivingMode === | call handleReceive() |
| 629 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newRawMaterialInventory |

### `newMonthlySalesPlanner.tsx` — 11 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 146 | {h} {h === 1 ? 'Month' : 'Months'} | local state: () => setHorizonMonths(h)} |
| 184 | — (Pressable/row/icon: no static label) | inline: () => { const summary = plannerReport?.productSummaries.find( (p) => p |
| 243 | View All Products – Monthly Sales Analysis | local state: () => setShowDirectoryModal(true)} |
| 259 | PICKLE DEMAND & SALES PROFILE | local state: () => setSelectedProductSummary(null)}> |
| 260 | PICKLE DEMAND & SALES PROFILE | inline: (e) => e.stopPropagation()}> |
| 270 | Total Quantity Sold | local state: () => setSelectedProductSummary(null)} style={styles.closeBt |
| 322 | — (Pressable/row/icon: no static label) | inline: () => { const name = selectedProductSummary.productName; const kg = Ma |
| 342 | ALL PRODUCTS | local state: () => setShowDirectoryModal(false)}> |
| 343 | ALL PRODUCTS | inline: (e) => e.stopPropagation()}> |
| 351 | — (Pressable/row/icon: no static label) | local state: () => setShowDirectoryModal(false)} style={styles.closeBtn}> |
| 360 | — (Pressable/row/icon: no static label) | call setShowDirectoryModal() |

### `newMrpPlanner.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 56 | busy ? 'Calculating…' : 'Calculate Requirement | call run() |

### `newMyIngredientRequests.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 75 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newSupplierHub |
| 133 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newManufacturerChatConversation |
| 158 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newSupplierIngredientDetails |
| 172 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newMaterialReceiving |
| 188 | — (Pressable/row/icon: no static label) | call handleCancel() |

### `newOpenRequestDetails.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 94 | Back | router.back() |
| 140 | Close Request | call handleClose() |
| 143 | Cancel Request | call handleCancel() |
| 168 | Accept Offer | call handleAccept() |
| 171 | Open Business Chat | call handleOpenChat() |

### `newOpenRequests.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 75 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newCreateOpenRequest |
| 83 | — (Pressable/row/icon: no static label) | local state: () => setFilter(f)} |
| 109 | r.ingredientCategory | navigate /manufacturer/newOpenRequestDetails?id=${r.id} |

### `newOpeningStock.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 55 | i.materialName | call setSel() |
| 64 | Record opening stock | call submit() |

### `newOutStockManagement.tsx` — 10 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 230 | Available | call setSearchQuery() |
| 304 | Change Product | call setSelectedProductId() |
| 365 | — (Pressable/row/icon: no static label) | local state: () => setPendingConfirm(null)} |
| 374 | — (Pressable/row/icon: no static label) | call handleConfirmStatusUpdate() |
| 383 | MARK OUT OF STOCK | local state: () => setPendingConfirm({ targetAvailable: false })} |
| 398 | MARK AVAILABLE | local state: () => setPendingConfirm({ targetAvailable: true })} |
| 436 | — (Pressable/row/icon: no static label) | call setSelectedProductId() |
| 491 | — (Pressable/row/icon: no static label) | local state: () => setPickerOpen(false)} |
| 512 | — (Pressable/row/icon: no static label) | local state: () => setSearchQuery('')}> |
| 533 | — (Pressable/row/icon: no static label) | call setSelectedProductId() |

### `newOutletDispatch.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 42 | — (Pressable/row/icon: no static label) | call updateOutletOrderStatus() |

### `newOutletInvoices.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 46 | — (Pressable/row/icon: no static label) | call showToast() |

### `newOutletOffers.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 66 | Packet Size * | local state: () => setSelectedProduct(p.name)}> |
| 80 | Planned Packet Count * | local state: () => setPacketSize(sz)}> |
| 101 | — (Pressable/row/icon: no static label) | call handlePublish() |

### `newOutletOrders.tsx` — 9 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 67 | + New Outlet Order | local state: () => setOpen(true)} /> |
| 89 | Dispatch | call act() |
| 90 | Cancel | call act() |
| 93 | Mark Delivered | call act() |
| 98 | New Outlet Order | local state: () => setOpen(false)}> |
| 99 | New Outlet Order | inline: (e) => e.stopPropagation()}> |
| 104 | o.name | local state: () => setOutletId(o.id)}><Text style={styles.chipText}>{o.na |
| 107 | o.name | local state: () => setProductId(o.id)}><Text style={styles.chipText}>{o.n |
| 112 | busy ? 'Allocating…' : 'Allocate Stock' | call create() |

### `newOutletSalesHistory.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 21 | Outlet performance reports | navigate /manufacturer/newOutletAnalytics |

### `newPickleOutletSales.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 106 | sec.title | navigate (data-driven: sec.route) |

### `newPreservationManagement.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 82 | Record finished quantity → | navigate /manufacturer/newQualityFinishedStock |
| 110 | Confirm recall | call recall() |
| 111 | Cancel | call setRecallFor() |
| 114 | Recall batch | local state: () => setRecallFor(r.batch_id)} /> |
| 129 | Quality & Quantity Recording | navigate /manufacturer/newQualityFinishedStock |

### `newPricePublish.tsx` — 6 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 61 | Open batch cost simulator | navigate /manufacturer/tools/cost-simulator |
| 62 | Packaging & labour costs | navigate /manufacturer/newProductCostInputs |
| 68 | p.name | call setProd() |
| 73 | Change | local state: () => setProd(null)} /></View> |
| 85 | Batch {s.batch_code ?? '—'} | local state: () => setStmt(s)} style={stmt?.id === s.id ? { borderColor:  |
| 118 | Approve & publish to Customer Explore | local state: () => setConfirm(true)} testID="publish-price-btn" /> |

### `newProcurementRecords.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 33 | r.poNumber | navigate /manufacturer/newPurchaseOrderDetails |

### `newProductCostInputs.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 61 | Something went wrong | call onPress() |
| 69 | Try again | call load() |
| 73 | New value | local state: () => setProductId(p.productId)}><Text style={styles.link}>{ |
| 86 | Submit for approval | call submit() |
| 97 | Approve | call review() |

### `newProductionManagement.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 47 | + Start New Batch | navigate /manufacturer/newStartProduction |
| 126 | Preservation & Maturation → | navigate /manufacturer/newPreservationManagement |
| 128 | Record finished quantity → | navigate /manufacturer/newQualityFinishedStock |
| 131 | Packaging Calculator → | navigate /manufacturer/newJarPackaging |
| 132 | Finished Stock | navigate /manufacturer/newMakeAvailable |

### `newPurchaseOrderDetails.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 205 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newDeliveryDetails |
| 248 | paying ? 'Processing payment…' : `Pay Now · ${ | call handlePayNow() |
| 304 | — (Pressable/row/icon: no static label) | navigate (data-driven: st.actionRoute) |

### `newPurchaseOrders.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 109 | — (Pressable/row/icon: no static label) | call handleCreatePO() |
| 145 | order.poNumber \|\| | navigate /manufacturer/newPurchaseOrderDetails?poId=${order.id} |
| 184 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newPurchaseOrderDetails?poId=${order.id} |

### `newQualityFinishedStock.tsx` — 3 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 92 | Open Preservation & Maturation → | navigate /manufacturer/newPreservationManagement |
| 115 | busy === r.id ? 'Confirming…' : confirmedQty ? | call confirm() |
| 116 | Packaging Calculator → | navigate /manufacturer/newJarPackaging |

### `newRecipeDetails.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 40 | Create recipe | navigate /manufacturer/newRecipeForm?productId=${productId} |
| 42 | Back to library | router.back() |
| 81 | — (Pressable/row/icon: no static label) | local state: () => setSelectedIdx(idx)} |
| 131 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newRecipeForm?productId=${productId} |
| 135 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newStartProduction?productId=${productId} |

### `newRecipeForm.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 98 | u | local state: () => setRow(i, { unit: u })} />)} |
| 99 | Remove | local state: () => setRows((rs) => rs.filter((_, k) => k !== i))} /> : nu |
| 103 | + Add ingredient | local state: () => setRows((rs) => [...rs, { name: '', qty: '', unit: 'kg |
| 107 | busy ? 'Saving…' : 'Save recipe and use it' | call save() |

### `newRecipeManagement.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 122 | [a11y Clear search] | local state: () => setSearch('')} hitSlop={8} accessibilityLabel="Clear s |

### `newRecipeTemplateDetails.tsx` — 6 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 44 | Back to library | router.back() |
| 118 | stockBusy ? 'Checking…' : 'Check stock' | call runStockCheck() |
| 141 | busy ? 'Selecting…' : 'Use this verified recip | call doUseVerified() |
| 156 | busy ? 'Copying…' : 'Yes, create my draft' | call doCopy() |
| 157 | Cancel | local state: () => setConfirming(false)} disabled={busy} /> |
| 160 | Copy template to my draft | local state: () => setConfirming(true)} /> |

### `newRecipeTemplates.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 64 | — (Pressable/row/icon: no static label) | local state: () => setCategory(c)} style={[styles.chip, category === c && |
| 71 | — (Pressable/row/icon: no static label) | local state: () => setKind(k)} style={[styles.chip, kind === k && styles. |
| 85 | Retry | call refresh() |
| 98 | t.templateCode | navigate /manufacturer/newRecipeTemplateDetails?templateId=${t.id} |

### `newRegisteredShops.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 56 | + Add Outlet | call openNew() |
| 66 | o.name | call openEdit() |
| 78 | editId ? | local state: () => setModalOpen(false)}> |
| 79 | editId ? | inline: (e) => e.stopPropagation()}> |
| 87 | busy ? 'Saving…' : 'Save Outlet' | call handleSave() |

### `newSalesVerification.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 92 | A date is required before this row can be veri | call act() |
| 96 | Reject | call act() |

### `newShopOutletStock.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 45 | Packet conversion calculator | navigate /manufacturer/newPacketCalculator |
| 57 | Close listing | local state: () => setClosing(l)} /> |
| 65 | List {pick.productName} · {pick.sizeLabel} | call setPick() |
| 77 | List for shop owners | call submit() |

### `newShopRequests.tsx` — 5 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 69 | Approve | call approve() |
| 70 | Start preparing | call act() |
| 75 | Dispatch | call act() |
| 76 | Cancel | local state: () => setDialog({ req: r, kind: 'CANCEL' })} /> |
| 80 | Mark delivered | call act() |

### `newStartProduction.tsx` — 9 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 155 | draft ? 'Change pickle' : 'Select pickle' | local state: () => setPickerOpen(true)} disabled={!!started} /> |
| 161 | STEP B · PREPARATION STEPS | call selectPickle() |
| 209 | Required: {l.required} {l.unit} | local state: () => setConfirmed((p) => ({ ...p, [l.materialKey]: !p[l.mat |
| 238 | Open Preservation & Maturation → | navigate /manufacturer/newPreservationManagement |
| 239 | Production Batches | navigate /manufacturer/newProductionManagement |
| 243 | starting ? 'Starting…' : 'VERIFY & START PRODU | call start() |
| 244 | Cancel this batch | call cancelBatch() |
| 261 | No pickle matches your search. | call selectPickle() |
| 267 | Close | local state: () => setPickerOpen(false)} /> |

### `newSupplierHub.tsx` — 6 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 151 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newMyIngredientRequests |
| 160 | Supabase Schema Setup Required | navigate /manufacturer/newManufacturerChatInbox |
| 257 | includeSoldOut ? | local state: () => setIncludeSoldOut((v) => !v)} |
| 287 | loc.city | call setCityFilter() |
| 403 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newSupplierIngredientDetails |
| 417 | — (Pressable/row/icon: no static label) | call openChatWithSupplier() |

### `newSupplierIngredientDetails.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 243 | — (Pressable/row/icon: no static label) | call openChat() |
| 279 | — (Pressable/row/icon: no static label) | call openChat() |
| 285 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newMyIngredientRequests |
| 351 | — (Pressable/row/icon: no static label) | call handleSubmitRequirement() |

### `newVerifiedBatches.tsx` — 2 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 56 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newStartProduction |
| 64 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newBatchDetails |

### `onboarding-status.tsx` — 6 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 191 | — (Pressable/row/icon: no static label) | call handleRefresh() |
| 203 | — (Pressable/row/icon: no static label) | local state: () => setEditingWizard(true)} |
| 210 | Administrator Feedback / Rejection Reason | navigate /manufacturer/(tabs) |
| 261 | Start Manufacturer Onboarding | local state: () => setEditingWizard(true)} /> |
| 332 | Open Admin Manufacturer Approvals | navigate /manufacturer/admin-approvals |
| 346 | — (Pressable/row/icon: no static label) | navigate /auth/login |

### `profile.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 153 | [a11y Sign Out] | local state: () => setSignOutConfirmOpen(true)} |

### `settings.tsx` — 1 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 89 | — (Pressable/row/icon: no static label) | call resetDemoData() |

### `taste-approvals.tsx` — 4 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 81 | t('actions.goBack') | router.back() |
| 103 | error | call loadSubmissions() |
| 151 | — (Pressable/row/icon: no static label) | call review() |
| 161 | — (Pressable/row/icon: no static label) | call review() |

### `taste-complaint-classification.tsx` — 7 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 336 | {tab.label} | local state: () => setActiveTab(tab.key as any)} |
| 402 | f.id | call handleOpenDetail() |
| 482 | cat | call setSelectedCategory() |
| 532 | — (Pressable/row/icon: no static label) | call setSelectedProductFilter() |
| 592 | — (Pressable/row/icon: no static label) | local state: () => setSelectedFeedback(null)}> |
| 700 | — (Pressable/row/icon: no static label) | call handleSaveInvestigation() |
| 727 | — (Pressable/row/icon: no static label) | call handleAddNote() |

### `taste-submissions.tsx` — 10 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 147 | t('actions.goBack') | router.back() |
| 187 | No catalog varieties match that search. | call selectProduct() |
| 207 | t( | call setSelectedProductId() |
| 225 | t( | local state: () => setSpiceLevel(option)} |
| 238 | t( | local state: () => setTanginess(option)} |
| 251 | Hero ingredient tags * (comma separated) | local state: () => setOilBase(option)} |
| 272 | — (Pressable/row/icon: no static label) | local state: () => setContainsGarlic(true)} |
| 277 | — (Pressable/row/icon: no static label) | local state: () => setContainsGarlic(false)} |
| 285 | t( | call handleSubmit() |
| 327 | props.label | call props.onPress() |

### `tools/cost-simulator.tsx` — 26 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 374 | costBatchId === b.id ? | local state: () => setCostBatchId(b.id)}> |
| 393 | costBusy ? 'Calculating…' : 'Calculate' | call runBatchCost() |
| 394 | Save statement | call runBatchCost() |
| 414 | — (Pressable/row/icon: no static label) | navigate /manufacturer/newPricePublish |
| 427 | Refresh | call loadCostHistory() |
| 446 | {h.batch_code} · {h.product_name} | local state: () => setSelectedHistoryRow(h)} style={styles.itemRow}> |
| 550 | Expected Finished Jars | call setIsCustomSize() |
| 589 | — (Pressable/row/icon: no static label) | local state: () => setShowAddIngredientModal(true)} |
| 605 | — (Pressable/row/icon: no static label) | call handleRemoveIngredient() |
| 622 | exp.name | local state: () => setShowAddExpenseModal(true)} |
| 630 | — (Pressable/row/icon: no static label) | call handleRemoveExpense() |
| 649 | — (Pressable/row/icon: no static label) | call setSelectedMarginPct() |
| 695 | Profit: {formatINR(scenProfit)} | local state: () => setSelectedMarginPct(scenMargin)} |
| 720 | Add Raw Material Ingredient | call handleOpenApprovalModal() |
| 728 | Add Raw Material Ingredient | local state: () => setShowAddIngredientModal(false)}> |
| 729 | Add Raw Material Ingredient | inline: (e) => e.stopPropagation()}> |
| 776 | t('actions.add') | call handleAddIngredient() |
| 783 | t( | local state: () => setShowAddExpenseModal(false)}> |
| 784 | t( | inline: (e) => e.stopPropagation()}> |
| 807 | t('actions.add') | call handleAddExpense() |
| 814 | Approve selling price | local state: () => setShowApprovalModal(false)}> |
| 815 | Approve selling price | inline: (e) => e.stopPropagation()}> |
| 856 | Cost Statement Detail | call handleConfirmAndGenerateBatch() |
| 865 | Cost Statement Detail | local state: () => setSelectedHistoryRow(null)}> |
| 866 | Cost Statement Detail | inline: (e) => e.stopPropagation()}> |
| 933 | Close | local state: () => setSelectedHistoryRow(null)} /> |

### `tools/notebook-digitization.tsx` — 18 handlers

| Line | Control label (Button `title` / testID / a11y only) | Action (exact handler expression) |
|---|---|---|
| 724 | Capture Notebook Page | inline: () => { if (Platform.OS === 'web') { cameraInputRef.current?.click();  |
| 740 | — (Pressable/row/icon: no static label) | inline: () => { if (Platform.OS === 'web') { fileInputRef.current?.click(); }  |
| 760 | — (Pressable/row/icon: no static label) | inline: () => { if (Platform.OS === 'web') { pdfInputRef.current?.click(); } e |
| 829 | t( | call handleLoadSampleLedger() |
| 900 | — (Pressable/row/icon: no static label) | call handleRunAiOcr() |
| 985 | — (Pressable/row/icon: no static label) | call handleDownloadExcel() |
| 1003 | — (Pressable/row/icon: no static label) | call handleSaveLedger() |
| 1011 | — (Pressable/row/icon: no static label) | call handleSaveLedger() |
| 1024 | — (Pressable/row/icon: no static label) | local state: () => setPageFilter('all')} |
| 1038 | — (Pressable/row/icon: no static label) | local state: () => setPageFilter('review')} |
| 1053 | — (Pressable/row/icon: no static label) | local state: () => setPageFilter('duplicates')} |
| 1075 | Page {pNum} ({pCount}) | local state: () => setPageFilter(pNum)} |
| 1094 | t( | call handleAddMissedRow() |
| 1165 | — (Pressable/row/icon: no static label) | call handleDeleteRow() |
| 1322 | — (Pressable/row/icon: no static label) | call handleLoadSavedRecord() |
| 1328 | — (Pressable/row/icon: no static label) | call handleDownloadExcel() |
| 1335 | — (Pressable/row/icon: no static label) | call updateNotebookApprovalStatus() |
| 1342 | — (Pressable/row/icon: no static label) | navigate /manufacturer/demand-forecasting |
