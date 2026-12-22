// Pure form rules for the manual preservation verification (no I/O, no calendar).
/** Validates the manual-verification form. Blank or invalid values are reported, never defaulted to 0. */
export function validateVerification(durationRaw: string, tempRaw: string, startRaw: string): { ok: true; durationDays: number; temperatureC: number; startDate: string } | { ok: false; message: string } {
  const d = durationRaw.trim(), t = tempRaw.trim(), st = startRaw.trim();
  if (!/^[0-9]+$/.test(d) || Number(d) < 1 || Number(d) > 3650) return { ok: false, message: 'Enter the actual preservation duration in whole days (1 or more).' };
  if (t === '' || !Number.isFinite(Number(t)) || Number(t) < -30 || Number(t) > 90) return { ok: false, message: 'Enter the actual preservation temperature in °C (between -30 and 90).' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(st) || Number.isNaN(new Date(st).getTime())) return { ok: false, message: 'Enter the preservation start date as YYYY-MM-DD.' };
  return { ok: true, durationDays: Number(d), temperatureC: Number(t), startDate: st };
}

