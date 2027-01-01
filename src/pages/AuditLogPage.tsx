import { useCallback, useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { describeChange, THING_WORDS } from "../lib/activityWords";
import styles from "./AdminTables.module.css";

type AuditRow = components["schemas"]["AuditLog"];

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [entityFilter, setEntityFilter] = useState("");

  const loadLogs = useCallback(async () => {
    const query = entityFilter ? { entity_type: entityFilter } : {};
    const { data } = await apiClient.GET("/api/v1/audit-logs/", { params: { query } });
    setLogs(data?.results ?? []);
  }, [entityFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Activity</h1>
        <div className={styles.field}>
        <select
          aria-label="Show only"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
        >
          <option value="">Everything</option>
          <option value="ProductVariant">Prices</option>
          <option value="StockMovement">Stock</option>
          <option value="Sale">Sales and orders</option>
          <option value="Refund">Refunds</option>
          <option value="User">Staff</option>
          <option value="SystemSetting">Shop details</option>
          <option value="OfflineStockConflict">Sold more than you had</option>
        </select>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>On</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((row) => (
                <tr key={row.id}>
                  <td>{new Date(row.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td>
                    {row.actor_email || "Automatic"}
                  </td>
                  <td>
                    <strong>{row.action.replaceAll(/[._]/g, " ").replace("variant", "size")}</strong>
                  </td>
                  <td>
                    {THING_WORDS[row.entity_type] ?? row.entity_type}
                  </td>
                  <td>
                    {describeChange(row.after_data)}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className={styles.muted}>
                    Nothing recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
