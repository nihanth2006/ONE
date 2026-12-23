/**
 * Pure, framework-free rules for the guided Manufacturer "New Batch" workflow
 * (Steps A–E in `app/manufacturer/newBatchRecipeVerification.tsx`).
 *
 * Strictly preserves backend authorization: never grants access or invents
 * product assignments — only classifies real Supabase lookup results and
 * translates database errors into clear, actionable messages.
 */

export type ProductAssignmentStatus = 'assigned' | 'unassigned' | 'unknown';

export interface QuantityValidationResult {
  valid: boolean;
  value: number;
  error: string | null;
}

export interface BatchReadinessInput {
  hasProduct: boolean;
  productName: string;
  assignmentStatus?: ProductAssignmentStatus;
  quantityInput: string;
  hasPrepSteps: boolean;
  ingredientCount: number;
  readyIngredientCount: number;
  shortageIngredientCount: number;
  /**
   * Result of the server-side `new_production_check` (recipe data, preservation period, raw-material
   * availability). No Admin assignment or recipe approval is required. When supplied, production can start only if `ok`.
   * `checked: false` means the check has not completed (loading or unreachable).
   */
  serverCheck?: { checked: boolean; ok: boolean; errors: string[] } | null;
}

export interface BatchReadinessResult {
  canStart: boolean;
  quantity: QuantityValidationResult;
  blockingReasons: string[];
  warnings: string[];
  prerequisites: {
    label: string;
    ok: boolean;
    detail: string;
  }[];
}

export interface TranslatedProductionError {
  userMessage: string;
  category: 'assignment' | 'recipe' | 'auth' | 'validation' | 'stock' | 'duplicate' | 'network' | 'unknown';
  technicalDetail: string;
}

/**
 * Classifies whether a pickle product is assigned to the signed-in manufacturer.
 */
export function resolveProductAssignmentStatus(
  productId: string,
  assignedProductIds: Set<string> | null
): ProductAssignmentStatus {
  if (!productId || assignedProductIds === null) return 'unknown';
  return assignedProductIds.has(productId) ? 'assigned' : 'unassigned';
}

/**
 * Validates the production quantity input ("How much pickle do you want to produce?").
 */
export function validateProductionQuantity(raw: string): QuantityValidationResult {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      value: 0,
      error: 'Enter how many kilograms (KG) of pickle you want to produce.',
    };
  }
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed < 0) {
      return {
        valid: false,
        value: 0,
        error: 'Quantity cannot be negative. Enter a number greater than 0 KG.',
      };
    }
    return {
      valid: false,
      value: 0,
      error: 'Enter a valid number in KG (up to 3 decimal places, e.g. 25 or 12.5).',
    };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) {
    return {
      valid: false,
      value: 0,
      error: 'Quantity must be greater than 0 KG.',
    };
  }
  if (value > 100000) {
    return {
      valid: false,
      value: 0,
      error: 'Quantity looks too large. Please double-check the batch size in KG.',
    };
  }
  return { valid: true, value, error: null };
}

/**
 * Evaluates Step D ("Review Batch Details") readiness before Step E confirmation.
 * Production can start only when the server-side check (assignment, verified recipe, stock) passes.
 */
export function evaluateBatchReadiness(input: BatchReadinessInput): BatchReadinessResult {
  const quantity = validateProductionQuantity(input.quantityInput);
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  if (!input.hasProduct) {
    blockingReasons.push('Select a pickle product in Step A first.');
  }
  if (!quantity.valid && quantity.error) {
    blockingReasons.push(quantity.error);
  }
  if (!input.hasPrepSteps && input.hasProduct) {
    warnings.push('Preparation steps are not loaded for this pickle yet. Review your kitchen sheet before starting.');
  }
  if (input.shortageIngredientCount > 0 && quantity.valid) {
    warnings.push(
      `${input.shortageIngredientCount} ingredient(s) show low or expired stock for ${quantity.value} KG.`
    );
  }
  const server = input.serverCheck;
  if (server) {
    if (server.checked && !server.ok) {
      for (const e of server.errors) if (e && !blockingReasons.includes(e)) blockingReasons.push(e);
    } else if (!server.checked && input.hasProduct && quantity.valid) {
      blockingReasons.push('Checking the recipe and raw-material stock…');
    }
  }

  const prerequisites = [
    {
      label: 'Pickle selected',
      ok: input.hasProduct,
      detail: input.hasProduct ? input.productName || 'Ready' : 'Choose a pickle in Step A',
    },
    {
      label: 'Production quantity entered',
      ok: quantity.valid,
      detail: quantity.valid ? `${quantity.value} KG planned` : 'Enter a valid amount in KG',
    },
    {
      label: 'Preparation steps reviewed',
      ok: input.hasPrepSteps,
      detail: input.hasPrepSteps ? '4 steps ready' : 'Not loaded yet',
    },
    ...(server
      ? [
          {
            label: 'Recipe & raw-material stock',
            ok: server.checked && server.ok,
            detail: !server.checked ? 'Checking…' : server.ok ? 'Ready' : `${server.errors.length} issue(s) to fix`,
          },
        ]
      : []),
  ];

  return {
    canStart: blockingReasons.length === 0,
    quantity,
    blockingReasons,
    warnings,
    prerequisites,
  };
}

/**
 * Converts Supabase / RPC errors into simple, actionable user messages while
 * preserving the original error string for developer console logging.
 */
export function translateProductionStartError(err: unknown): TranslatedProductionError {
  const obj = typeof err === 'object' && err !== null ? (err as { message?: unknown; code?: unknown }) : {};
  const rawMessage = String(obj.message ?? err ?? 'Unknown error').trim();
  const code = String(obj.code ?? '').trim();
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('not assigned to your manufacturing unit') ||
    (code === '42501' && lower.includes('assigned'))
  ) {
    // Legacy servers only: assignment is no longer required, so never tell the manufacturer to wait for an administrator.
    return {
      userMessage: 'This batch could not be started for this pickle. Please try again, or contact support if it continues.',
      category: 'assignment',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (code !== '23502' && (lower.includes('recipe') || lower.includes('approval snapshot') || lower.includes('preservation period') || lower.includes('maturation') || lower.includes('shelf life'))) {
    return {
      userMessage: rawMessage,
      category: 'recipe',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (lower.includes('only approved manufacturers can produce') || (code === '42501' && lower.includes('approved'))) {
    return {
      userMessage:
        'Your manufacturing account is not approved to start production yet. Please contact the administrator to verify your account approval.',
      category: 'auth',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (code === '28000' || lower.includes('please sign in') || lower.includes('jwt') || lower.includes('not authenticated')) {
    return {
      userMessage: 'Your sign-in session has expired. Please sign in again and retry.',
      category: 'auth',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (code === '22023' || lower.includes('planned output must be positive') || lower.includes('future')) {
    return {
      userMessage: 'Please enter a production quantity greater than 0 KG and a valid date (today or earlier).',
      category: 'validation',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (lower.includes('insufficient')) {
    return {
      userMessage: `Not enough raw material stock to start this batch. ${rawMessage}`,
      category: 'stock',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (
    code === '23502' &&
    (lower.includes('new_batch_preservation') || lower.includes('recipe_id') || lower.includes('recipe_snapshot_id'))
  ) {
    return {
      userMessage:
        'The batch could not be saved because its recipe details are incomplete. Open the recipe, complete it and try again.',
      category: 'validation',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (code === '23505' || lower.includes('duplicate') || lower.includes('identical batch')) {
    return {
      userMessage: 'An identical batch was just started. Check Production before starting another.',
      category: 'duplicate',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  if (code === 'NOT_CONFIGURED' || lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      userMessage: 'Could not reach the server. Check your internet connection and try again.',
      category: 'network',
      technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
    };
  }

  return {
    userMessage: 'Could not start this batch right now. Please check your details and try again, or contact support if this continues.',
    category: 'unknown',
    technicalDetail: `[${code || 'NO_CODE'}] ${rawMessage}`,
  };
}

/**
 * Computes exact 7-step workflow completion percentage rounded to 2 decimal places:
 * 0/7=0, 1/7=14.29, 2/7=28.57, 3/7=42.86, 4/7=57.14, 5/7=71.43, 6/7=85.71, 7/7=100.
 */
export function computeSevenStepPercentage(completedSteps: number, totalSteps = 7): number {
  const safeTotal = totalSteps > 0 ? totalSteps : 7;
  const clamped = Math.max(0, Math.min(safeTotal, Math.floor(completedSteps)));
  return Math.round((clamped / safeTotal) * 10000) / 100;
}
