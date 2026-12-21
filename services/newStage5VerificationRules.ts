// Pure Stage 5 pre-production verification rules.
// Evaluates dynamic ingredient scaling, FIFO usable lot eligibility, shortages, and production start gating.

export interface RawLotForCheck {
  id: string;
  lotCode: string;
  materialName: string;
  materialKey?: string;
  unit: string;
  onHandQuantity: number;
  reservedQuantity: number;
  expiryDate: string | null;
  status: string; // ACTIVE | DEPLETED | QUARANTINE | EXPIRED
}

export interface RecipeIngredientForCheck {
  id: string;
  name: string;
  quantityPerKg: number;
  unit: string;
}

export type IngredientEligibility = 'READY' | 'SHORTFALL' | 'EXPIRED_OR_BLOCKED' | 'NO_STOCK';

export interface IngredientVerificationLine {
  ingredientId: string;
  name: string;
  unit: string;
  quantityPerKg: number;
  requiredQty: number;
  availableUsableQty: number;
  blockedOrExpiredQty: number;
  shortageQty: number;
  eligibility: IngredientEligibility;
  fifoLots: { lotCode: string; usableQty: number; expiryDate: string | null }[];
  nearestExpiryDate: string | null;
}

export interface Stage5ReadinessResult {
  canStart: boolean;
  blockingReasons: string[];
  lines: IngredientVerificationLine[];
}

export function normalizeMaterialKey(name: string): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function convertQty(qty: number, fromUnit: string, toUnit: string): number | null {
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();
  if (f === t) return qty;
  if (f === 'g' && t === 'kg') return qty / 1000;
  if (f === 'kg' && t === 'g') return qty * 1000;
  if (f === 'ml' && (t === 'l' || t === 'litre' || t === 'litres')) return qty / 1000;
  if ((f === 'l' || f === 'litre' || f === 'litres') && t === 'ml') return qty * 1000;
  return null;
}

export function evaluateStage5Ingredients(
  ingredients: RecipeIngredientForCheck[],
  lots: RawLotForCheck[],
  plannedKg: number,
  todayIso: string = new Date().toISOString().slice(0, 10)
): IngredientVerificationLine[] {
  const safeKg = Number.isFinite(plannedKg) && plannedKg > 0 ? plannedKg : 0;

  return ingredients.map((ing) => {
    const key = normalizeMaterialKey(ing.name);
    const requiredQty = roundQty(Number(ing.quantityPerKg) * safeKg);

    const matchingLots = lots.filter((lot) => {
      const lk = lot.materialKey ? normalizeMaterialKey(lot.materialKey) : normalizeMaterialKey(lot.materialName);
      return lk === key;
    });

    const usableCandidates: { lotCode: string; usableQty: number; expiryDate: string | null }[] = [];
    let blockedOrExpiredQty = 0;

    for (const lot of matchingLots) {
      const free = Math.max(0, Number(lot.onHandQuantity) - Number(lot.reservedQuantity));
      const converted = convertQty(free, lot.unit, ing.unit);
      if (converted === null || converted <= 0) continue;

      const isExpired = Boolean(lot.expiryDate && lot.expiryDate < todayIso);
      const isBlocked = lot.status !== 'ACTIVE' || isExpired;
      if (isBlocked) {
        blockedOrExpiredQty += converted;
      } else {
        usableCandidates.push({
          lotCode: lot.lotCode,
          usableQty: roundQty(converted),
          expiryDate: lot.expiryDate,
        });
      }
    }

    // FIFO order: earliest expiry date first, non-expiring lots last
    usableCandidates.sort((a, b) => {
      if (a.expiryDate && b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
      if (a.expiryDate) return -1;
      if (b.expiryDate) return 1;
      return a.lotCode.localeCompare(b.lotCode);
    });

    const availableUsableQty = roundQty(usableCandidates.reduce((s, l) => s + l.usableQty, 0));
    const roundedBlocked = roundQty(blockedOrExpiredQty);
    const shortageQty = safeKg > 0 ? roundQty(Math.max(0, requiredQty - availableUsableQty)) : 0;

    let eligibility: IngredientEligibility;
    if (safeKg <= 0) {
      if (availableUsableQty > 0) eligibility = 'READY';
      else if (roundedBlocked > 0) eligibility = 'EXPIRED_OR_BLOCKED';
      else eligibility = 'NO_STOCK';
    } else if (availableUsableQty >= requiredQty && requiredQty > 0) {
      eligibility = 'READY';
    } else if (availableUsableQty <= 0 && roundedBlocked > 0) {
      eligibility = 'EXPIRED_OR_BLOCKED';
    } else if (availableUsableQty <= 0) {
      eligibility = 'NO_STOCK';
    } else {
      eligibility = 'SHORTFALL';
    }

    return {
      ingredientId: ing.id,
      name: ing.name,
      unit: ing.unit,
      quantityPerKg: Number(ing.quantityPerKg),
      requiredQty,
      availableUsableQty,
      blockedOrExpiredQty: roundedBlocked,
      shortageQty,
      eligibility,
      fifoLots: usableCandidates,
      nearestExpiryDate: usableCandidates.find((l) => l.expiryDate)?.expiryDate ?? null,
    };
  });
}

export function evaluateStage5Readiness(args: {
  recipeStatus: string | null;
  plannedKg: number;
  lines: IngredientVerificationLine[];
  checkedItems: Record<string, boolean>;
}): Stage5ReadinessResult {
  const blockingReasons: string[] = [];

  if (!args.recipeStatus) {
    blockingReasons.push('No recipe is mapped to the selected pickle product.');
  } else if (args.recipeStatus !== 'Approved') {
    blockingReasons.push(`Selected recipe is "${args.recipeStatus}". Only an Approved recipe can start production.`);
  }

  if (args.lines.length === 0) {
    blockingReasons.push('Selected recipe has no ingredients configured.');
  }

  if (!Number.isFinite(args.plannedKg) || args.plannedKg <= 0) {
    blockingReasons.push('Enter a planned batch size greater than 0 kg.');
  } else {
    for (const line of args.lines) {
      if (line.eligibility === 'EXPIRED_OR_BLOCKED') {
        blockingReasons.push(`${line.name}: only expired or quarantined stock found.`);
      } else if (line.eligibility === 'NO_STOCK') {
        blockingReasons.push(`${line.name}: no usable raw material stock in inventory.`);
      } else if (line.eligibility === 'SHORTFALL') {
        blockingReasons.push(`${line.name}: short by ${line.shortageQty} ${line.unit}.`);
      }
    }
  }

  const allChecked =
    args.lines.length > 0 && args.lines.every((line) => Boolean(args.checkedItems[line.ingredientId]));
  if (!allChecked && args.lines.length > 0) {
    blockingReasons.push('Verify and tick every mandatory ingredient before starting production.');
  }

  return {
    canStart: blockingReasons.length === 0,
    blockingReasons,
    lines: args.lines,
  };
}
