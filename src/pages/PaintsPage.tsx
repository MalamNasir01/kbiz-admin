import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { CategoriesModal } from "../components/CategoriesModal";
import { CsvTools } from "../components/CsvTools";
import { EmptyState } from "../components/EmptyState";
import { ProductPicture } from "../components/ProductPicture";
import { formatNairaFromKobo } from "../lib/money";
import {
  categoryPath,
  categoryTree,
  isPaintShop,
  loadEvery,
  qty,
  type Category,
  type Product,
} from "../lib/shop";
import { AddPaint } from "../components/AddPaint";
import { EditPaint } from "../components/EditPaint";
import { RestockModal, type StockItem } from "../components/StockModals";
import tbl from "./AdminTables.module.css";
import styles from "./PaintsPage.module.css";

export function PaintsPage() {
  const { user, unit, selectedUnitId } = useAuth();
  const canManage = user?.role === "owner" || user?.role === "manager";
  const word = isPaintShop(unit) ? "paint" : "product";

  const [products, setProducts] = useState<Product[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [mainId, setMainId] = useState("");
  const [subId, setSubId] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState<"" | "add" | "categories">("");
  const [editingId, setEditingId] = useState("");
  const [restocking, setRestocking] = useState<StockItem | null>(null);

  const load = useCallback(async () => {
    try {
      const query = { business_unit: selectedUnitId, page_size: 200 };
      const [items, cats] = await Promise.all([
        loadEvery<Product>((page) =>
          apiClient.GET("/api/v1/products/", { params: { query: { ...query, page } } }),
        ),
        loadEvery<Category>((page) =>
          apiClient.GET("/api/v1/categories/", { params: { query: { ...query, page } } }),
        ),
      ]);
      setProducts(items);
      setCategories(cats);
    } catch {
      setMessage(`The ${word}s could not be loaded. Check the connection and refresh the page.`);
    }
  }, [selectedUnitId, word]);

  useEffect(() => {
    void load();
  }, [load]);

  const tree = useMemo(() => categoryTree(categories), [categories]);
  const subs = tree.find((t) => t.main.id === mainId)?.subs ?? [];
  const wanted = search.trim().toLowerCase();
  const shown = (products ?? []).filter((p) => {
    if ((p.is_active === false) !== showRemoved) return false;
    if (subId ? p.category !== subId : mainId && p.category !== mainId && !subs.some((s) => s.id === p.category))
      return false;
    return !wanted || `${p.name} ${p.colour} ${p.category_name}`.toLowerCase().includes(wanted);
  });
  const editing = products?.find((p) => p.id === editingId);
  const anyRemoved = products?.some((p) => p.is_active === false);

  async function done(text: string) {
    setMessage(text);
    await load();
  }

  const chip = (id: string, label: string, current: string, choose: (id: string) => void) => (
    <button
      key={id || "all"}
      type="button"
      className={styles.chip}
      aria-pressed={current === id}
      onClick={() => choose(id)}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>{word === "paint" ? "Paints" : "Products"}</h1>
        {canManage && (
          <div className={styles.buttons}>
            <button type="button" className={tbl.secondaryBtn} onClick={() => setOpen("categories")}>
              Categories
            </button>
            <button type="button" className={tbl.primaryBtn} onClick={() => setOpen("add")}>
              + Add {word}
            </button>
          </div>
        )}
      </div>

      {message && (
        <p role="status" className={tbl.notice}>
          {message}
        </p>
      )}

      {products && products.length > 0 && (
        <div className={styles.find}>
          <input
            type="search"
            aria-label={`Find a ${word}`}
            placeholder={`Find a ${word}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {anyRemoved && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={showRemoved}
                onChange={(e) => setShowRemoved(e.target.checked)}
              />
              Show the ones no longer sold
            </label>
          )}
          {tree.length > 1 && (
            <div className={styles.chips}>
              {[
                chip("", "All", mainId, () => {
                  setMainId("");
                  setSubId("");
                }),
                ...tree.map(({ main }) =>
                  chip(main.id, main.name, mainId, (id) => {
                    setMainId(id);
                    setSubId("");
                  }),
                ),
              ]}
            </div>
          )}
          {subs.length > 0 && (
            <div className={`${styles.chips} ${styles.subs}`}>
              {[
                chip("", "Everything here", subId, setSubId),
                ...subs.map((s) => chip(s.id, s.name, subId, setSubId)),
              ]}
            </div>
          )}
        </div>
      )}

      {products === null && !message && <p className={tbl.muted}>Loading...</p>}
      {products?.length === 0 && (
        <EmptyState picture="/images/pos/empty-sale.svg">
          Nothing here yet. {canManage && `Press “Add ${word}” to put in your first one.`}
        </EmptyState>
      )}
      {products && products.length > 0 && shown.length === 0 && (
        <p className={tbl.muted}>Nothing matches. Try another word or category.</p>
      )}

      <ul className={styles.grid}>
        {shown.map((p) => (
          <li key={p.id} className={styles.card}>
            <ProductPicture
              className={styles.picture}
              product={{
                name: p.name,
                category: p.category_name,
                unit: p.business_unit_name,
                colour: p.colour,
                imageUrl: p.image_url,
              }}
            />
            <div className={styles.body}>
              <h2>{p.name}</h2>
              <p className={tbl.muted}>
                {[categoryPath(p.category, categories), p.colour].filter(Boolean).join(" · ")}
              </p>
              {!p.is_published_online && <span className={tbl.badgeWarn}>Not on the website</span>}
              <ul className={styles.sizes}>
                {p.variants
                  .filter((v) => v.is_active !== false)
                  .map((v) => (
                    <li key={v.id}>
                      <span>
                        <strong>{v.size_label || v.uom_code}</strong>{" "}
                        {formatNairaFromKobo(v.retail_price_kobo ?? 0)}
                      </span>
                      <StockWord left={Number(v.available_qty)} low={Number(v.low_stock_threshold)} />
                      {canManage && (
                        <button
                          type="button"
                          className={styles.link}
                          aria-label={`Add stock of ${p.name} ${v.size_label}`}
                          onClick={() =>
                            setRestocking({
                              variant: v.id,
                              name: `${p.name} ${v.size_label ?? ""}`.trim(),
                              onHand: Number(v.available_qty),
                            })
                          }
                        >
                          + Stock
                        </button>
                      )}
                    </li>
                  ))}
              </ul>
              {canManage && (
                <button
                  type="button"
                  className={tbl.secondaryBtn}
                  aria-label={`Edit ${p.name}`}
                  onClick={() => setEditingId(p.id)}
                >
                  Edit
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {canManage && <CsvTools unitId={selectedUnitId} onImported={done} />}

      {open === "add" && (
        <AddPaint
          word={word}
          unitId={selectedUnitId}
          categories={categories}
          onClose={() => setOpen("")}
          onSaved={async (text) => {
            setOpen("");
            await done(text);
          }}
        />
      )}
      {open === "categories" && (
        <CategoriesModal
          unitId={selectedUnitId}
          categories={categories}
          products={products ?? []}
          onClose={() => setOpen("")}
          onChanged={load}
        />
      )}
      {editing && (
        <EditPaint
          key={editing.id}
          product={editing}
          categories={categories}
          onClose={() => setEditingId("")}
          onChanged={load}
          onSaved={async (text) => {
            setEditingId("");
            await done(text);
          }}
        />
      )}
      {restocking && (
        <RestockModal
          item={restocking}
          onClose={() => setRestocking(null)}
          onSaved={async (text) => {
            setRestocking(null);
            await done(text);
          }}
        />
      )}
    </div>
  );
}

export function StockWord({ left, low }: { left: number; low: number }) {
  const style = left <= 0 ? tbl.badgeDanger : left <= low ? tbl.badgeWarn : tbl.badgeOk;
  return <span className={style}>{left <= 0 ? "None left" : `${qty(left)} left`}</span>;
}
