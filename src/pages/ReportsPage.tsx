import { useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { PrintSheet } from "../components/PrintSheet";
import { formatNairaFromKobo } from "../lib/money";
import { profitSteps, readableTable } from "../lib/reportWords";
import { errorText, qty } from "../lib/shop";
import tbl from "./AdminTables.module.css";
import styles from "./OrdersPage.module.css";

type Report = components["schemas"]["ReportJsonResponse"];

const PERIODS: [string, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["year", "This year"],
];

const PAY_WORDS: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  card_terminal: "Card",
};

function ReportBody({ report }: { report: Report }) {
  if (report.report_type === "sales") {
    const m = report.summary;
    return (
      <>
        <table className={tbl.table}>
          <tbody>
            {profitSteps(m).map(([label, kobo]) => (
              <tr key={label}>
                <td>{label === "Profit" ? <strong>{label}</strong> : label}</td>
                <td className={`${tbl.num} num`}>
                  {label === "Profit" ? (
                    <strong>{formatNairaFromKobo(kobo)}</strong>
                  ) : (
                    formatNairaFromKobo(kobo)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>How customers paid</h3>
        <table className={tbl.table}>
          <tbody>
            {Object.entries(m.payment_methods).map(([method, kobo]) => (
              <tr key={method}>
                <td>{PAY_WORDS[method] ?? method.replaceAll("_", " ")}</td>
                <td className={`${tbl.num} num`}>{formatNairaFromKobo(kobo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {m.best_sellers.length > 0 && (
          <>
            <h3>What sold most</h3>
            <table className={tbl.table}>
              <tbody>
                {m.best_sellers.map((b) => (
                  <tr key={b.sku}>
                    <td>{b.product_name}</td>
                    <td className={`${tbl.num} num`}>{qty(b.qty_sold)} sold</td>
                    <td className={`${tbl.num} num`}>{formatNairaFromKobo(b.revenue_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </>
    );
  }
  const { headings, rows } = readableTable(report.headers, report.rows);
  if (rows.length === 0) return <p>Nothing was recorded in this time.</p>;
  return (
    <table className={tbl.table}>
      <thead>
        <tr>
          {headings.map((h) => (
            <th key={h.label} className={h.number ? `${tbl.num} num` : undefined}>
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j} className={headings[j].number ? `${tbl.num} num` : undefined}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ReportsPage() {
  const { unit, selectedUnitId } = useAuth();
  const [type, setType] = useState("sales");
  const [range, setRange] = useState("month");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);

  const types: [string, string][] = [
    ["sales", "Sales and profit"],
    ["expenses", "Expenses"],
    ["stock", "Stock"],
    ["movements", "Stock in and out"],
  ];
  if (unit?.enable_poultry) types.push(["poultry", "Flocks"]);
  if (unit?.enable_crops) types.push(["crops", "Crops"]);

  useEffect(() => {
    let current = true;
    setReport(null);
    setError("");
    apiClient
      .GET("/api/v1/reports/{report_type}/", {
        params: { path: { report_type: type }, query: { range, business_unit: selectedUnitId } },
      })
      .then(({ data, error: bad }) => {
        if (!current) return;
        if (data) setReport(data as Report);
        else setError(errorText(bad, "The report could not be made. Try again."));
      })
      .catch(() => current && setError("No connection. Try again in a moment."));
    return () => {
      current = false; // A slower, older answer must not replace a newer one
    };
  }, [type, range, selectedUnitId]);

  const title = types.find(([key]) => key === type)?.[1] ?? "";
  const period = type === "stock" ? "Now" : PERIODS.find(([key]) => key === range)?.[1];
  const csv = `/api/v1/reports/${type}/?${new URLSearchParams({ range, export: "csv", business_unit: selectedUnitId })}`;

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Reports</h1>
        {type !== "stock" && (
          <div className={tbl.field}>
            <select aria-label="Report period" value={range} onChange={(e) => setRange(e.target.value)}>
              {PERIODS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className={styles.tabs}>
        {types.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={styles.tab}
            aria-pressed={type === key}
            onClick={() => setType(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <section className={tbl.panel}>
        <div className={tbl.headerRow}>
          <h2>
            {title}: {period}
          </h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <a className={tbl.secondaryBtn} href={csv} download>
              Download for Excel
            </a>
            <button
              type="button"
              className={tbl.primaryBtn}
              disabled={!report}
              onClick={() => setPrinting(true)}
            >
              Print or save as PDF
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
        {!report && !error && <p className={tbl.muted}>Loading...</p>}
        {report && (
          <div className={tbl.tableWrap}>
            <ReportBody report={report} />
          </div>
        )}
      </section>

      {printing && report && (
        <PrintSheet onDone={() => setPrinting(false)}>
          <h1>{title}</h1>
          <p>
            {unit?.name}, {String(period).toLowerCase()}. Printed{" "}
            {new Date().toLocaleString("en-NG", { dateStyle: "long", timeStyle: "short" })}.
          </p>
          <ReportBody report={report} />
        </PrintSheet>
      )}
    </div>
  );
}
