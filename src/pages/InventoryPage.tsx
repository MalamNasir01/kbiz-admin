import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import styles from "./AdminTables.module.css";

type BalanceRow = components["schemas"]["StockBalanceNoCost"];
type MovementRow = components["schemas"]["StockMovementNoCost"];
type AlertRow = components["schemas"]["LowStockAlert"];
type ConflictRow = components["schemas"]["OfflineStockConflict"];
type ManualType = components["schemas"]["ManualMovementTypeEnum"];

export function InventoryPage() {
  const { user, selectedUnitId } = useAuth();
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRow[]>([]);
  const [reconcileMsg, setReconcileMsg] = useState("");

  // Adjustment form state
  const [variantId, setVariantId] = useState("");
  const [movementType, setMovementType] = useState<ManualType>("adjustment");
  const [qtyDelta, setQtyDelta] = useState("");
  const [reason, setReason] = useState("");
  const [adjMsg, setAdjMsg] = useState("");

  const canManage = user?.role === "owner" || user?.role === "manager";

  const loadAll = useCallback(async () => {
    const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
    const [balRes, movRes] = await Promise.all([
      apiClient.GET("/api/v1/inventory/balances/", { params: { query } }),
      apiClient.GET("/api/v1/inventory/movements/", { params: { query } }),
    ]);
    setBalances(balRes.data?.results ?? []);
    setMovements(movRes.data?.results ?? []);

    if (canManage) {
      const [alertRes, conflictRes] = await Promise.all([
        apiClient.GET("/api/v1/inventory/low-stock-alerts/", { params: { query } }),
        apiClient.GET("/api/v1/inventory/offline-conflicts/", { params: { query } }),
      ]);
      setAlerts(alertRes.data?.results ?? []);
      setConflicts(conflictRes.data?.results ?? []);
    }
  }, [selectedUnitId, canManage]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleReconcile() {
    setReconcileMsg("");
    await ensureCsrfCookie();
    const { data } = await apiClient.POST("/api/v1/inventory/reconcile/");
    if (data) {
      setReconcileMsg(
        data.is_reconciled
          ? `Reconciled ${data.checked_count} variants: 0 discrepancies (on_hand == SUM(movements)).`
          : `Found ${data.discrepancy_count} discrepancies out of ${data.checked_count} variants!`,
      );
    }
  }

  async function handleAdjustment(e: FormEvent) {
    e.preventDefault();
    setAdjMsg("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/inventory/adjustments/", {
      body: {
        variant: variantId,
        movement_type: movementType,
        qty_delta: qtyDelta,
        reason,
      },
    });
    if (error) {
      setAdjMsg("Could not record adjustment. Check quantity sign and available stock.");
      return;
    }
    setQtyDelta("");
    setReason("");
    setAdjMsg("Stock movement recorded.");
    await loadAll();
  }

  async function handleAckAlert(id: string) {
    await ensureCsrfCookie();
    await apiClient.POST("/api/v1/inventory/low-stock-alerts/{id}/ack/", {
      params: { path: { id } },
    });
    await loadAll();
  }

  async function handleResolveConflict(id: string) {
    const note = window.prompt("Resolution note (e.g. Stock recounted and adjusted):", "Recounted & reconciled");
    if (!note) return;
    await ensureCsrfCookie();
    await apiClient.POST("/api/v1/inventory/offline-conflicts/{id}/resolve/", {
      params: { path: { id } },
      body: { resolution_note: note },
    });
    await loadAll();
  }

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Inventory &amp; Stock Ledger</h1>
        {canManage && (
          <button type="button" className={styles.secondaryBtn} onClick={() => void handleReconcile()}>
            Run Reconciliation Check
          </button>
        )}
      </div>

      {reconcileMsg && (
        <div className={styles.panel}>
          <strong>{reconcileMsg}</strong>
        </div>
      )}

      <section className={styles.panel}>
        <h2>Current Stock (On Hand / Reserved / Available)</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>On Hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Low-Stock Level</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((b) => (
                <tr key={b.variant}>
                  <td>{b.sku}</td>
                  <td>
                    {b.product_name} {b.size_label}
                  </td>
                  <td>
                    {b.on_hand_qty} {b.uom_code}
                  </td>
                  <td>{b.reserved_qty}</td>
                  <td>
                    <strong>{b.available_qty}</strong>
                  </td>
                  <td>{b.low_stock_threshold}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && (
        <section className={styles.panel}>
          <h2>Record Adjustment / Damage / Internal Use</h2>
          <form className={styles.formRow} onSubmit={handleAdjustment}>
            <div className={styles.field}>
              <label htmlFor="adj-variant">Variant</label>
              <select
                id="adj-variant"
                required
                value={variantId}
                onChange={(e) => setVariantId(e.target.value)}
              >
                <option value="">Select variant...</option>
                {balances.map((b) => (
                  <option key={b.variant} value={b.variant}>
                    {b.sku} — {b.product_name}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="adj-type">Type</label>
              <select
                id="adj-type"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as ManualType)}
              >
                <option value="adjustment">Adjustment</option>
                <option value="damage">Damage (negative)</option>
                <option value="internal_use">Internal Use (negative)</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="adj-qty">Quantity Delta</label>
              <input
                id="adj-qty"
                type="text"
                required
                placeholder="e.g. -2 or 5.5"
                value={qtyDelta}
                onChange={(e) => setQtyDelta(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="adj-reason">Reason</label>
              <input
                id="adj-reason"
                type="text"
                required
                placeholder="Explain change"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <button type="submit" className={styles.primaryBtn}>
              Record Movement
            </button>
          </form>
          {adjMsg && <p className={styles.muted}>{adjMsg}</p>}
        </section>
      )}

      {canManage && alerts.length > 0 && (
        <section className={styles.panel}>
          <h2>Low-Stock Alerts</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Available at Alert</th>
                  <th>Threshold</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td>{a.sku}</td>
                    <td>{a.product_name}</td>
                    <td>{a.available_qty}</td>
                    <td>{a.threshold_qty}</td>
                    <td>
                      {a.acknowledged_at ? (
                        <span className={styles.badgeOk}>Acknowledged</span>
                      ) : (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => void handleAckAlert(a.id)}
                        >
                          Acknowledge
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canManage && conflicts.length > 0 && (
        <section className={styles.panel}>
          <h2>Offline POS Oversell Conflicts</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Requested Qty</th>
                  <th>Available Before</th>
                  <th>Shortfall</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {conflicts.map((c) => (
                  <tr key={c.id}>
                    <td>{c.sku}</td>
                    <td>{c.product_name}</td>
                    <td>{c.sold_qty}</td>
                    <td>{c.available_at_sync_qty}</td>
                    <td>
                      <strong>{c.shortfall_qty}</strong>
                    </td>
                    <td>
                      {c.status === "resolved" ? (
                        <span className={styles.badgeOk}>Resolved ({c.resolution_note})</span>
                      ) : (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => void handleResolveConflict(c.id)}
                        >
                          Resolve Conflict
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={styles.panel}>
        <h2>Recent Immutable Stock Movements</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>SKU</th>
                <th>Type</th>
                <th>Delta</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{new Date(m.created_at).toLocaleString()}</td>
                  <td>{m.sku}</td>
                  <td>{m.movement_type}</td>
                  <td>{m.qty_delta}</td>
                  <td>{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
