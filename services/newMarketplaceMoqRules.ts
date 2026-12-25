// Pure MOQ rules (no backend imports). All marketplace quantities are kilograms.

/** Blank means "no minimum". Anything else must be a positive number with at most 3 decimals. Never rounded. */
export function parseMoqInput(raw: string): { ok: true; value: number | null } | { ok: false; error: string } {
  const t = (raw ?? '').trim();
  if (t === '') return { ok: true, value: null };
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return { ok: false, error: 'Minimum order quantity must be a positive number with at most 3 decimals.' };
  const v = Number(t);
  if (!(v > 0)) return { ok: false, error: 'Minimum order quantity must be greater than zero.' };
  if (v > 1_000_000) return { ok: false, error: 'Minimum order quantity is out of range.' };
  return { ok: true, value: v };
}

/** Returns an error message when the requested kilograms are below the listing minimum, else null. */
export function checkMoq(requestedKg: number, moqKg: number | null | undefined, name = 'this ingredient'): string | null {
  if (moqKg == null) return null;
  return requestedKg < moqKg ? `Minimum order quantity for ${name} is ${moqKg} kg; you requested ${requestedKg} kg.` : null;
}
