// Pure, zero-dependency rules for the 4-step Pickle Preparation Library.
// Strictly validates product_id ownership and 1..4 ordering without inventing or mixing steps.

export interface PicklePreparationStep {
  id: string;
  productId: string;
  productName: string;
  stepNumber: 1 | 2 | 3 | 4;
  stepDescription: string;
}

/**
 * Keeps ONLY rows whose product_id strictly matches requestedProductId.
 * Requires exactly four unique steps numbered 1, 2, 3, and 4 with non-empty descriptions.
 * Never mixes steps from another product or invents missing steps.
 */
export function normalizePreparationSteps(
  requestedProductId: string,
  rows: ReadonlyArray<Record<string, any>> | null | undefined
): PicklePreparationStep[] {
  if (!requestedProductId || !Array.isArray(rows) || rows.length === 0) return [];

  const byStep = new Map<number, PicklePreparationStep>();
  for (const row of rows) {
    const pid = String(row?.product_id ?? '');
    if (pid !== requestedProductId) continue;
    const stepNum = Number(row?.step_number);
    if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 4) continue;
    const desc = String(row?.step_description ?? '').trim();
    if (!desc) continue;
    if (byStep.has(stepNum)) continue;
    byStep.set(stepNum, {
      id: String(row?.id ?? `${pid}-${stepNum}`),
      productId: pid,
      productName: String(row?.product_name ?? ''),
      stepNumber: stepNum as 1 | 2 | 3 | 4,
      stepDescription: desc,
    });
  }

  if (byStep.size !== 4) return [];
  return [1, 2, 3, 4].map((n) => byStep.get(n)!);
}

/** Formats a step number as two digits: 01, 02, 03, 04. */
export function formatPreparationStepNumber(stepNumber: number): string {
  return String(stepNumber).padStart(2, '0');
}
