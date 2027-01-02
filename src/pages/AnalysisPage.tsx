import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { PeriodPicker } from "../components/PeriodPicker";
import { BestSellers, NamedBars, PaymentPie, TrendChart, useAnalysis } from "../components/ShopCharts";
import charts from "../components/ShopCharts.module.css";
import { formatNairaFromKobo } from "../lib/money";
import { periodWords, startPeriod } from "../lib/period";
import tbl from "./AdminTables.module.css";
import dash from "./DashboardHome.module.css";

export function AnalysisPage() {
  const { selectedUnitId } = useAuth();
  const [period, setPeriod] = useState(() => startPeriod("month"));
  const { data, error } = useAnalysis(period, selectedUnitId);
  const m = data?.summary;

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Analysis</h1>
        <PeriodPicker label="Analysis period" value={period} onChange={setPeriod} />
      </div>
      {error && (
        <p role="alert" className={tbl.error}>
          {error}
        </p>
      )}
      {!data && !error && <p className={tbl.muted}>Loading...</p>}
      {data && m && (
        <>
          <div className={dash.grid} role="group" aria-label={`Totals: ${periodWords(period)}`}>
            {(
              [
                ["Sales", formatNairaFromKobo(m.revenue_kobo)],
                ["Profit", formatNairaFromKobo(m.net_profit_kobo)],
                ["Expenses", formatNairaFromKobo(m.expenses_kobo)],
                ["Average order", formatNairaFromKobo(m.average_sale_kobo)],
              ] as const
            ).map(([label, value]) => (
              <article key={label} className={dash.card}>
                <div className={dash.muted}>{label}</div>
                <h2>{value}</h2>
              </article>
            ))}
          </div>
          <TrendChart data={data} />
          <div className={charts.pair}>
            <PaymentPie data={data} />
            <NamedBars
              title="Sales by category"
              empty="Nothing sold in this time."
              rows={data.sales_by_category}
            />
            <BestSellers data={data} />
            <NamedBars
              title="Expenses by type"
              empty="No expenses in this time."
              rows={data.expenses_by_category}
            />
          </div>
        </>
      )}
    </div>
  );
}
