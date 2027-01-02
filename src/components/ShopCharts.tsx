import { useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { busyHours, shortNaira } from "../lib/chart";
import { formatNairaFromKobo } from "../lib/money";
import { periodQuery, type Period } from "../lib/period";
import { PAY_WORDS } from "../lib/reportWords";
import { errorText, qty } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { BarList, ColumnChart, PieChart } from "./Charts";
import styles from "./ShopCharts.module.css";

export type Analysis = components["schemas"]["AnalysisResponse"];

/** The newest figures for these dates. Kept in step with the period and business on screen. */
export function useAnalysis(period: Period, unitId: string, wanted = true) {
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const { range, from, to } = periodQuery(period);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    setError("");
    apiClient
      .GET("/api/v1/analysis/", { params: { query: { range, from, to, business_unit: unitId } } })
      .then(({ data: found, error: bad }) => {
        if (!current) return;
        setData(found ?? null);
        if (!found) setError(errorText(bad, "The charts could not be loaded. Try again."));
      })
      .catch(() => current && setError("No connection. Try again in a moment."));
    return () => {
      current = false; // A slower, older answer must not replace a newer one
    };
  }, [range, from, to, unitId, wanted]);

  return { data, error };
}

// Checked for colour-blind readers. Each way of paying keeps its colour, whatever else is shown.
const PAY_COLOURS: Record<string, string> = {
  cash: "#b44c27",
  bank_transfer: "#0b7fab",
  card_terminal: "#c7831d",
};

const MEASURES = [
  ["sales_kobo", "Sales"],
  ["profit_kobo", "Profit"],
  ["expenses_kobo", "Expenses"],
  ["orders_count", "Orders"],
] as const;
type Measure = (typeof MEASURES)[number][0];

function pointWords(start: string, step: Analysis["step"]): { label: string; name: string } {
  const at = new Date(start);
  const words = (options: Intl.DateTimeFormatOptions) =>
    at.toLocaleString("en-NG", { timeZone: "Africa/Lagos", ...options });
  if (step === "hour") {
    const hour = words({ hour: "numeric", hour12: true });
    return { label: hour.replace(/\s/g, ""), name: `The hour from ${hour}` };
  }
  if (step === "month") {
    return { label: words({ month: "short" }), name: words({ month: "long", year: "numeric" }) };
  }
  return {
    label: words({ day: "numeric", month: "short" }),
    name: words({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  };
}

const STEP_WORDS = { hour: "by the hour", day: "day by day", month: "month by month" };

export function TrendChart({ data }: { data: Analysis }) {
  const [chosen, setChosen] = useState<Measure>("sales_kobo");
  // Expenses have a date but no time, so one day by the hour has only sales and orders
  const measures = MEASURES.filter(
    ([key]) => data.step !== "hour" || key === "sales_kobo" || key === "orders_count",
  );
  const [measure, word] = measures.find(([key]) => key === chosen) ?? measures[0];
  const points = data.step === "hour" ? busyHours(data.points) : data.points;
  const count = measure === "orders_count";
  const title = `${word} ${STEP_WORDS[data.step]}`;
  return (
    <section className={tbl.panel} aria-label="Over time">
      <div className={tbl.headerRow}>
        <h2>{title}</h2>
        <div className={styles.tabs}>
          {measures.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === measure}
              onClick={() => setChosen(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ColumnChart
        title={title}
        columns={points.map((p) => ({
          key: p.start,
          ...pointWords(p.start, data.step),
          value: p[measure] ?? 0,
        }))}
        format={count ? (v) => `${v} ${v === 1 ? "order" : "orders"}` : formatNairaFromKobo}
        formatAxis={count ? (v) => (Number.isInteger(v) ? String(v) : "") : shortNaira}
      />
    </section>
  );
}

function Nothing({ children }: { children: string }) {
  return <p className={tbl.muted}>{children}</p>;
}

export function PaymentPie({ data }: { data: Analysis }) {
  const paid = Object.entries(data.summary.payment_methods);
  return (
    <section className={tbl.panel} aria-label="How customers paid">
      <h2>How customers paid</h2>
      {paid.length === 0 ? (
        <Nothing>No payments in this time.</Nothing>
      ) : (
        <PieChart
          title="How customers paid"
          format={formatNairaFromKobo}
          parts={Object.keys({ ...PAY_COLOURS, ...data.summary.payment_methods }).map((method) => ({
            name: PAY_WORDS[method] ?? method.replaceAll("_", " "),
            value: data.summary.payment_methods[method] ?? 0,
            colour: PAY_COLOURS[method] ?? "#78716c",
          }))}
        />
      )}
    </section>
  );
}

export function BestSellers({ data }: { data: Analysis }) {
  return (
    <section className={tbl.panel} aria-label="What sells most">
      <h2>What sells most</h2>
      {data.summary.best_sellers.length === 0 ? (
        <Nothing>Nothing sold in this time.</Nothing>
      ) : (
        <BarList
          format={formatNairaFromKobo}
          rows={data.summary.best_sellers.map((b) => ({
            key: b.sku,
            name: b.product_name,
            note: `${qty(b.qty_sold)} sold`,
            value: b.revenue_kobo,
          }))}
        />
      )}
    </section>
  );
}

export function NamedBars({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: components["schemas"]["NamedAmount"][];
}) {
  return (
    <section className={tbl.panel} aria-label={title}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <Nothing>{empty}</Nothing>
      ) : (
        <BarList
          format={formatNairaFromKobo}
          rows={rows.map((r) => ({ key: r.name, name: r.name, value: r.amount_kobo }))}
        />
      )}
    </section>
  );
}
