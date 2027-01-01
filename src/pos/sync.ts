import { apiClient, ensureCsrfCookie } from "../api/client";
import {
  listPendingSales,
  markSaleRejected,
  markSaleSynced,
  saveBootstrapToIdb,
  updateMeta,
  type PosCatalogItem,
} from "./db";

export async function bootstrapPosOnline(): Promise<boolean> {
  const { data, error } = await apiClient.GET("/api/v1/pos/bootstrap/");
  if (error || !data) return false;

  const catalog: PosCatalogItem[] = data.catalog.map((v) => ({
    id: v.id,
    business_unit: v.business_unit,
    sku: v.sku,
    barcode: v.barcode ?? null,
    product_name: v.product_name,
    size_label: v.size_label ?? "",
    uom_code: v.uom_code,
    retail_price_kobo: v.retail_price_kobo ?? 0,
    wholesale_price_kobo: v.wholesale_price_kobo ?? 0,
    min_wholesale_qty: Number.parseFloat(v.min_wholesale_qty ?? "1") || 1,
    image_url: v.image_url || undefined,
    category_name: v.category_name,
    colour: v.colour,
    available_qty: Number.parseFloat(v.available_qty),
  }));

  await saveBootstrapToIdb(
    {
      business_name: data.business_name,
      contact_phone: data.contact_phone,
      physical_address: data.physical_address,
      tax_enabled: data.tax_enabled,
      tax_rate_bps: data.tax_rate_bps,
      tax_label: data.tax_label,
      units: data.units,
      // A backend from before this field sends nothing: keep what the device remembers
      open_shifts: (data.open_shifts as typeof data.open_shifts | undefined)
        ? Object.fromEntries(data.open_shifts.map((s) => [s.business_unit, s.id]))
        : undefined,
    },
    catalog,
  );
  return true;
}

export interface SyncResult {
  syncedCount: number;
  conflictCount: number;
  rejectedCount: number;
  /** The sales could not be sent at all, for example a dropped connection or an ended login. */
  failed: boolean;
}

const NOTHING_SENT: SyncResult = {
  syncedCount: 0,
  conflictCount: 0,
  rejectedCount: 0,
  failed: false,
};

export async function syncPendingPosSales(): Promise<SyncResult> {
  try {
    return await sendPendingSales();
  } catch {
    return { ...NOTHING_SENT, failed: true };
  }
}

async function sendPendingSales(): Promise<SyncResult> {
  const all = await listPendingSales();
  const unsynced = all.filter((s) => !s.synced);
  if (unsynced.length === 0) {
    return NOTHING_SENT;
  }

  await ensureCsrfCookie();
  const { data, error } = await apiClient.POST("/api/v1/pos/sync/", {
    body: {
      sales: unsynced.map((s) => ({
        client_uuid: s.client_uuid,
        business_unit: s.business_unit,
        items: s.items.map((i) => ({
          variant_id: i.variant_id,
          qty: String(i.qty),
          force_wholesale: i.force_wholesale,
        })),
        payment_method: s.payment_method,
        discount_kobo: s.discount_kobo,
        customer_name: s.customer_name,
        shift_id: s.shift_id,
        device_code: s.device_code,
        offline_receipt_number: s.order_number,
        is_offline_sale: true,
        offline_occurred_at: s.offline_occurred_at,
        payment_reference: "",
      })),
    },
  });

  if (error || !data) {
    return { ...NOTHING_SENT, failed: true };
  }

  let conflicts = 0;
  for (const res of data.results) {
    conflicts += res.conflict_count;
    await markSaleSynced(res.client_uuid, res.order_number, res.conflict_count);
  }

  const rejected = (data.rejected as typeof data.rejected | undefined) ?? [];
  for (const sale of rejected) {
    await markSaleRejected(sale.client_uuid, sale.detail);
  }

  await updateMeta(() => ({ last_sync_at: data.synced_at }));
  return {
    syncedCount: data.results.length,
    conflictCount: conflicts,
    rejectedCount: rejected.length,
    failed: false,
  };
}
