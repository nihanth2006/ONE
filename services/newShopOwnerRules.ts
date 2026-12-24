// Shop Owner role · pure rules (no network, no React). Everything here is unit-tested in newShopOwnerRules.test.ts.
// The database remains the authority for every rule below; these helpers give instant, exact feedback in the app.
import { PACKET_GRAMS, checkMix, kgToGrams, lineAmount, packetLabel, type PacketLine } from '@/services/newPacketConversion';

// ---------- Registration ----------
export const SHOP_TYPES = [
  { value: 'KIRANA', label: 'Kirana / General store' },
  { value: 'SUPERMARKET', label: 'Supermarket' },
  { value: 'SWEET_SHOP', label: 'Sweet shop' },
  { value: 'RESTAURANT', label: 'Restaurant / Hotel' },
  { value: 'ORGANIC_STORE', label: 'Organic store' },
  { value: 'OTHER', label: 'Other' },
] as const;
export type ShopType = (typeof SHOP_TYPES)[number]['value'];

export interface ShopRegistrationInput {
  ownerName: string; shopName: string; shopNumber: string; mobile: string; email: string; password: string; confirmPassword?: string;
  address: string; city: string; pincode: string; shopType: string; location?: string; alternateContact?: string; state?: string;
}
export type ShopRegistrationErrors = Partial<Record<keyof ShopRegistrationInput, string>>;

/** Last 10 digits of a mobile number (matches the database duplicate check). */
export const mobileDigits = (raw: string): string => (raw ?? '').replace(/\D/g, '').slice(-10);

export function validateShopRegistration(f: ShopRegistrationInput, opts: { needPassword?: boolean } = { needPassword: true }): ShopRegistrationErrors {
  const e: ShopRegistrationErrors = {};
  if ((f.ownerName ?? '').trim().length < 2) e.ownerName = 'Enter the owner name.';
  if ((f.shopName ?? '').trim().length < 2) e.shopName = 'Enter the shop name.';
  if (!(f.shopNumber ?? '').trim()) e.shopNumber = 'Enter the shop number or shop ID.';
  else if ((f.shopNumber ?? '').trim().length > 40) e.shopNumber = 'Shop number is too long.';
  if (mobileDigits(f.mobile).length !== 10 || !/^[6-9]/.test(mobileDigits(f.mobile))) e.mobile = 'Enter a valid 10-digit mobile number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((f.email ?? '').trim())) e.email = 'Enter a valid email address.';
  if (opts.needPassword !== false) {
    if ((f.password ?? '').length < 8) e.password = 'Use at least 8 characters.';
    else if (f.confirmPassword !== undefined && f.confirmPassword !== f.password) e.confirmPassword = 'Passwords do not match.';
  }
  if ((f.address ?? '').trim().length < 5) e.address = 'Enter the shop address.';
  if ((f.city ?? '').trim().length < 2) e.city = 'Enter the city.';
  if (!/^\d{6}$/.test((f.pincode ?? '').trim())) e.pincode = 'Enter a 6-digit PIN code.';
  if (!SHOP_TYPES.some((t) => t.value === f.shopType)) e.shopType = 'Choose the shop type.';
  if (f.alternateContact && f.alternateContact.trim() && mobileDigits(f.alternateContact).length < 7) e.alternateContact = 'Enter a valid contact number.';
  return e;
}
export const hasErrors = (e: object): boolean => Object.keys(e).length > 0;

// ---------- Status model ----------
export type ShopRequestStatus = 'SUBMITTED' | 'ACCEPTED' | 'REVISION_REQUESTED' | 'APPROVED' | 'PREPARING' | 'DISPATCHED' | 'DELIVERED' | 'FULFILLED' | 'REJECTED' | 'CANCELLED';

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Pending', ACCEPTED: 'Accepted', REVISION_REQUESTED: 'Revision requested', APPROVED: 'Approved',
  PREPARING: 'Being prepared', DISPATCHED: 'On the way', DELIVERED: 'Delivered', FULFILLED: 'Fulfilled', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
};
export const shopStatusLabel = (s: string): string => STATUS_LABEL[s] ?? s;
export type ShopStatusTone = 'wait' | 'info' | 'good' | 'bad' | 'muted';
export function shopStatusTone(s: string): ShopStatusTone {
  if (s === 'SUBMITTED' || s === 'REVISION_REQUESTED') return 'wait';
  if (s === 'ACCEPTED' || s === 'APPROVED' || s === 'PREPARING' || s === 'DISPATCHED') return 'info';
  if (s === 'FULFILLED' || s === 'DELIVERED') return 'good';
  if (s === 'REJECTED') return 'bad';
  return 'muted';
}
/** Steps shown on the progress strip of a request. */
export const PROGRESS_STEPS = ['SUBMITTED', 'APPROVED', 'PREPARING', 'DISPATCHED', 'FULFILLED'] as const;
export function progressIndex(status: string): number {
  if (status === 'ACCEPTED' || status === 'REVISION_REQUESTED') return 0;
  if (status === 'DELIVERED') return 4;
  return (PROGRESS_STEPS as readonly string[]).indexOf(status);
}
export const isOpenRequest = (s: string): boolean => ['SUBMITTED', 'ACCEPTED', 'REVISION_REQUESTED', 'APPROVED', 'PREPARING', 'DISPATCHED'].includes(s);
export const isClosedRequest = (s: string): boolean => ['FULFILLED', 'DELIVERED', 'REJECTED', 'CANCELLED'].includes(s);
/** Same window as the database: a shop can cancel until the manufacturer starts preparing. */
export const canShopCancel = (s: string): boolean => ['SUBMITTED', 'ACCEPTED', 'REVISION_REQUESTED', 'APPROVED'].includes(s);
export const canRespondRevision = (s: string): boolean => s === 'REVISION_REQUESTED';
export const canConfirmReceipt = (s: string): boolean => s === 'DISPATCHED';

// ---------- Packet / quantity calculator ----------
/** Packet sizes a listing offers (falls back to every standard size when the manufacturer did not restrict them). */
export function offeredPacketSizes(allowed: number[] | null | undefined): number[] {
  const list = (allowed ?? []).filter((g) => (PACKET_GRAMS as readonly number[]).includes(g));
  return (list.length ? list : [...PACKET_GRAMS]).sort((a, b) => a - b);
}
export interface CalcLine { grams: number; packets: number }
export interface CalcResult {
  ok: boolean; error?: string; lines: Array<CalcLine & { label: string; weightKg: number; amount: number }>;
  totalKg: number; totalPackets: number; totalAmount: number; remainingKg: number;
}
/** Total weight, packets and amount for a mixed selection of packet sizes against the saleable kg. Price is always the manufacturer's price per kg. */
export function calculateSelection(lines: CalcLine[], availableKg: number, pricePerKg: number, allowed?: number[] | null): CalcResult {
  const offered = offeredPacketSizes(allowed);
  const active = lines.filter((l) => Number.isFinite(l.packets) && l.packets > 0).map((l) => ({ grams: l.grams, packets: Math.floor(l.packets) }));
  const bad = active.find((l) => !offered.includes(l.grams));
  const mix = checkMix(active as PacketLine[], availableKg);
  const detailed = active.map((l) => ({ ...l, label: packetLabel(l.grams), weightKg: (l.grams * l.packets) / 1000, amount: lineAmount(l.packets, l.grams, pricePerKg) }));
  const totalPackets = active.reduce((s, l) => s + l.packets, 0);
  const totalAmount = Math.round(detailed.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const base = { lines: detailed, totalKg: mix.usedKg, totalPackets, totalAmount, remainingKg: mix.remainingKg };
  if (bad) return { ok: false, error: `${packetLabel(bad.grams)} packets are not offered for this pickle.`, ...base };
  if (!mix.ok) return { ok: false, error: mix.error, ...base };
  return { ok: true, ...base };
}
/** Largest whole number of packets of one size that still fits in the available stock. */
export function maxPackets(availableKg: number, grams: number, alreadyUsedGrams = 0): number {
  const left = kgToGrams(availableKg) - alreadyUsedGrams;
  return left > 0 && grams > 0 ? Math.floor(left / grams) : 0;
}
/** Price of one packet (never invented: manufacturer price per kg x packet weight). */
export const pricePerPacket = (pricePerKg: number, grams: number): number => Math.round(((grams / 1000) * pricePerKg) * 100) / 100;

// ---------- Receipt ----------
export interface ReceiptLineInput { itemId: string; dispatched: number; received: number; note?: string }
export function validateReceipt(lines: ReceiptLineInput[]): { ok: boolean; error?: string; discrepancy: boolean } {
  let discrepancy = false;
  for (const l of lines) {
    if (!Number.isInteger(l.received) || l.received < 0) return { ok: false, error: 'Received packets must be a whole number.', discrepancy };
    if (l.received > l.dispatched) return { ok: false, error: `You cannot receive more than the ${l.dispatched} dispatched packets.`, discrepancy };
    if (l.received < l.dispatched) { discrepancy = true; if (!(l.note ?? '').trim()) return { ok: false, error: 'Add a note for every line that arrived short.', discrepancy }; }
  }
  return { ok: true, discrepancy };
}

// ---------- Misc ----------
/** Idempotency key: a double tap on Submit sends the same key so the database returns the same request. */
export const newIdempotencyKey = (): string => `shop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const shortDate = (iso?: string | null): string => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
