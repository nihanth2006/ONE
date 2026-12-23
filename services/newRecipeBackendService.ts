// Manufacturer recipes backed by Supabase (new_recipes / new_recipe_ingredients). No mock recipes.
// Versioning is internal (immutable snapshots on approval); the UI only ever sees the current recipe.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from './newMfgBackendService';
import type { PickleRecipeRecord, RecipeIngredient, RecipeVersion } from './newRecipeService';

const STATUS_LABEL: Record<string, RecipeVersion['status']> = {
  DRAFT: 'Active',
  SUBMITTED: 'Active',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ARCHIVED: 'Archived',
};

export async function loadRecipeRecords(): Promise<PickleRecipeRecord[]> {
  if (!supabase) return [];
  const [prod, rec] = await Promise.all([
    supabase.from('customer_products').select('id, name, category').eq('is_active', true).order('name'),
    supabase
      .from('new_recipes')
      .select('id, product_id, status, revision, shelf_life_days, maturation_days, process_notes, created_at, reviewed_at, new_recipe_ingredients(id, material_name, quantity_per_kg, unit)')
      .neq('status', 'ARCHIVED'),
  ]);
  const byProduct = new Map<string, any[]>();
  // Keep ALL non-archived versions per product so Stage 5 and Recipe Details show the true history.
  for (const r of rec.data ?? []) {
    const list = byProduct.get(r.product_id) ?? [];
    list.push(r);
    byProduct.set(r.product_id, list);
  }
  // Newest revision first: the manufacturer's most recent recipe is the default. Approval status no longer ranks recipes.
  for (const list of byProduct.values()) {
    list.sort((a, b) => Number(b.revision ?? 0) - Number(a.revision ?? 0));
  }
  return (prod.data ?? []).map((p: any) => {
    const rows = byProduct.get(p.id) ?? [];
    if (rows.length === 0) {
      return { productId: p.id, pickleName: p.name, category: p.category ?? '', recipeId: '—', currentVersion: '', versions: [], hasRecipe: false };
    }
    const versions: RecipeVersion[] = rows.map((r: any) => {
      const ingredients: RecipeIngredient[] = (r.new_recipe_ingredients ?? []).map((i: any) => ({
        id: i.id,
        name: i.material_name,
        category: 'Seasoning',
        quantity: Number(i.quantity_per_kg),
        unit: i.unit,
        qualityGrade: '',
        specification: '',
        mandatory: true,
        allergenInfo: '',
      }));
      const shelfLifeDays = r.shelf_life_days == null ? null : Number(r.shelf_life_days);
      return {
        recipeId: String(r.id),
        versionNumber: String(r.revision),
        recipeName: `${p.name} recipe`,
        ingredients,
        preparationInstructions: r.process_notes ? String(r.process_notes).split('\n').filter(Boolean) : [],
        preservationRequirements: {
          method: '',
          durationDays: r.maturation_days == null ? null : Number(r.maturation_days),
          storageConditions: '',
          shelfLifeMonths: shelfLifeDays == null ? null : Math.round(shelfLifeDays / 30),
          shelfLifeDays,
        },
        expectedYieldKg: null,
        batchSizeKg: null,
        preparationDurationHours: null,
        status: STATUS_LABEL[r.status] ?? 'Draft',
        createdBy: '',
        createdDate: String(r.created_at ?? '').slice(0, 10),
        modificationReason: '',
        approvalDate: r.reviewed_at ? String(r.reviewed_at).slice(0, 10) : undefined,
      };
    });
    const primary = rows[0];
    return {
      productId: p.id,
      pickleName: p.name,
      category: p.category ?? '',
      recipeId: `REC-${String(primary.id).slice(0, 8).toUpperCase()}`,
      currentVersion: versions[0].versionNumber,
      versions,
      hasRecipe: true,
    };
  });
}

export function useNewRecipes() {
  const [records, setRecords] = useState<PickleRecipeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await loadRecipeRecords());
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const getByProductId = useCallback((id: string) => records.find((r) => r.productId === id) ?? null, [records]);
  return { records, loading, refresh, getByProductId };
}

/** Saves the manufacturer's own recipe. It is usable for production immediately: no Admin approval or verification. */
export async function saveRecipeDirect(args: {
  productId: string;
  shelfLifeDays: number | null;
  maturationDays: number | null;
  processNotes: string;
  ingredients: { materialName: string; quantityPerKg: number; unit?: string }[];
  evidenceReference?: string;
}): Promise<string> {
  const id = await newMfgBackend.recipeSave(args.productId, args.shelfLifeDays, args.maturationDays, args.processNotes, args.ingredients);
  if (args.evidenceReference && args.evidenceReference.trim().length >= 10) await newMfgBackend.recipeSetEvidence(id, args.evidenceReference.trim());
  return id;
}

/** Legacy path kept for older screens: saves a draft and optionally submits it for admin review (no longer required for production). */
export async function saveRecipeForApproval(args: {
  productId: string;
  shelfLifeDays: number | null;
  maturationDays: number | null;
  processNotes: string;
  ingredients: { materialName: string; quantityPerKg: number; unit?: string }[];
  submit: boolean;
  evidenceReference?: string;
}): Promise<string> {
  const id = await newMfgBackend.recipeSave(args.productId, args.shelfLifeDays, args.maturationDays, args.processNotes, args.ingredients);
  if (args.evidenceReference && args.evidenceReference.length >= 10) await newMfgBackend.recipeSetEvidence(id, args.evidenceReference);
  if (args.submit) await newMfgBackend.recipeSubmit(id);
  return id;
}
