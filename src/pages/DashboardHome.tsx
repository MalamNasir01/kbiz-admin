import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { PeriodPicker } from "../components/PeriodPicker";
import { BestSellers, PaymentPie, TrendChart, useAnalysis } from "../components/ShopCharts";
import charts from "../components/ShopCharts.module.css";
import { formatNairaFromKobo } from "../lib/money";
import { beforeWords, periodQuery, startPeriod } from "../lib/period";
import tbl from "./AdminTables.module.css";
import styles from "./DashboardHome.module.css";

type Data = components["schemas"]["DashboardResponse"];

export function DashboardHome() {
  const { user, unit, selectedUnitId } = useAuth();
  const canManage = user?.role === "owner" || user?.role === "manager";
  const [period, setPeriod] = useState(() => startPeriod("today"));
  const { range, from, to } = periodQuery(period);
  const analysis = useAnalysis(period, selectedUnitId, canManage);
  const [data, setData] = useState<Data | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => {
    if (!canManage) return;
    let current = true;
    void apiClient
      .GET("/api/v1/dashboard/", { params: { query: { range, from, to, business_unit: selectedUnitId } } })
      .then((res) => current && setData(res.data ?? null))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [canManage, range, from, to, selectedUnitId]);

  useEffect(() => {
    if (!canManage) return;
    void apiClient
      .GET("/api/v1/orders/", {
        params: { query: { business_unit: selectedUnitId, status: "new", page_size: 1 } },
      })
      .then((res) => setWaiting(res.data?.count ?? null))
      .catch(() => {});
  }, [canManage, selectedUnitId]);

  const now = data?.current;
  const before = data?.previous;
  const compared = beforeWords(period);
  const firstName = user?.full_name?.split(" ")[0];

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>{firstName ? `Welcome, ${firstName}` : (unit?.name ?? "Welcome")}</h1>
        {canManage && (
          <PeriodPicker label="Dashboard period" value={period} onChange={setPeriod} />
        )}
      </div>

      <div className={styles.jobs}>
        {canManage && (
          <Link to="/orders" className={styles.job}>
            <strong>
              {waiting ? `${waiting} new ${waiting === 1 ? "order" : "orders"}` : "No new orders"}
            </strong>
            <span>See orders</span>
          </Link>
        )}
        {now && (
          <Link to="/stock" className={styles.job}>
            <strong>
              {now.low_stock_count ? `${now.low_stock_count} running low` : "Stock is fine"}
            </strong>
            <span>See stock</span>
          </Link>
        )}
      </div>

      {now && before && (
        <>
          <div className={styles.grid}>
            {(
              [
                ["Sales", now.revenue_kobo, before.revenue_kobo],
                ["Expenses", now.expenses_kobo, before.expenses_kobo],
                ["Profit", now.net_profit_kobo, before.net_profit_kobo],
              ] as const
            ).map(([label, value, old]) => (
              <article key={label} className={styles.card}>
                <div className={styles.muted}>{label}</div>
                <h2>{formatNairaFromKobo(value)}</h2>
                <div className={styles.muted}>
                  {formatNairaFromKobo(old)} {compared}
                </div>
              </article>
            ))}
            <article className={styles.card}>
              <div className={styles.muted}>Paid orders</div>
              <h2>{now.orders_count}</h2>
              <div className={styles.muted}>
                {before.orders_count} {compared}
              </div>
            </article>
          </div>

        </>
      )}

      {analysis.error && (
        <p role="alert" className={tbl.error}>
          {analysis.error}
        </p>
      )}
      {analysis.data && (
        <>
          <TrendChart data={analysis.data} />
          <div className={charts.pair}>
            <PaymentPie data={analysis.data} />
            <BestSellers data={analysis.data} />
          </div>
          <Link to="/analysis" className={tbl.secondaryBtn}>See the full analysis</Link>
        </>
      )}
    </div>
  );
}
