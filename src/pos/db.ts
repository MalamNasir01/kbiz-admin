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
  category_name?: string;
  colour?: string;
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
  /** This till's own receipt code, made on the device and never shared with another till. */
  device_code: string;
  /** The signed-in cashier's open shift in each business unit: unit id to shift id. */
  open_shifts?: Record<string, string>;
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
  /** What the customer handed over, for the change on the receipt. Kept on this device only. */
  cash_received_kobo?: number;
  /** Why the server would not accept this sale. It stays on the device and is sent again. */
  sync_error?: string;
}

export interface PosHeldLocalSale {
  id: string;
  label: string;
  /** Sales put aside before this was added do not have it. */
  business_unit?: string;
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

// Leaves out 0/O, 1/I/L so a code read from paper cannot be mistaken
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newTillCode(): string {
  const picks = crypto.getRandomValues(new Uint32Array(5));
  return `T${Array.from(picks, (n) => CODE_CHARS[n % CODE_CHARS.length]).join("")}`;
}

/** Tills used to share one code (such as POS01); those get their own code next time they connect. */
export function isOwnTillCode(code: string | undefined): code is string {
  return /^T[A-HJKMNP-Z2-9]{5}$/.test(code ?? "");
}

/** Change saved settings in one step, so two updates at once cannot undo each other. */
export async function updateMeta(
  change: (meta: PosBootstrapMeta) => Partial<PosBootstrapMeta>,
): Promise<void> {
  const db = await getPosDb();
  const tx = db.transaction("meta", "readwrite");
  const meta = await tx.store.get("bootstrap");
  if (meta) await tx.store.put({ ...meta, ...change(meta) });
  await tx.done;
}

export async function rememberShift(unitId: string, shiftId: string | null): Promise<void> {
  await updateMeta((meta) => {
    const open = { ...meta.open_shifts };
    if (shiftId) open[unitId] = shiftId;
    else delete open[unitId];
    return { open_shifts: open };
  });
}

export async function saveBootstrapToIdb(
  meta: Omit<PosBootstrapMeta, "key" | "device_code" | "local_receipt_seq" | "last_sync_at">,
  catalog: PosCatalogItem[],
): Promise<PosBootstrapMeta> {
  const db = await getPosDb();
  const tx = db.transaction(["meta", "catalog"], "readwrite");
  const existing = await tx.objectStore("meta").get("bootstrap");
  const nextMeta: PosBootstrapMeta = {
    key: "bootstrap",
    ...meta,
    open_shifts: meta.open_shifts ?? existing?.open_shifts,
    device_code: isOwnTillCode(existing?.device_code) ? existing.device_code : newTillCode(),
    local_receipt_seq: existing?.local_receipt_seq ?? 0,
    last_sync_at: new Date().toISOString(),
  };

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
  const tx = db.transaction("meta", "readwrite");
  const meta = await tx.store.get("bootstrap");
  const seq = (meta?.local_receipt_seq ?? 0) + 1;
  const deviceCode = meta?.device_code || newTillCode();
  if (meta) {
    await tx.store.put({ ...meta, local_receipt_seq: seq });
  }
  await tx.done;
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
      sync_error: undefined,
    });
  }
}

export async function markSaleRejected(clientUuid: string, reason: string): Promise<void> {
  const db = await getPosDb();
  const existing = await db.get("pending_sales", clientUuid);
  if (existing && !existing.synced) {
    await db.put("pending_sales", { ...existing, sync_error: reason });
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
