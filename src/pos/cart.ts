import type { PosCatalogItem, PosPendingSaleLine, PosUnitMeta } from "./db";

/** Tins and pieces are sold whole; only loose goods can be sold in parts. */
const LOOSE = new Set(["L", "kg", "bag"]);

export function roundQty(item: PosCatalogItem, qty: number): number {
  if (!Number.isFinite(qty)) return 0;
  return LOOSE.has(item.uom_code) ? Math.round(qty * 1000) / 1000 : Math.floor(qty);
}

function priced(item: PosCatalogItem, qty: number, forceWholesale: boolean): PosPendingSaleLine {
  const bulk = forceWholesale || qty >= item.min_wholesale_qty;
  const price = bulk ? item.wholesale_price_kobo : item.retail_price_kobo;
  return {
    variant_id: item.id,
    sku: item.sku,
    product_name: item.product_name,
    size_label: item.size_label,
    qty,
    unit_price_kobo: price,
    force_wholesale: forceWholesale,
    line_total_kobo: Math.round(price * qty),
  };
}

/** Set how many of an item are in the sale. None, or less, takes it out. */
export function setQty(
  cart: PosPendingSaleLine[],
  item: PosCatalogItem,
  wanted: number,
): PosPendingSaleLine[] {
  const qty = roundQty(item, wanted);
  const old = cart.find((l) => l.variant_id === item.id);
  if (qty <= 0) return cart.filter((l) => l.variant_id !== item.id);
  const line = priced(item, qty, old?.force_wholesale ?? false);
  return old ? cart.map((l) => (l === old ? line : l)) : [...cart, line];
}

export function addOne(cart: PosPendingSaleLine[], item: PosCatalogItem): PosPendingSaleLine[] {
  const old = cart.find((l) => l.variant_id === item.id);
  return setQty(cart, item, (old?.qty ?? 0) + 1);
}

/** Notes a customer is likely to hand over for this amount: exact first, then rounded up. */
export function likelyCash(totalKobo: number): number[] {
  const ups = [1000, 5000, 10000, 20000, 50000]
    .map((naira) => Math.ceil(totalKobo / (naira * 100)) * naira * 100)
    .filter((kobo) => kobo > totalKobo);
  return [totalKobo, ...new Set(ups)].slice(0, 4);
}

/** Paint first, unless this cashier is in the middle of a shift somewhere else. */
export function firstUnit(
  units: PosUnitMeta[],
  openShifts: Record<string, string> | undefined,
): string {
  const unit =
    units.find((u) => openShifts?.[u.id]) ?? units.find((u) => /paint/i.test(u.name)) ?? units[0];
  return unit?.id ?? "";
}
