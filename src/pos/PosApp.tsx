import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { ProductPicture } from "../components/ProductPicture";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import {
  getPosDb,
  rememberShift,
  incrementLocalPrintCount,
  listPendingSales,
  nextOfflineReceiptNumber,
  queuePosSale,
  stockLeft,
  type PosBootstrapMeta,
  type PosCatalogItem,
  type PosHeldLocalSale,
  type PosPendingSale,
  type PosPendingSaleLine,
} from "./db";
import { bootstrapPosOnline, syncPendingPosSales } from "./sync";
import styles from "./PosApp.module.css";

type PayMethod = "cash" | "bank_transfer" | "card_terminal";

function StockLeft({ left }: { left: number | null }) {
  if (left === null) return null;
  return (
    <span className={left > 0 ? styles.tileMeta : styles.tileNone}>
      {left > 0 ? `${left.toLocaleString("en-NG")} left` : "None left"}
    </span>
  );
}

export default function PosApp() {
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [meta, setMeta] = useState<PosBootstrapMeta | null>(null);
  const [catalog, setCatalog] = useState<PosCatalogItem[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<PosPendingSaleLine[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [payMethod, setPayMethod] = useState<PayMethod>("cash");
  const [heldSales, setHeldSales] = useState<PosHeldLocalSale[]>([]);
  const [pendingSales, setPendingSales] = useState<PosPendingSale[]>([]);
  const [openingCashInput, setOpeningCashInput] = useState("0");
  const [countedCashInput, setCountedCashInput] = useState("");
  const [receiptSale, setReceiptSale] = useState<PosPendingSale | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<"58" | "80">("80");
  const [statusMsg, setStatusMsg] = useState("");

  const loadFromIdb = useCallback(async () => {
    const db = await getPosDb();
    const cachedMeta = await db.get("meta", "bootstrap");
    const cachedCatalog = await db.getAll("catalog");
    const cachedHeld = await db.getAll("held_sales");
    const cachedSales = await listPendingSales();

    if (cachedMeta) {
      setMeta(cachedMeta);
      setSelectedUnitId((prev) => {
        if (prev) return prev;
        const withShift = cachedMeta.units.find((u) => cachedMeta.open_shifts?.[u.id]);
        return (withShift ?? cachedMeta.units[0])?.id ?? "";
      });
    }
    setCatalog(cachedCatalog);
    setHeldSales(cachedHeld);
    setPendingSales(cachedSales);
  }, []);

  const triggerSync = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const res = await syncPendingPosSales();
    if (res.syncedCount > 0) {
      // The server has now taken these sales off stock, so refresh the counts on the tiles
      await bootstrapPosOnline();
      setStatusMsg(
        `Synced ${res.syncedCount} sale(s)` +
          (res.conflictCount > 0
            ? ` (${res.conflictCount} stock conflict(s) flagged for manager review).`
            : "."),
      );
    } else if (res.rejectedCount > 0) {
      setStatusMsg("Saved on this device only.");
    } else if (res.failed) {
      setStatusMsg(
        "Sales could not be sent. They are safe on this device and will be sent again. If this keeps happening, sign in again.",
      );
    }
    await loadFromIdb();
  }, [loadFromIdb]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    void (async () => {
      await loadFromIdb();
      if (navigator.onLine) {
        await bootstrapPosOnline();
        await triggerSync();
        await loadFromIdb();
      }
    })();

    const onOnline = () => {
      setOnline(true);
      void triggerSync();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadFromIdb, triggerSync]);

  const currentUnit = meta?.units.find((u) => u.id === selectedUnitId) ?? meta?.units[0];
  // Kept on the device and refreshed from the server, so reloading the page does not lose it
  const activeShiftId = meta?.open_shifts?.[selectedUnitId] ?? null;
  const filteredCatalog = catalog.filter((item) => {
    if (selectedUnitId && item.business_unit !== selectedUnitId) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.product_name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      (item.barcode ?? "").toLowerCase().includes(q)
    );
  });

  function addVariantToCart(item: PosCatalogItem) {
    setCart((prev) => {
      const existing = prev.find((l) => l.variant_id === item.id);
      const nextQty = existing ? existing.qty + 1 : 1;
      const isWs = existing?.force_wholesale || nextQty >= item.min_wholesale_qty;
      const unitPrice = isWs ? item.wholesale_price_kobo : item.retail_price_kobo;
      const updatedLine: PosPendingSaleLine = {
        variant_id: item.id,
        sku: item.sku,
        product_name: item.product_name,
        size_label: item.size_label,
        qty: nextQty,
        unit_price_kobo: unitPrice,
        force_wholesale: existing?.force_wholesale ?? false,
        line_total_kobo: unitPrice * nextQty,
      };
      if (existing) {
        return prev.map((l) => (l.variant_id === item.id ? updatedLine : l));
      }
      return [...prev, updatedLine];
    });
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && search.trim()) {
      const q = search.trim().toLowerCase();
      const exact = catalog.find(
        (i) => (i.barcode && i.barcode.toLowerCase() === q) || i.sku.toLowerCase() === q,
      );
      if (exact) {
        e.preventDefault();
        addVariantToCart(exact);
        setSearch("");
      }
    }
  }

  function adjustLineQty(variantId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.variant_id !== variantId) return line;
          const nextQty = line.qty + delta;
          if (nextQty <= 0) return null;
          const item = catalog.find((c) => c.id === variantId);
          const isWs =
            line.force_wholesale || (item ? nextQty >= item.min_wholesale_qty : false);
          const unitPrice = item
            ? isWs
              ? item.wholesale_price_kobo
              : item.retail_price_kobo
            : line.unit_price_kobo;
          return {
            ...line,
            qty: nextQty,
            unit_price_kobo: unitPrice,
            line_total_kobo: unitPrice * nextQty,
          };
        })
        .filter((x): x is PosPendingSaleLine => x !== null),
    );
  }

  const subtotalKobo = cart.reduce((sum, l) => sum + l.line_total_kobo, 0);
  const rawDiscountKobo = nairaToKobo(discountInput);
  const maxDiscountKobo = currentUnit
    ? Math.round((subtotalKobo * currentUnit.max_discount_bps) / 10000)
    : 0;
  const discountExceedsLimit = rawDiscountKobo > maxDiscountKobo;
  const taxableKobo = Math.max(0, subtotalKobo - rawDiscountKobo);
  const taxKobo =
    meta?.tax_enabled && meta.tax_rate_bps > 0
      ? Math.round((taxableKobo * meta.tax_rate_bps) / 10000)
      : 0;
  const totalKobo = taxableKobo + taxKobo;

  async function handleHoldSale() {
    if (cart.length === 0) return;
    const db = await getPosDb();
    const held: PosHeldLocalSale = {
      id: crypto.randomUUID(),
      label: `Held (${cart.length} items)`,
      created_at: new Date().toISOString(),
      items: cart,
    };
    await db.put("held_sales", held);
    setCart([]);
    await loadFromIdb();
  }

  async function handleRecallHeld(held: PosHeldLocalSale) {
    setCart(held.items);
    const db = await getPosDb();
    await db.delete("held_sales", held.id);
    await loadFromIdb();
  }

  async function handleCompleteSale(e: FormEvent) {
    e.preventDefault();
    if (cart.length === 0 || !selectedUnitId || discountExceedsLimit) return;
    const { deviceCode, receiptNumber } = await nextOfflineReceiptNumber();
    const sale: PosPendingSale = {
      client_uuid: crypto.randomUUID(),
      business_unit: selectedUnitId,
      order_number: receiptNumber,
      device_code: deviceCode,
      shift_id: activeShiftId,
      payment_method: payMethod,
      discount_kobo: rawDiscountKobo,
      subtotal_kobo: subtotalKobo,
      tax_kobo: taxKobo,
      total_kobo: totalKobo,
      customer_name: "Walk-in Customer",
      items: cart,
      offline_occurred_at: new Date().toISOString(),
      synced: false,
      conflict_count: 0,
      print_count: 0,
    };
    await queuePosSale(sale);
    setCart([]);
    setDiscountInput("");
    setReceiptSale(sale);
    setStatusMsg(online ? `Sale ${receiptNumber} completed — syncing...` : `Saved offline as ${receiptNumber}.`);
    await loadFromIdb();
    if (online) {
      await triggerSync();
    }
  }

  async function handleOpenShift() {
    if (!online || !selectedUnitId) return;
    await ensureCsrfCookie();
    const { data, response } = await apiClient.POST("/api/v1/pos/shifts/", {
      body: {
        business_unit: selectedUnitId,
        opening_cash_kobo: nairaToKobo(openingCashInput),
      },
    });
    if (data) {
      await rememberShift(selectedUnitId, data.id);
      setStatusMsg("Shift opened.");
    } else if (response.status === 400 && (await bootstrapPosOnline())) {
      setStatusMsg("You already had a shift open here, so it has been brought back.");
    } else {
      setStatusMsg("The shift could not be opened. Please try again.");
    }
    await loadFromIdb();
  }

  async function handleCloseShift() {
    if (!online || !activeShiftId) return;
    // The server counts the cash, so it needs every sale from this shift first
    await triggerSync();
    const unsent = (await listPendingSales()).filter(
      (s) => !s.synced && s.shift_id === activeShiftId,
    );
    if (unsent.some((s) => !s.sync_error)) {
      setStatusMsg("Some sales from this shift have not been sent yet. Try again in a moment.");
      return;
    }
    await ensureCsrfCookie();
    const { data } = await apiClient.POST("/api/v1/pos/shifts/{id}/close/", {
      params: { path: { id: activeShiftId } },
      body: {
        counted_cash_kobo: nairaToKobo(countedCashInput),
        closing_note: "Closed from POS terminal",
      },
    });
    if (data) {
      await rememberShift(selectedUnitId, null);
      await loadFromIdb();
      setCountedCashInput("");
      setStatusMsg(
        `Shift closed. Expected: ${formatNairaFromKobo(data.expected_cash_kobo)}, Difference: ${formatNairaFromKobo(data.difference_kobo ?? 0)}.` +
          (unsent.length > 0 ? ` ${unsent.length} sale(s) not accepted are not in this count.` : ""),
      );
    } else {
      setStatusMsg("The shift could not be closed. Please try again.");
    }
  }

  async function handlePrintReceipt(sale: PosPendingSale) {
    const nextPrintCount = await incrementLocalPrintCount(sale.client_uuid);
    setReceiptSale({ ...sale, print_count: nextPrintCount });
    setTimeout(() => window.print(), 50);
  }

  const waitingCount = pendingSales.filter((s) => !s.synced).length;
  const rejectedSales = pendingSales.filter((s) => !s.synced && s.sync_error);

  return (
    <div className={styles.posLayout}>
      <header className={`${styles.posBar} ${styles.noPrint}`}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <strong>{meta?.business_name ?? "Kwargana POS"}</strong>
          <span className={online ? styles.statusOnline : styles.statusOffline}>
            {online ? "Online" : "Offline Mode"}
          </span>
          <span>Pending sync: {waitingCount}</span>
          <span>
            Last sync: {meta?.last_sync_at ? new Date(meta.last_sync_at).toLocaleTimeString() : "Never"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          {meta && meta.units.length > 1 && (
            <select
              aria-label="POS Business Unit"
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
            >
              {meta.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={!online}
            onClick={() => void triggerSync()}
          >
            Sync Now
          </button>
          <Link to="/" style={{ color: "#fff" }}>
            Admin
          </Link>
        </div>
      </header>

      {statusMsg && (
        <div role="status" className={styles.noPrint} style={{ padding: "0.5rem 1rem", background: "var(--color-secondary-soft)" }}>
          {statusMsg}
        </div>
      )}

      {rejectedSales.length > 0 && (
        <div role="alert" className={`${styles.noPrint} ${styles.rejected}`}>
          <strong>
            {rejectedSales.length === 1
              ? "1 sale was not accepted."
              : `${rejectedSales.length} sales were not accepted.`}{" "}
            Please show a manager.
          </strong>
          <ul>
            {rejectedSales.map((s) => (
              <li key={s.client_uuid}>
                {s.order_number} · {formatNairaFromKobo(s.total_kobo)} · {s.sync_error}
              </li>
            ))}
          </ul>
          Nothing is lost. Once the problem is fixed, press Sync Now.
        </div>
      )}

      {/* Shift quick bar */}
      <section className={styles.noPrint} style={{ padding: "0.5rem 1rem", display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", background: "var(--color-surface)", borderBottom: "1px solid var(--color-border)" }}>
        {!activeShiftId ? (
          <>
            <label htmlFor="pos-open-cash">Opening Cash (₦):</label>
            <input
              id="pos-open-cash"
              style={{ width: "110px", minHeight: "36px" }}
              value={openingCashInput}
              onChange={(e) => setOpeningCashInput(e.target.value)}
            />
            <button type="button" className={styles.secondaryBtn} disabled={!online} onClick={() => void handleOpenShift()}>
              Open Shift
            </button>
          </>
        ) : (
          <>
            <span>Shift Open</span>
            <label htmlFor="pos-close-cash">Counted Cash (₦):</label>
            <input
              id="pos-close-cash"
              style={{ width: "110px", minHeight: "36px" }}
              value={countedCashInput}
              onChange={(e) => setCountedCashInput(e.target.value)}
            />
            <button type="button" className={styles.secondaryBtn} disabled={!online} onClick={() => void handleCloseShift()}>
              Close Shift
            </button>
          </>
        )}
      </section>

      <div className={`${styles.posGrid} ${styles.noPrint}`}>
        <section className={styles.catalogPane}>
          <input
            aria-label="Search product or scan barcode"
            className={styles.searchInput}
            placeholder="Search by name, SKU, or scan barcode + Enter..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          <div className={styles.tileGrid}>
            {filteredCatalog.map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.productTile}
                onClick={() => addVariantToCart(item)}
              >
                <ProductPicture
                  className={styles.tilePicture}
                  product={{
                    name: item.product_name,
                    unit: meta?.units.find((u) => u.id === item.business_unit)?.name,
                    imageUrl: item.image_url,
                  }}
                />
                <span className={styles.tileBody}>
                  <strong>{item.product_name}</strong>
                  <span className={styles.tileMeta}>{item.size_label || item.sku}</span>
                  <strong className={styles.tilePrice}>
                    {formatNairaFromKobo(item.retail_price_kobo)}
                  </strong>
                  <StockLeft left={stockLeft(item, pendingSales)} />
                </span>
              </button>
            ))}
          </div>
          {filteredCatalog.length === 0 && (
            <p className={styles.noProducts}>
              {search.trim() ? `Nothing matches “${search.trim()}”.` : "This shop has no products yet."}
            </p>
          )}

          {heldSales.length > 0 && (
            <div>
              <h3>Held Sales</h3>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                {heldSales.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => void handleRecallHeld(h)}
                  >
                    Recall {h.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <form className={styles.cartPane} onSubmit={handleCompleteSale}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>Current Sale</h2>
            <button type="button" className={styles.secondaryBtn} onClick={() => void handleHoldSale()}>
              Hold Sale
            </button>
          </div>

          {cart.length === 0 ? (
            <div className={styles.emptySale}>
              <img src="/images/pos/empty-sale.svg" alt="" width={600} height={440} />
              <p>Tap a product or scan a barcode to begin.</p>
            </div>
          ) : (
            cart.map((line) => (
              <div key={line.variant_id} className={styles.cartLine}>
                <div>
                  <strong>{line.product_name}</strong> ({line.size_label || line.sku})
                  <div style={{ fontSize: "0.85rem", color: "var(--color-ink-muted)" }}>
                    {formatNairaFromKobo(line.unit_price_kobo)} × {line.qty}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    onClick={() => adjustLineQty(line.variant_id, -1)}
                  >
                    −
                  </button>
                  <span>{line.qty}</span>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    onClick={() => adjustLineQty(line.variant_id, 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))
          )}

          <div style={{ display: "grid", gap: "0.6rem", marginTop: "auto" }}>
            <label>
              Discount (₦) — max {formatNairaFromKobo(maxDiscountKobo)}:
              <input
                style={{ width: "100%", minHeight: "40px", marginTop: "4px" }}
                placeholder="0"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
              />
            </label>
            {discountExceedsLimit && (
              <div role="alert" style={{ color: "var(--color-danger)", fontSize: "0.88rem" }}>
                Discount exceeds cashier limit ({formatNairaFromKobo(maxDiscountKobo)}).
              </div>
            )}

            <label>
              Payment method:
              <select
                style={{ width: "100%", minHeight: "44px", marginTop: "4px" }}
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PayMethod)}
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="card_terminal">Card terminal</option>
              </select>
            </label>

            <div style={{ fontSize: "1.15rem", fontWeight: 700, display: "flex", justifyContent: "space-between" }}>
              <span>Total</span>
              <span>{formatNairaFromKobo(totalKobo)}</span>
            </div>

            <button
              type="submit"
              className={styles.payBtn}
              disabled={cart.length === 0 || discountExceedsLimit}
            >
              Complete Sale ({formatNairaFromKobo(totalKobo)})
            </button>
          </div>
        </form>
      </div>

      {/* Thermal receipt preview & print (58mm / 80mm) */}
      {receiptSale && (
        <section style={{ padding: "1rem" }}>
          <div className={styles.noPrint} style={{ display: "flex", gap: "0.5rem", justifyContent: "center", marginBottom: "0.75rem" }}>
            <button type="button" className={styles.secondaryBtn} onClick={() => setReceiptWidth("58")}>
              58mm
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => setReceiptWidth("80")}>
              80mm
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => void handlePrintReceipt(receiptSale)}>
              Print Receipt {receiptSale.print_count > 0 ? "(Copy)" : ""}
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => setReceiptSale(null)}>
              Close
            </button>
          </div>

          <div className={`${styles.receiptBox} ${receiptWidth === "58" ? styles.receipt58 : styles.receipt80}`}>
            <div style={{ textAlign: "center" }}>
              <strong>{meta?.business_name ?? "Kwargana Biz Enterprise"}</strong>
              <div>{meta?.physical_address}</div>
              <div>{meta?.contact_phone}</div>
            </div>
            {receiptSale.print_count > 1 && <div className={styles.copyStamp}>*** COPY ***</div>}
            <hr />
            <div>Receipt: {receiptSale.order_number}</div>
            <div>Date: {new Date(receiptSale.offline_occurred_at).toLocaleString()}</div>
            <div>Payment: {receiptSale.payment_method.replace("_", " ").toUpperCase()}</div>
            <hr />
            {receiptSale.items.map((l) => (
              <div key={l.variant_id} style={{ display: "flex", justifyContent: "space-between" }}>
                <span>
                  {l.qty}x {l.product_name}
                </span>
                <span>{formatNairaFromKobo(l.line_total_kobo)}</span>
              </div>
            ))}
            <hr />
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
              <span>TOTAL</span>
              <span>{formatNairaFromKobo(receiptSale.total_kobo)}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
