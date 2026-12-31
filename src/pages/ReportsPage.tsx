import { useCallback, useEffect, useState } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import tbl from "./AdminTables.module.css";

type DailyReportRow = components["schemas"]["DailyReport"];

const REPORT_TYPES = [
  { key: "sales", label: "Sales" },
  { key: "profit", label: "Profit & Loss" },
  { key: "expenses", label: "Expenses" },
  { key: "stock", label: "Stock Balances" },
  { key: "movements", label: "Stock Movements" },
  { key: "poultry", label: "Poultry Flocks" },
  { key: "crops", label: "Crop Cycles" },
];

export function ReportsPage() {
  const { user, selectedUnitId } = useAuth();
  const [range, setRange] = useState("month");
  const [dailyReports, setDailyReports] = useState<DailyReportRow[]>([]);
  const [msg, setMsg] = useState("");

  const loadDaily = useCallback(async () => {
    if (user?.role !== "owner") return;
    const { data } = await apiClient.GET("/api/v1/reports/daily/");
    setDailyReports(data?.results ?? []);
  }, [user?.role]);

  useEffect(() => {
    void loadDaily();
  }, [loadDaily]);

  async function handleResend(id: string) {
    setMsg("");
    await ensureCsrfCookie();
    await apiClient.POST("/api/v1/reports/daily/{id}/resend/", { params: { path: { id } } });
    setMsg("Daily report resent.");
    await loadDaily();
  }

  async function handleRegenerate(id: string) {
    setMsg("");
    await ensureCsrfCookie();
    await apiClient.POST("/api/v1/reports/daily/{id}/regenerate/", { params: { path: { id } } });
    setMsg("Daily report regenerated with latest synced POS sales.");
    await loadDaily();
  }

  function buildUrl(type: string, fmt: "csv" | "pdf") {
    const qs = new URLSearchParams({ range, export: fmt });
    if (selectedUnitId !== "all") qs.set("business_unit", selectedUnitId);
    return `/api/v1/reports/${type}/?${qs.toString()}`;
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Reports &amp; Daily PDFs</h1>
        <select
          aria-label="Report period"
          value={range}
          onChange={(e) => setRange(e.target.value)}
          style={{ minHeight: "40px", padding: "0 0.5rem" }}
        >
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
          <option value="year">This Year</option>
        </select>
      </div>

      <section className={tbl.panel}>
        <h2>Export Business Reports (CSV &amp; PDF)</h2>
        <div className={tbl.tableWrap}>
          <table className={tbl.table}>
            <thead>
              <tr>
                <th>Report</th>
                <th>Exports</th>
              </tr>
            </thead>
            <tbody>
              {REPORT_TYPES.map((r) => (
                <tr key={r.key}>
                  <td>
                    <strong>{r.label}</strong>
                  </td>
                  <td style={{ display: "flex", gap: "0.5rem" }}>
                    <a href={buildUrl(r.key, "csv")} className={tbl.secondaryBtn} download>
                      Download CSV
                    </a>
                    <a
                      href={buildUrl(r.key, "pdf")}
                      className={tbl.secondaryBtn}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Download PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {user?.role === "owner" && (
        <section className={tbl.panel}>
          <h2>Daily 21:00 WAT PDF Report Archive</h2>
          {msg && <p className={tbl.muted}>{msg}</p>}
          {dailyReports.length === 0 ? (
            <p className={tbl.muted}>No daily reports generated yet.</p>
          ) : (
            <div className={tbl.tableWrap}>
              <table className={tbl.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Version</th>
                    <th>Status</th>
                    <th>Error</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyReports.map((d) => (
                    <tr key={d.id}>
                      <td>{d.report_date}</td>
                      <td>v{d.version}</td>
                      <td>
                        <span
                          className={
                            d.status === "sent"
                              ? tbl.badgeOk
                              : d.status === "failed"
                                ? tbl.badgeDanger
                                : tbl.badgeWarn
                          }
                        >
                          {d.status.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>{d.last_error || "—"}</td>
                      <td style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                        <a
                          href={`/api/v1/reports/daily/${d.id}/pdf/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={tbl.secondaryBtn}
                        >
                          PDF
                        </a>
                        <button
                          type="button"
                          className={tbl.secondaryBtn}
                          onClick={() => void handleResend(d.id)}
                        >
                          Resend
                        </button>
                        {d.status === "updated_needs_regen" && (
                          <button
                            type="button"
                            className={tbl.primaryBtn}
                            onClick={() => void handleRegenerate(d.id)}
                          >
                            Regenerate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
