import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { formatNairaFromKobo } from "../lib/money";
import tbl from "./AdminTables.module.css";
import styles from "./DashboardHome.module.css";

type BusinessUnit = components["schemas"]["BusinessUnit"];
type DashboardData = components["schemas"]["DashboardResponse"];

export function DashboardHome() {
  const { user, selectedUnitId } = useAuth();
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [range, setRange] = useState("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [sellsOnline, setSellsOnline] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");

  const canViewDashboard = user?.role === "owner" || user?.role === "manager";

  const loadUnits = useCallback(async () => {
    const { data } = await apiClient.GET("/api/v1/business-units/");
    setUnits(data?.results ?? []);
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!canViewDashboard) return;
    const { data } = await apiClient.GET("/api/v1/dashboard/", {
      params: {
        query: {
          range,
          business_unit: selectedUnitId !== "all" ? selectedUnitId : undefined,
          from: range === "custom" && customFrom ? customFrom : undefined,
          to: range === "custom" && customTo ? customTo : undefined,
        },
      },
    });
    setDashboard(data ?? null);
  }, [canViewDashboard, range, selectedUnitId, customFrom, customTo]);

  useEffect(() => {
    void loadUnits();
  }, [loadUnits]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleAddUnit(e: FormEvent) {
    e.preventDefault();
    setStatusMsg("");
    await ensureCsrfCookie();
    const res = await apiClient.POST("/api/v1/business-units/", {
      body: { name, receipt_prefix: prefix.toUpperCase(), sells_online: sellsOnline },
    });
    if (!res.error) {
      setName("");
      setPrefix("");
      setStatusMsg("Business unit added.");
      await loadUnits();
    } else {
      setStatusMsg("Could not add business unit. Check name and prefix.");
    }
  }

  const visibleUnits =
    selectedUnitId === "all" ? units : units.filter((u) => u.id === selectedUnitId);

  const cur = dashboard?.current;
  const prev = dashboard?.previous;

  return (
    <div>
      {canViewDashboard && (
        <section className={tbl.panel}>
          <div className={tbl.headerRow}>
            <h1>Business Dashboard</h1>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
              <select
                aria-label="Dashboard period"
                value={range}
                onChange={(e) => setRange(e.target.value)}
                style={{ minHeight: "40px", padding: "0 0.5rem" }}
              >
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
                <option value="custom">Custom Range</option>
              </select>
              {range === "custom" && (
                <>
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                </>
              )}
            </div>
          </div>

          {cur && prev && (
            <>
              <div className={styles.grid}>
                <article className={styles.card}>
                  <div className={styles.muted}>Revenue</div>
                  <h2>{formatNairaFromKobo(cur.revenue_kobo)}</h2>
                  <div className={styles.muted}>Prev: {formatNairaFromKobo(prev.revenue_kobo)}</div>
                </article>
                <article className={styles.card}>
                  <div className={styles.muted}>Gross Profit</div>
                  <h2>{formatNairaFromKobo(cur.gross_profit_kobo)}</h2>
                  <div className={styles.muted}>Prev: {formatNairaFromKobo(prev.gross_profit_kobo)}</div>
                </article>
                <article className={styles.card}>
                  <div className={styles.muted}>Operating Expenses</div>
                  <h2>{formatNairaFromKobo(cur.expenses_kobo)}</h2>
                  <div className={styles.muted}>Prev: {formatNairaFromKobo(prev.expenses_kobo)}</div>
                </article>
                <article className={styles.card}>
                  <div className={styles.muted}>Net Profit</div>
                  <h2>{formatNairaFromKobo(cur.net_profit_kobo)}</h2>
                  <div className={styles.muted}>Prev: {formatNairaFromKobo(prev.net_profit_kobo)}</div>
                </article>
                <article className={styles.card}>
                  <div className={styles.muted}>Paid Orders / Avg Sale</div>
                  <h2>
                    {cur.orders_count} · {formatNairaFromKobo(cur.average_sale_kobo)}
                  </h2>
                  <div className={styles.muted}>Prev orders: {prev.orders_count}</div>
                </article>
                <article className={styles.card}>
                  <div className={styles.muted}>Stock Value / Low Stock</div>
                  <h2>{formatNairaFromKobo(cur.stock_value_kobo)}</h2>
                  <div className={styles.muted}>Low stock items: {cur.low_stock_count}</div>
                </article>
              </div>

              {cur.best_sellers.length > 0 && (
                <div style={{ marginTop: "1.25rem" }}>
                  <h3>Best Sellers</h3>
                  <ul>
                    {cur.best_sellers.map((bs) => (
                      <li key={bs.sku}>
                        {bs.product_name} ({bs.sku}): {bs.qty_sold} sold —{" "}
                        {formatNairaFromKobo(bs.revenue_kobo)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className={tbl.panel}>
        <h2>Business Units</h2>
        <div className={styles.grid}>
          {visibleUnits.map((unit) => (
            <article key={unit.id} className={styles.card}>
              <h2>{unit.name}</h2>
              <p className={styles.muted}>Receipt prefix: {unit.receipt_prefix}</p>
              <p className={styles.muted}>
                Storefront: {unit.sells_online ? "Online" : "Counter only"}
              </p>
            </article>
          ))}
        </div>

        {user?.role === "owner" && (
          <div style={{ marginTop: "1.5rem" }}>
            <h3>Add Business Unit</h3>
            <form onSubmit={handleAddUnit} className={styles.inlineForm}>
              <input
                aria-label="Unit name"
                placeholder="e.g. Fishery"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                aria-label="Receipt prefix"
                placeholder="Prefix (e.g. FSH)"
                required
                maxLength={6}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={sellsOnline}
                  onChange={(e) => setSellsOnline(e.target.checked)}
                />
                Sells online
              </label>
              <button type="submit" className={styles.primaryBtn}>
                Create Unit
              </button>
            </form>
            {statusMsg && <p className={styles.muted}>{statusMsg}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
