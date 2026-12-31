import { useCallback, useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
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
        <h1>Immutable Audit Log</h1>
        <select
          aria-label="Filter by entity type"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
        >
          <option value="">All entities</option>
          <option value="ProductVariant">Prices &amp; Variants</option>
          <option value="StockMovement">Stock Movements</option>
          <option value="Sale">Sales &amp; Orders</option>
          <option value="Refund">Refunds</option>
          <option value="User">Staff &amp; Roles</option>
          <option value="SystemSetting">Settings</option>
          <option value="BusinessUnit">Business Units</option>
          <option value="OfflineStockConflict">Offline Conflicts</option>
        </select>
      </div>

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((row) => (
                <tr key={row.id}>
                  <td>{new Date(row.created_at).toLocaleString()}</td>
                  <td>
                    {row.actor_email || "System"} ({row.actor_role || "system"})
                  </td>
                  <td>
                    <strong>{row.action}</strong>
                  </td>
                  <td>
                    {row.entity_type} {row.entity_id ? `#${row.entity_id.slice(0, 8)}` : ""}
                  </td>
                  <td>
                    <code>{JSON.stringify(row.after_data ?? {})}</code>
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className={styles.muted}>
                    No audit records match this filter.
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
