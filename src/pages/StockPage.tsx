import { useCallback, useEffect, useState } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { CorrectStockModal, RestockModal, type StockItem } from "../components/StockModals";
import { loadEvery, qty, type Product } from "../lib/shop";
import tbl from "./AdminTables.module.css";
import { StockWord } from "./PaintsPage";

type Balance = components["schemas"]["StockBalanceNoCost"];
type Movement = components["schemas"]["StockMovementNoCost"];
type Conflict = components["schemas"]["OfflineStockConflict"];

const MOVEMENT_WORDS: Record<string, string> = {
  purchase: "Came in",
  sale: "Sold",
  return: "Returned",
  adjustment: "Counted again",
  damage: "Damaged or missing",
  internal_use: "Used in the shop",
  production: "Produced",
};

interface Row extends StockItem {
  available: number;
  promised: number;
  low: number;
}

export function StockPage() {
  const { user, selectedUnitId } = useAuth();
  const canManage = user?.role === "owner" || user?.role === "manager";
  const [rows, setRows] = useState<Row[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [movements, setMovements] = useState<Movement[]>([]);
  const [moreMoves, setMoreMoves] = useState(false);
  const [pages, setPages] = useState(1);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [message, setMessage] = useState("");
  const [adding, setAdding] = useState<StockItem | null>(null);
  const [correcting, setCorrecting] = useState<StockItem | null>(null);

  const load = useCallback(async () => {
    try {
      const query = { business_unit: selectedUnitId, page_size: 200 };
      const [balances, products, moves, open] = await Promise.all([
        loadEvery<Balance>((page) =>
          apiClient.GET("/api/v1/inventory/balances/", { params: { query: { ...query, page } } }),
        ),
        loadEvery<Product>((page) =>
          apiClient.GET("/api/v1/products/", { params: { query: { ...query, page } } }),
        ),
        Promise.all(
          Array.from({ length: pages }, (_, i) =>
            apiClient.GET("/api/v1/inventory/movements/", {
              params: { query: { business_unit: selectedUnitId, page_size: 25, page: i + 1 } },
            }),
          ),
        ),
        canManage
          ? apiClient.GET("/api/v1/inventory/offline-conflicts/", {
              params: { query: { business_unit: selectedUnitId, status: "open" } },
            })
          : null,
      ]);
      const sizes = products.flatMap((p) =>
        p.variants.map((v) => ({
          id: v.id,
          name: `${p.name} ${v.size_label ?? ""}`.trim(),
          selling: p.is_active !== false && v.is_active !== false,
        })),
      );
      const selling = new Map(sizes.filter((s) => s.selling).map((s) => [s.id, s.name]));
      setNames(Object.fromEntries(sizes.map((s) => [s.id, s.name])));
      setRows(
        balances
          .filter((b) => selling.has(b.variant))
          .map((b) => ({
            variant: b.variant,
            name: selling.get(b.variant) ?? b.product_name,
            onHand: Number(b.on_hand_qty),
            promised: Number(b.reserved_qty),
            available: Number(b.available_qty),
            low: Number(b.low_stock_threshold),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
      );
      const unique = new Map(moves.flatMap((m) => m.data?.results ?? []).map((m) => [m.id, m]));
      setMovements([...unique.values()]);
      setMoreMoves(Boolean(moves.at(-1)?.data?.next));
      setConflicts(open?.data?.results ?? []);
    } catch {
      setMessage("Stock could not be loaded. Check the connection and refresh the page.");
    }
  }, [selectedUnitId, canManage, pages]);

  useEffect(() => {
    void load();
  }, [load]);

  async function done(text: string) {
    setAdding(null);
    setCorrecting(null);
    setMessage(text);
    await load();
  }

  async function settle(id: string) {
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/inventory/offline-conflicts/{id}/resolve/", {
      params: { path: { id } },
      body: { resolution_note: "Stock checked" },
    });
    await done(error ? "That could not be saved. Try again." : "Marked as checked.");
  }

  const isLow = (r: Row) => r.available <= r.low;
  const lowCount = (rows ?? []).filter(isLow).length;
  const wanted = search.trim().toLowerCase();
  const shown = (rows ?? []).filter(
    (r) => (!lowOnly || isLow(r)) && r.name.toLowerCase().includes(wanted),
  );

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Stock</h1>
      </div>

      {message && (
        <p role="status" className={tbl.notice}>
          {message}
        </p>
      )}

      {conflicts.length > 0 && (
        <section className={tbl.panel}>
          <h2>More sold than you had</h2>
          <p className={tbl.muted}>
            The POS sold these while it was offline. Count them, correct the stock, then mark them
            as checked.
          </p>
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <tbody>
                {conflicts.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{names[c.variant] ?? c.product_name}</strong>
                    </td>
                    <td>
                      Sold {qty(c.sold_qty)}, but only {qty(c.available_at_sync_qty)} were there
                    </td>
                    <td className={tbl.num}>
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        onClick={() => void settle(c.id)}
                      >
                        Checked
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {rows?.length === 0 ? (
        <EmptyState picture="/images/admin/all-stocked.svg">
          Nothing is on sale here yet, so there is no stock to show.
        </EmptyState>
      ) : (
        <section className={tbl.panel}>
          <div className={tbl.formRow} style={{ marginBottom: "1rem" }}>
            <div className={tbl.field}>
              <input
                type="search"
                aria-label="Find in stock"
                placeholder="Find by name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <label className={tbl.check}>
              <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
              Only what is running low ({lowCount})
            </label>
          </div>
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Ready to sell</th>
                  <th>In the shop</th>
                  <th>Set aside for orders</th>
                  {canManage && <th aria-label="Change" />}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.variant}>
                    <td>
                      <strong>{r.name}</strong>
                    </td>
                    <td>
                      <StockWord left={r.available} low={r.low} />
                    </td>
                    <td>{qty(r.onHand)}</td>
                    <td>{r.promised ? qty(r.promised) : "—"}</td>
                    {canManage && (
                      <td className={tbl.num}>
                        <button
                          type="button"
                          className={tbl.primaryBtn}
                          aria-label={`Add stock of ${r.name}`}
                          onClick={() => setAdding(r)}
                        >
                          + Add
                        </button>{" "}
                        <button
                          type="button"
                          className={tbl.secondaryBtn}
                          aria-label={`Correct stock of ${r.name}`}
                          onClick={() => setCorrecting(r)}
                        >
                          Correct
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows && shown.length === 0 && <p className={tbl.muted}>Nothing matches.</p>}
        </section>
      )}

      {movements.length > 0 && (
        <section className={tbl.panel}>
          <h2>What came in and went out</h2>
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Name</th>
                  <th>What happened</th>
                  <th className={tbl.num}>Change</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td>
                      {new Date(m.created_at).toLocaleString("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td>{names[m.variant] ?? m.product_name}</td>
                    <td>
                      {m.reason === "Opening stock"
                        ? "First stock"
                        : (MOVEMENT_WORDS[m.movement_type] ?? m.movement_type)}
                    </td>
                    <td className={tbl.num}>
                      <strong>
                        {Number(m.qty_delta) > 0 ? "+" : ""}
                        {qty(m.qty_delta)}
                      </strong>
                    </td>
                    <td>{m.created_by_name || (m.created_by ? "Staff" : "Website")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {moreMoves && (
            <div className={tbl.footer}>
              <button type="button" className={tbl.secondaryBtn} onClick={() => setPages(pages + 1)}>
                Show more
              </button>
            </div>
          )}
        </section>
      )}

      {adding && <RestockModal item={adding} onClose={() => setAdding(null)} onSaved={done} />}
      {correcting && (
        <CorrectStockModal item={correcting} onClose={() => setCorrecting(null)} onSaved={done} />
      )}
    </div>
  );
}
