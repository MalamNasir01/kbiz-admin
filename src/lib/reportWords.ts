import type { components } from "../api/schema";
import { formatNairaFromKobo } from "./money";
import { dayWords } from "./period";
import { qty } from "./shop";

type Metrics = components["schemas"]["PeriodMetrics"];

export const PAY_WORDS: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  card_terminal: "Card",
};

/** Plain headings for the columns the server sends. A column not listed here is left out. */
const COLUMNS: Record<string, string> = {
  date: "Date",
  orders_count: "Orders",
  sales_kobo: "Sales",
  expenses_kobo: "Expenses",
  created_at: "When",
  category: "For",
  product: "Name",
  sku: "Item",
  note: "Note",
  reason: "Note",
  movement_type: "What happened",
  qty_delta: "Change",
  on_hand: "In the shop",
  reserved: "Set aside for orders",
  available: "Ready to sell",
  amount_kobo: "Amount",
  wac_kobo: "Cost each",
  batch_code: "Flock",
  starting_count: "Started with",
  live_bird_count: "Alive",
  mortality_rate_pct: "Lost (%)",
  feed_used: "Feed used",
  good_eggs: "Good eggs",
  cycle_code: "Planting",
  crop_name: "Crop",
  area_planted: "Area",
  harvested_qty: "Harvested",
  loss_qty: "Lost",
  yield_per_area: "Yield per area",
  total_cost_kobo: "Cost",
  profit_kobo: "Profit",
};
const NUMBERS = /^(orders_count|on_hand|reserved|available|qty_delta|feed_used|harvested_qty|loss_qty|area_planted)$/;

export interface ReportTable {
  headings: { label: string; number: boolean }[];
  rows: string[][];
}

export function readableTable(headers: string[], rows: unknown[][]): ReportTable {
  const kept = headers.map((name, index) => ({ name, index })).filter(({ name }) => COLUMNS[name]);
  const isNumber = (name: string) => name.endsWith("_kobo") || NUMBERS.test(name);
  return {
    headings: kept.map(({ name }) => ({ label: COLUMNS[name], number: isNumber(name) })),
    rows: rows.map((row) =>
      kept.map(({ name, index }) => {
        const value = row[index];
        if (value === null || value === undefined || value === "") return "—";
        if (name.endsWith("_kobo")) return formatNairaFromKobo(Number(value));
        if (NUMBERS.test(name)) return qty(Number(value));
        if (name === "date") return dayWords(String(value));
        if (name === "created_at")
          return new Date(String(value)).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
        if (name === "movement_type") return String(value).replaceAll("_", " ");
        return String(value);
      }),
    ),
  };
}

/** Money in, step by step down to what is left. */
export function profitSteps(m: Metrics): [string, number][] {
  return [
    ["Sales", m.revenue_kobo + m.refunds_kobo],
    ["Money given back", -m.refunds_kobo],
    ["What the goods cost you", -m.cogs_kobo],
    ["Expenses", -m.expenses_kobo],
    ["Damaged or missing stock", -m.inventory_losses_kobo],
    ["Profit", m.net_profit_kobo],
  ];
}
