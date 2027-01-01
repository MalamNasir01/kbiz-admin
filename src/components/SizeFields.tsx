import { nairaToKobo } from "../lib/money";
import tbl from "../pages/AdminTables.module.css";

/** What the person typed for one size. Kept as text until it is saved. */
export interface SizeDraft {
  size: string;
  quantity: string;
  price: string;
  cost: string;
  low: string;
  wholesale: string;
  wholesaleFrom: string;
}

export const EMPTY_SIZE: SizeDraft = {
  size: "",
  quantity: "",
  price: "",
  cost: "",
  low: "",
  wholesale: "",
  wholesaleFrom: "",
};

export function sizeProblem(d: SizeDraft): string {
  const name = d.size.trim() || "this size";
  if (nairaToKobo(d.price) <= 0) return `Enter the selling price for ${name}.`;
  if (d.cost.trim() && nairaToKobo(d.cost) <= 0) return `Check what ${name} costs you.`;
  if (d.wholesale.trim() && nairaToKobo(d.wholesale) <= 0) return `Check the bulk price for ${name}.`;
  if (d.wholesale.trim() && !(Number(d.wholesaleFrom) >= 2))
    return `Say how many of ${name} a customer must buy to get the bulk price (2 or more).`;
  return "";
}

/** Money and limits for one size, in the shape the server wants. */
export function sizePrices(d: SizeDraft) {
  const retail = nairaToKobo(d.price);
  const bulk = d.wholesale.trim() ? nairaToKobo(d.wholesale) : null;
  return {
    retail_price_kobo: retail,
    wholesale_price_kobo: bulk ?? retail,
    min_wholesale_qty: bulk === null ? "1" : d.wholesaleFrom,
    buying_cost_kobo: nairaToKobo(d.cost),
    low_stock_threshold: d.low.trim() || "0",
  };
}

export function newSizeBody(d: SizeDraft) {
  return { size_label: d.size.trim(), quantity: d.quantity.trim() || "0", ...sizePrices(d) };
}

interface Props {
  id: string;
  value: SizeDraft;
  onChange: (next: SizeDraft) => void;
  /** An existing size keeps its name, and its quantity changes through Stock. */
  existing?: boolean;
}

export function SizeFields({ id, value, onChange, existing }: Props) {
  const field = (key: keyof SizeDraft, label: string, extra: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className={tbl.field}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        {...extra}
      />
    </div>
  );
  const money = { inputMode: "decimal" as const, placeholder: "0" };
  const count = { type: "number", min: 0, step: "any", placeholder: "0" };

  return (
    <div className={tbl.stack}>
      <div className={tbl.two}>
        {!existing && field("size", "Size", { list: "paint-sizes", placeholder: "Such as 4L", maxLength: 64 })}
        {!existing && field("quantity", "How many you have", count)}
        {field("price", "Selling price (₦)", { ...money, required: true })}
      </div>
      <details>
        <summary>Cost, bulk price and low-stock warning (optional)</summary>
        <div className={tbl.two} style={{ marginTop: "0.75rem" }}>
          {field("cost", "What it costs you (₦)", money)}
          {field("low", "Warn me when this many are left", count)}
          {field("wholesale", "Bulk price each (₦)", money)}
          {field("wholesaleFrom", "Bulk price starts from", { ...count, placeholder: "Such as 5" })}
        </div>
      </details>
      <datalist id="paint-sizes">
        <option value="1L" />
        <option value="4L" />
        <option value="20L" />
      </datalist>
    </div>
  );
}
