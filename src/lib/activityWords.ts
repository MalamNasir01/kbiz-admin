import { formatNairaFromKobo } from "./money";

export const THING_WORDS: Record<string, string> = {
  Product: "Products",
  ProductVariant: "Sizes and prices",
  StockMovement: "Stock",
  Sale: "Orders",
  Payment: "Payments",
  Refund: "Refunds",
  Expense: "Expenses",
  PosShift: "Shifts",
  User: "Staff",
  CustomerProfile: "Customers",
  SystemSetting: "Shop details",
  BusinessUnit: "Businesses",
  OfflineStockConflict: "Sold more than you had",
};

export function actionWords(action: string): string {
  const words = action
    .replace(/^variant\./, "size ")
    .replace(/^pos\./, "")
    .replaceAll(/[._]/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}

function valueWords(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "nothing";
  if (key.endsWith("_kobo")) return formatNairaFromKobo(Number(value));
  if (key.endsWith("_bps")) return `${Number(value) / 100}%`;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (/^-?\d+\.\d+$/.test(String(value))) return String(Number(value));
  return String(value).replaceAll("_", " ");
}

const isRecord = (data: unknown): data is Record<string, unknown> =>
  typeof data === "object" && data !== null && !Array.isArray(data);

/**
 * What changed, one line each: "Retail price: ₦8,000.00 → ₦9,000.00". Where nothing was there
 * before, just the new value. Long ids, links and nested records are left out.
 */
export function describeChange(before: unknown, after: unknown): string[] {
  const old = isRecord(before) ? before : {};
  const now = isRecord(after) ? after : {};
  return [...new Set([...Object.keys(old), ...Object.keys(now)])]
    .filter(
      (key) =>
        !/(^|_)(id|ids|url|uuid)$/.test(key) &&
        typeof (now[key] ?? "") !== "object" &&
        typeof (old[key] ?? "") !== "object",
    )
    .flatMap((key) => {
      const words = key.replace(/_(kobo|bps)$/, "").replaceAll("_", " ");
      const label = words[0].toUpperCase() + words.slice(1);
      const next = valueWords(key, now[key]);
      if (!(key in old)) return next === "nothing" ? [] : [`${label}: ${next}`];
      if (!(key in now)) return [];
      const last = valueWords(key, old[key]);
      return last === next ? [] : [`${label}: ${last} → ${next}`];
    });
}
