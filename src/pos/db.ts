import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/**
 * Offline POS IndexedDB store.
 * SECURITY INVARIANT: Never store buying_cost_kobo or any profit figures on the device.
 */

export interface PosCatalogItem {
  id: string;
  business_unit: string;
  sku: string;
  barcode: string | null;
  product_name: string;
  size_label: string;
  uom_code: string;
  retail_price_kobo: number;
  wholesale_price_kobo: number;
  min_wholesale_qty: number;
  /** Optional: catalogs cached before these were added do not have them. */
  image_url?: string;
  available_qty?: number;
}

export interface PosUnitMeta {
  id: string;
  name: string;
  receipt_prefix: string;
  max_discount_bps: number;
}

export interface PosBootstrapMeta {
  key: "bootstrap";
  business_name: string;
  contact_phone: string;
  physical_address: string;
  tax_enabled: boolean;
  tax_rate_bps: number;
  tax_label: string;
  units: PosUnitMeta[];
  device_code: string;
  last_sync_at: string | null;
  local_receipt_seq: number;
}

export interface PosPendingSaleLine {
  variant_id: string;
  sku: string;
  product_name: string;
  size_label: string;
  qty: number;
  unit_price_kobo: number;
  force_wholesale: boolean;
  line_total_kobo: number;
}

export interface PosPendingSale {
  client_uuid: string;
  business_unit: string;
  order_number: string;
  device_code: string;
  shift_id: string | null;
  payment_method: "cash" | "bank_transfer" | "card_terminal";
  discount_kobo: number;
  subtotal_kobo: number;
  tax_kobo: number;
  total_kobo: number;
  customer_name: string;
  items: PosPendingSaleLine[];
  offline_occurred_at: string;
  synced: boolean;
  conflict_count: number;
  print_count: number;
}

export interface PosHeldLocalSale {
  id: string;
  label: string;
  created_at: string;
  items: PosPendingSaleLine[];
}

interface PosDbSchema extends DBSchema {
  meta: { key: string; value: PosBootstrapMeta };
  catalog: { key: string; value: PosCatalogItem };
  pending_sales: { key: string; value: PosPendingSale };
  held_sales: { key: string; value: PosHeldLocalSale };
}

let dbPromise: Promise<IDBPDatabase<PosDbSchema>> | null = null;

export function getPosDb(): Promise<IDBPDatabase<PosDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PosDbSchema>("kbiz_pos_v1", 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
        if (!db.objectStoreNames.contains("catalog")) db.createObjectStore("catalog", { keyPath: "id" });
        if (!db.objectStoreNames.contains("pending_sales")) {
          db.createObjectStore("pending_sales", { keyPath: "client_uuid" });
        }
        if (!db.objectStoreNames.contains("held_sales")) {
          db.createObjectStore("held_sales", { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

export function formatOfflineReceiptNumber(deviceCode: string, seq: number): string {
  const prefix = (deviceCode || "POS01").trim().toUpperCase();
  return `${prefix}-${String(seq).padStart(6, "0")}`;
}

export async function saveBootstrapToIdb(
  meta: Omit<PosBootstrapMeta, "key" | "local_receipt_seq" | "last_sync_at">,
  catalog: PosCatalogItem[],
): Promise<PosBootstrapMeta> {
  const db = await getPosDb();
  const existing = await db.get("meta", "bootstrap");
  const nextMeta: PosBootstrapMeta = {
    key: "bootstrap",
    ...meta,
    device_code: existing?.device_code || meta.device_code || "POS01",
    local_receipt_seq: existing?.local_receipt_seq ?? 0,
    last_sync_at: new Date().toISOString(),
  };

  const tx = db.transaction(["meta", "catalog"], "readwrite");
  await tx.objectStore("meta").put(nextMeta);
  const catStore = tx.objectStore("catalog");
  await catStore.clear();
  for (const item of catalog) {
    await catStore.put(item);
  }
  await tx.done;
  return nextMeta;
}

export async function nextOfflineReceiptNumber(): Promise<{ deviceCode: string; receiptNumber: string }> {
  const db = await getPosDb();
  const meta = await db.get("meta", "bootstrap");
  const seq = (meta?.local_receipt_seq ?? 0) + 1;
  const deviceCode = meta?.device_code || "POS01";
  if (meta) {
    await db.put("meta", { ...meta, local_receipt_seq: seq });
  }
  return { deviceCode, receiptNumber: formatOfflineReceiptNumber(deviceCode, seq) };
}

/** Stock left on the shelf: the last server count minus sales still waiting to sync. */
export function stockLeft(item: PosCatalogItem, sales: PosPendingSale[]): number | null {
  if (item.available_qty === undefined || !Number.isFinite(item.available_qty)) return null;
  const waiting = sales
    .filter((sale) => !sale.synced)
    .flatMap((sale) => sale.items)
    .filter((line) => line.variant_id === item.id)
    .reduce((sum, line) => sum + line.qty, 0);
  return item.available_qty - waiting;
}

export async function queuePosSale(sale: PosPendingSale): Promise<void> {
  const db = await getPosDb();
  await db.put("pending_sales", sale);
}

export async function listPendingSales(): Promise<PosPendingSale[]> {
  const db = await getPosDb();
  const all = await db.getAll("pending_sales");
  return all.sort((a, b) => b.offline_occurred_at.localeCompare(a.offline_occurred_at));
}

export async function markSaleSynced(
  clientUuid: string,
  orderNumber: string,
  conflictCount: number,
): Promise<void> {
  const db = await getPosDb();
  const existing = await db.get("pending_sales", clientUuid);
  if (existing) {
    await db.put("pending_sales", {
      ...existing,
      order_number: orderNumber,
      synced: true,
      conflict_count: conflictCount,
    });
  }
}

export async function incrementLocalPrintCount(clientUuid: string): Promise<number> {
  const db = await getPosDb();
  const existing = await db.get("pending_sales", clientUuid);
  if (!existing) return 1;
  const nextCount = existing.print_count + 1;
  await db.put("pending_sales", { ...existing, print_count: nextCount });
  return nextCount;
}
