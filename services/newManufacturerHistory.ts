/**
 * Manufacturer History (Profile → More → History). Read-only audit trail.
 *
 * Pure builder: takes rows already fetched from Supabase (each table is RLS-protected, so a
 * manufacturer only ever receives their own rows) and turns them into one sorted timeline of
 * 13 categories. History is NOT one of the 7 workflow steps.
 */

export type HistoryCategory =
  | 'REQUESTS'
  | 'PAYMENT_REQUESTS'
  | 'PAYMENTS'
  | 'DISPATCH'
  | 'DELIVERIES'
  | 'RECEIVING'
  | 'RAW'
  | 'RECIPES'
  | 'PRODUCTION'
  | 'PRESERVATION'
  | 'QC'
  | 'APPROVALS'
  | 'PACKAGING'
  | 'AVAILABILITY'
  | 'FINISHED';

export const HISTORY_CATEGORIES: { key: 'ALL' | HistoryCategory; label: string }[] = [
  { key: 'ALL', label: 'All History' },
  { key: 'REQUESTS', label: 'Supplier Requests' },
  { key: 'PAYMENT_REQUESTS', label: 'Payment Requests' },
  { key: 'PAYMENTS', label: 'Razorpay Payments' },
  { key: 'DISPATCH', label: 'Dispatch' },
  { key: 'DELIVERIES', label: 'Orders & Deliveries' },
  { key: 'RECEIVING', label: 'Material Receiving' },
  { key: 'RAW', label: 'Stock Ledger' },
  { key: 'RECIPES', label: 'Recipe History' },
  { key: 'PRODUCTION', label: 'Production' },
  { key: 'PRESERVATION', label: 'Preservation' },
  { key: 'QC', label: 'Quality Checks' },
  { key: 'APPROVALS', label: 'Quality Approvals' },
  { key: 'PACKAGING', label: 'Jar Packaging' },
  { key: 'AVAILABILITY', label: 'Made Available to Customers' },
  { key: 'FINISHED', label: 'Finished Receipts' },
];

export interface HistorySources {
  requirements?: any[];
  purchaseOrders?: any[];
  paymentRequests?: any[];
  payments?: any[];
  receipts?: any[];
  rawLedger?: any[];
  recipes?: any[];
  batches?: any[];
  preservation?: any[];
  qc?: any[];
  finishedStock?: any[];
  packing?: any[];
  publications?: any[];
}

export interface HistoryItem {
  id: string;
  category: HistoryCategory;
  title: string;
  subtitle: string;
  date: string;
  status: string;
  raw: any;
}

const inr = (n: unknown) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;
const day = (v: unknown, fallback = '') => (v ? String(v) : fallback);

export function buildManufacturerHistory(src: HistorySources): HistoryItem[] {
  const items: HistoryItem[] = [];
  const push = (i: HistoryItem) => { if (i.date) items.push(i); };

  for (const r of src.requirements ?? []) {
    push({
      id: `req-${r.id}`, category: 'REQUESTS', title: r.ingredient_name,
      subtitle: `Supplier: ${r.supplier_business_name || 'Partner'} · ${r.required_quantity_kg} kg`,
      date: day(r.created_at), status: r.status, raw: r,
    });
  }

  for (const p of src.paymentRequests ?? []) {
    push({
      id: `payreq-${p.id}`, category: 'PAYMENT_REQUESTS', title: `${p.product_name || 'Payment request'} · ${inr(p.agreed_amount_inr)}`,
      subtitle: `From ${p.supplier_name || 'Supplier'} · ${p.quantity ?? ''} ${p.unit ?? ''}`.trim(),
      date: day(p.created_at), status: p.status, raw: p,
    });
  }

  for (const h of src.payments ?? []) {
    push({
      id: `pay-${h.id}`, category: 'PAYMENTS', title: `${inr(h.amount_inr)} · ${h.payment_status}`,
      subtitle: `Razorpay order ${h.razorpay_order_id || '—'}${h.razorpay_payment_id ? ` · payment ${h.razorpay_payment_id}` : ''}${h.failure_reason ? ` · ${h.failure_reason}` : ''}`,
      date: day(h.paid_at || h.created_at), status: h.payment_status, raw: h,
    });
  }

  for (const p of src.purchaseOrders ?? []) {
    const ref = `PO #${p.po_number || String(p.id).slice(0, 8)}`;
    push({
      id: `po-${p.id}`, category: 'DELIVERIES', title: p.material_name,
      subtitle: `${ref} · Ordered ${p.quantity} ${p.unit ?? 'kg'} · Received ${p.received_quantity || 0} · Payment ${p.payment_status}`,
      date: day(p.created_at), status: p.status, raw: p,
    });
    if (p.dispatched_at) {
      push({
        id: `disp-${p.id}`, category: 'DISPATCH', title: p.material_name,
        subtitle: `${ref} · Dispatch reference: ${p.dispatch_reference || '—'}`,
        date: day(p.dispatched_at), status: 'DISPATCHED', raw: p,
      });
    }
  }

  for (const r of src.receipts ?? []) {
    push({
      id: `rcpt-${r.id}`, category: 'RECEIVING', title: r.material_name,
      subtitle: `${r.receipt_no || 'Receipt'} · Delivered ${r.delivered_quantity} · Accepted ${r.accepted_quantity} · Rejected ${r.rejected_quantity} ${r.unit ?? 'kg'}`,
      date: day(r.received_at), status: r.has_discrepancy ? 'DISCREPANCY' : 'RECEIVED', raw: r,
    });
  }

  for (const l of src.rawLedger ?? []) {
    push({
      id: `led-${l.id}`, category: 'RAW', title: `Ledger: ${l.material_key}`,
      subtitle: `Type: ${l.entry_type} · Qty: ${l.quantity} · Balance after: ${l.on_hand_after}`,
      date: day(l.created_at), status: l.entry_type, raw: l,
    });
  }

  for (const r of src.recipes ?? []) {
    push({
      id: `rec-${r.id}`, category: 'RECIPES', title: `Recipe ${r.product_id} · revision ${r.revision}`,
      subtitle: `Shelf life ${r.shelf_life_days ?? '—'} d · Maturation ${r.maturation_days ?? '—'} d${r.rejection_reason ? ` · Rejected: ${r.rejection_reason}` : ''}`,
      date: day(r.reviewed_at || r.submitted_at || r.created_at), status: r.status, raw: r,
    });
  }

  for (const b of src.batches ?? []) {
    push({
      id: `bat-${b.id}`, category: 'PRODUCTION', title: b.product_name,
      subtitle: `Batch ${b.batch_code} · Planned ${b.planned_output_kg} kg · Produced ${b.produced_kg ?? 'pending'} kg · Wasted ${b.wastage_kg ?? 0} kg`,
      date: day(b.created_at || b.production_date), status: b.status, raw: b,
    });
  }

  for (const pr of src.preservation ?? []) {
    push({
      id: `pres-${pr.batch_id}`, category: 'PRESERVATION', title: pr.new_production_batches?.product_name || pr.product_id || 'Preservation',
      subtitle: `Batch ${pr.new_production_batches?.batch_code || pr.batch_id} · ${pr.status}`,
      date: day(pr.created_at || pr.preservation_start_date), status: pr.status, raw: pr,
    });
  }

  for (const q of src.qc ?? []) {
    const batch = q.new_production_batches?.batch_code || q.batch_id;
    const name = q.new_production_batches?.product_name || 'Quality Inspection';
    push({
      id: `qc-${q.id}`, category: 'QC', title: name,
      subtitle: `Batch ${batch} · ${q.result} · pH ${q.ph_value ?? '—'}`,
      date: day(q.created_at), status: q.result, raw: q,
    });
    if (q.result === 'APPROVED') {
      push({
        id: `appr-${q.id}`, category: 'APPROVALS', title: `${name} quality approved`,
        subtitle: `Batch ${batch} · quality approved (packaging and availability are recorded separately)${q.jar_counts ? ` · Jars recorded at the time: ${Object.entries(q.jar_counts).map(([k, v]) => `${v}×${k}`).join(', ')}` : ''}`,
        date: day(q.created_at), status: 'APPROVED', raw: q,
      });
    }
  }

  for (const f of src.finishedStock ?? []) {
    push({
      id: `fin-${f.id}`, category: 'FINISHED', title: `${f.batch_code} · ${f.size_label}`,
      subtitle: `Jars ${f.jars_remaining}/${f.jars_total} remaining · Expires ${f.expiry_date}`,
      date: day(f.created_at || f.manufactured_on), status: f.status, raw: f,
    });
  }

  for (const p of src.packing ?? []) {
    const jars = Object.entries(p.jars ?? {}).map(([g, n]) => `${n}×${g === '1000' ? '1 kg' : `${g} g`}`).join(', ');
    push({
      id: `pack-${p.id}`, category: 'PACKAGING', title: `${p.new_production_batches?.batch_code ?? 'Batch'} packaged`,
      subtitle: `${jars || 'no jars'} · packed ${p.packed_kg} of ${p.finished_kg} kg · remaining ${p.remaining_kg} kg`,
      date: day(p.created_at || p.packed_at), status: 'PACKED', raw: p,
    });
  }

  for (const b of src.publications ?? []) {
    push({
      id: `pub-${b.id}`, category: 'AVAILABILITY', title: `${b.new_production_batches?.batch_code ?? 'Batch'} · ${b.size_label}`,
      subtitle: `${b.jars} jars made available to customers`,
      date: day(b.published_at), status: 'AVAILABLE', raw: b,
    });
  }

  return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function filterHistory(items: HistoryItem[], category: 'ALL' | HistoryCategory): HistoryItem[] {
  return category === 'ALL' ? items : items.filter((i) => i.category === category);
}
