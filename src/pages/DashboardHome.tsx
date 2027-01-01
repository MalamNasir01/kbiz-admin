import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { formatNairaFromKobo } from "../lib/money";
import { qty } from "../lib/shop";
import tbl from "./AdminTables.module.css";
import styles from "./DashboardHome.module.css";

type Data = components["schemas"]["DashboardResponse"];

const PERIODS: [string, string, string][] = [
  ["today", "Today", "yesterday"],
  ["week", "This week", "the week before"],
  ["month", "This month", "the month before"],
  ["year", "This year", "the year before"],
];

export function DashboardHome() {
  const { user, unit, selectedUnitId } = useAuth();
  const canManage = user?.role === "owner" || user?.role === "manager";
  const [range, setRange] = useState("today");
  const [data, setData] = useState<Data | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => {
    if (!canManage) return;
    let current = true;
    void apiClient
      .GET("/api/v1/dashboard/", { params: { query: { range, business_unit: selectedUnitId } } })
      .then((res) => current && setData(res.data ?? null))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [canManage, range, selectedUnitId]);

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
  const compared = PERIODS.find(([key]) => key === range)?.[2];
  const firstName = user?.full_name?.split(" ")[0];

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>{firstName ? `Welcome, ${firstName}` : (unit?.name ?? "Welcome")}</h1>
        {canManage && (
          <div className={tbl.field}>
            <select aria-label="Dashboard period" value={range} onChange={(e) => setRange(e.target.value)}>
              {PERIODS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className={styles.jobs}>
        <Link to="/pos" className={styles.sell}>
          <strong>Sell at the counter</strong>
          <span>Open the POS</span>
        </Link>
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

          {now.best_sellers.length > 0 && (
            <section className={tbl.panel} style={{ marginTop: "1.5rem" }}>
              <h2>What sells most</h2>
              <div className={tbl.tableWrap}>
                <table className={tbl.table}>
                  <tbody>
                    {now.best_sellers.map((b) => (
                      <tr key={b.sku}>
                        <td>
                          <strong>{b.product_name}</strong>
                        </td>
                        <td className={tbl.num}>{qty(b.qty_sold)} sold</td>
                        <td className={tbl.num}>{formatNairaFromKobo(b.revenue_kobo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
