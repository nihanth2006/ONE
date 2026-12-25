import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';
import { supabase } from '@/lib/supabase';

export interface SupplierConfirmedRequirement {
  id: string;
  supplierUserId: string;
  supplierBusinessName: string;
  ingredientName: string;
  requiredQuantityKg: number;
  qualityGrade: string;
  desiredPurchaseDate: string;
  desiredDeliveryDate: string;
  deliveryLocation: string;
  status: string;
  supplierResponseNote: string;
  createdAt: string;
}

export const newPurchaseOrderWorkflow = {
  async getManufacturerFulfilledRequirements(): Promise<SupplierConfirmedRequirement[]> {
    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; items?: any[] }>(
      'new-procurement',
      { action: 'receiving_queue' }
    );
    if (!res.ok || !Array.isArray(res.data?.items)) {
      return [];
    }

    return res.data.items
      .filter((item: any) => item.hasPurchaseOrder === false && item.canConfirmPo === true)
      .map((item: any) => ({
        id: String(item.sourceRequirementId || item.requestId || item.id),
        supplierUserId: String(item.supplierUserId || item.fpoId || ''),
        supplierBusinessName: String(item.fpoName || 'Verified Supplier'),
        ingredientName: String(item.ingredientName || ''),
        requiredQuantityKg: Number(item.quantityOrdered || 0),
        qualityGrade: String(item.qualityGrade || 'Grade A'),
        desiredPurchaseDate: String(item.createdAt || '').slice(0, 10),
        desiredDeliveryDate: String(item.expectedDeliveryDate || ''),
        deliveryLocation: String(item.deliveryAddress || 'Plant Warehouse'),
        status: String(item.status || 'ACCEPTED').toLowerCase(),
        supplierResponseNote: String(item.dispatchNotes || ''),
        createdAt: String(item.createdAt || ''),
      }));
  },

  /** Creates (or returns the existing) purchase order for a supplier-confirmed/fulfilled requirement. Safe to call repeatedly: the database serialises
   *  the call and keeps one active purchase order per requirement. */
  async createPurchaseOrderFromRequirement(
    requirementId: string
  ): Promise<{ ok: boolean; error?: string; poId?: string; poNumber?: string; alreadyExisted?: boolean; purchaseOrder?: any }> {
    if (!supabase) return { ok: false, error: 'Backend is not configured.' };
    const { data, error } = await supabase.rpc('new_po_from_requirement', { p_requirement_id: requirementId });
    if (error) return { ok: false, error: error.message || 'Failed to create Purchase Order.' };
    return {
      ok: true,
      poId: data?.purchaseOrderId ? String(data.purchaseOrderId) : undefined,
      poNumber: data?.poNumber ? String(data.poNumber) : undefined,
      alreadyExisted: Boolean(data?.alreadyExisted),
    };
  },
};
