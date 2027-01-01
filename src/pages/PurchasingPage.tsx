import { useCallback, useEffect, useState } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { formatNairaFromKobo } from "../lib/money";
import styles from "./AdminTables.module.css";

type PurchaseRow = components["schemas"]["Purchase"];

export function PurchasingPage() {
  const { selectedUnitId } = useAuth();
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  const loadPurchases = useCallback(async () => {
    const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
    const { data } = await apiClient.GET("/api/v1/purchases/", { params: { query } });
    setPurchases(data?.results ?? []);
  }, [selectedUnitId]);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  async function handleReceive(id: string) {
    setStatusMsg("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/purchases/{id}/receive/", {
      params: { path: { id } },
    });
    if (error) {
      setStatusMsg("Could not receive purchase.");
      return;
    }
    setStatusMsg("Purchase received and stock/WAC updated.");
    await loadPurchases();
  }

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Supplier Purchases</h1>
      </div>

      {statusMsg && <p className={styles.muted}>{statusMsg}</p>}

      <section className={styles.panel}>
        <h2>Purchase Orders</h2>
        {purchases.length === 0 ? (
          <EmptyState picture="/images/admin/empty-purchases.svg">No purchases recorded for this selection yet.</EmptyState>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Supplier</th>
                  <th>Status</th>
                  <th>Total Cost</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td>{p.reference_number}</td>
                    <td>{p.supplier_name}</td>
                    <td>
                      <span className={p.status === "received" ? styles.badgeOk : styles.badgeWarn}>
                        {p.status}
                      </span>
                    </td>
                    <td>{formatNairaFromKobo(p.total_cost_kobo)}</td>
                    <td>
                      {p.status === "draft" ? (
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => void handleReceive(p.id)}
                        >
                          Receive Stock
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
