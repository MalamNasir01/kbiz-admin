import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { formatNairaFromKobo } from "../lib/money";
import styles from "./AdminTables.module.css";

type VariantRow = components["schemas"]["ProductVariantNoCost"] & {
  buying_cost_kobo?: number;
};
type CsvPreview = components["schemas"]["CsvImportPreviewResponse"];

export function CatalogPage() {
  const { user, selectedUnitId } = useAuth();
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [importMessage, setImportMessage] = useState("");

  const canManage = user?.role === "owner" || user?.role === "manager";

  const loadVariants = useCallback(async () => {
    setLoading(true);
    try {
      const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
      const { data } = await apiClient.GET("/api/v1/variants/", { params: { query } });
      setVariants((data?.results ?? []) as VariantRow[]);
    } finally {
      setLoading(false);
    }
  }, [selectedUnitId]);

  useEffect(() => {
    void loadVariants();
  }, [loadVariants]);

  async function handlePreview(e: FormEvent) {
    e.preventDefault();
    setImportMessage("");
    await ensureCsrfCookie();
    const { data, error } = await apiClient.POST("/api/v1/catalog/import/preview/", {
      body: { csv_text: csvText },
    });
    if (error || !data) {
      setImportMessage("Failed to preview CSV.");
      return;
    }
    setPreview(data);
  }

  async function handleCommit() {
    setImportMessage("");
    await ensureCsrfCookie();
    const { data, error } = await apiClient.POST("/api/v1/catalog/import/commit/", {
      body: { csv_text: csvText },
    });
    if (error || !data) {
      setImportMessage("CSV import failed. Fix row errors first.");
      return;
    }
    setImportMessage(
      `Imported ${data.imported_count} variants (${data.created_count} created, ${data.updated_count} updated).`,
    );
    setPreview(null);
    setCsvText("");
    await loadVariants();
  }

  const exportUrl =
    selectedUnitId !== "all"
      ? `/api/v1/catalog/export/?business_unit=${encodeURIComponent(selectedUnitId)}`
      : "/api/v1/catalog/export/";

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Catalog &amp; Pricing</h1>
        {canManage && (
          <a href={exportUrl} className={styles.secondaryBtn} download>
            Export CSV
          </a>
        )}
      </div>

      <section className={styles.panel}>
        <h2>Product Variants</h2>
        {loading ? (
          <p className={styles.muted}>Loading variants...</p>
        ) : variants.length === 0 ? (
          <EmptyState picture="/images/admin/all-stocked.svg">No products yet. Import them from a CSV file below.</EmptyState>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Size / Unit</th>
                  {user?.can_view_costs_and_profit && <th>WAC Cost</th>}
                  <th>Retail</th>
                  <th>Wholesale</th>
                  <th>Min W/S Qty</th>
                  <th>Available</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={v.id}>
                    <td>{v.sku}</td>
                    <td>{v.product_name}</td>
                    <td>
                      {v.size_label} ({v.uom_code})
                    </td>
                    {user?.can_view_costs_and_profit && (
                      <td>
                        {typeof v.buying_cost_kobo === "number"
                          ? formatNairaFromKobo(v.buying_cost_kobo)
                          : "—"}
                      </td>
                    )}
                    <td>{formatNairaFromKobo(v.retail_price_kobo ?? 0)}</td>
                    <td>{formatNairaFromKobo(v.wholesale_price_kobo ?? 0)}</td>
                    <td>{v.min_wholesale_qty}</td>
                    <td>{v.available_qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canManage && (
        <section className={styles.panel}>
          <h2>CSV Import (Preview Before Import)</h2>
          <form onSubmit={handlePreview}>
            <div className={styles.field}>
              <label htmlFor="csv-input">Paste CSV rows</label>
              <textarea
                id="csv-input"
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="business_unit_slug,category_name,brand_name,product_name,colour,sku,barcode,size_label,uom_code,buying_cost_kobo,retail_price_kobo,wholesale_price_kobo,min_wholesale_qty,low_stock_threshold,is_published_online"
                required
              />
            </div>
            <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.75rem" }}>
              <button type="submit" className={styles.secondaryBtn}>
                Preview CSV
              </button>
              {preview && preview.error_count === 0 && (
                <button type="button" className={styles.primaryBtn} onClick={() => void handleCommit()}>
                  Commit Import ({preview.valid_count} rows)
                </button>
              )}
            </div>
          </form>

          {importMessage && <p className={styles.muted}>{importMessage}</p>}

          {preview && (
            <div style={{ marginTop: "1rem" }}>
              <p>
                Valid: <strong>{preview.valid_count}</strong> · Errors:{" "}
                <strong>{preview.error_count}</strong>
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Status</th>
                      <th>Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row_number}>
                        <td>{r.row_number}</td>
                        <td>
                          <span className={r.status === "valid" ? styles.badgeOk : styles.badgeDanger}>
                            {r.status}
                          </span>
                        </td>
                        <td>{r.row_errors.join(" ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
