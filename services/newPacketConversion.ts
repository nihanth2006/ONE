// Packet conversion for shop-owner (outlet) stock. Pure and exact: all arithmetic is done in whole grams, never floating kg.
// Example: 10 kg -> 10 g = 1000, 20 g = 500, 50 g = 200, 250 g = 40, 500 g = 20, 1 kg = 10.

export const PACKET_GRAMS = [10, 20, 50, 100, 250, 500, 1000] as const;
export type PacketGrams = (typeof PACKET_GRAMS)[number];

export const packetLabel = (g: number): string => (g >= 1000 && g % 1000 === 0 ? `${g / 1000} kg` : `${g} g`);

/** kg (may have up to 3 decimals) -> integer grams. Invalid / negative input becomes 0. */
export function kgToGrams(kg: number): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  return Math.round(kg * 1000);
}

/** How many whole packets of `packetG` grams fit in `kg` kilograms. */
export function packetsFromKg(kg: number, packetG: number): number {
  if (!Number.isFinite(packetG) || packetG <= 0) return 0;
  return Math.floor(kgToGrams(kg) / packetG);
}

export interface PacketRow { grams: number; label: string; packets: number; leftoverGrams: number }

/** The conversion table for every supported packet size. */
export function convertStock(kg: number): PacketRow[] {
  const total = kgToGrams(kg);
  return PACKET_GRAMS.map((g) => ({ grams: g, label: packetLabel(g), packets: Math.floor(total / g), leftoverGrams: total % g }));
}

export interface PacketLine { grams: number; packets: number }

export const usedGrams = (lines: PacketLine[]): number =>
  lines.reduce((s, l) => s + (Number.isFinite(l.packets) && l.packets > 0 ? Math.floor(l.packets) * l.grams : 0), 0);

export interface MixResult { ok: boolean; usedKg: number; remainingKg: number; error?: string }

/** Validate a mixed allocation (e.g. 50 x 250 g + 20 x 500 g) against saleable stock. Never allows more than is available. */
export function checkMix(lines: PacketLine[], availableKg: number): MixResult {
  const avail = kgToGrams(availableKg);
  for (const l of lines) {
    if (!PACKET_GRAMS.includes(l.grams as PacketGrams)) return { ok: false, usedKg: 0, remainingKg: availableKg, error: `Unsupported packet size ${l.grams} g.` };
    if (l.packets < 0 || !Number.isInteger(l.packets)) return { ok: false, usedKg: 0, remainingKg: availableKg, error: 'Packets must be whole numbers.' };
  }
  const used = usedGrams(lines);
  if (used > avail) return { ok: false, usedKg: used / 1000, remainingKg: (avail - used) / 1000, error: `This needs ${used / 1000} kg but only ${avail / 1000} kg is saleable.` };
  return { ok: true, usedKg: used / 1000, remainingKg: (avail - used) / 1000 };
}

/** Line amount for a shop request line: exact kg x price per kg, rounded to paise. */
export const lineAmount = (packets: number, packetG: number, pricePerKg: number): number =>
  Math.round(((packets * packetG) / 1000) * pricePerKg * 100) / 100;
