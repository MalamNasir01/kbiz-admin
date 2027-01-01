import { formatNairaFromKobo } from "./money";

export const THING_WORDS: Record<string, string> = {
  Product: "Product",
  ProductVariant: "Size and price",
  StockMovement: "Stock",
  Sale: "Order",
  Payment: "Payment",
  Refund: "Refund",
  User: "Staff",
  SystemSetting: "Shop details",
  BusinessUnit: "Business",
  PosShift: "Shift",
  Expense: "Expense",
  OfflineStockConflict: "Sold more than you had",
};

/** "sku: RED-4L, retail price: ₦8,000.00". Ids, links and nested records are left out. */
export function describeChange(data: unknown): string {
  if (!data || typeof data !== "object") return "—";
  const parts = Object.entries(data)
    .filter(
      ([key, value]) =>
        value !== null &&
        value !== "" &&
        typeof value !== "object" &&
        !/(^|_)(id|url|uuid)$/.test(key),
    )
    .map(([key, value]) => {
      const label = key.replace(/_kobo$/, "").replaceAll("_", " ");
      if (key.endsWith("_kobo")) return `${label}: ${formatNairaFromKobo(Number(value))}`;
      if (typeof value === "boolean") return `${label}: ${value ? "yes" : "no"}`;
      return `${label}: ${String(value).replaceAll("_", " ")}`;
    });
  return parts.join(", ") || "—";
}
