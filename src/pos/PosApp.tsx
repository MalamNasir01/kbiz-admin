import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Modal } from "../components/Modal";
import { PrintSheet } from "../components/PrintSheet";
import { ProductPicture } from "../components/ProductPicture";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import { addOne, firstUnit, likelyCash, setQty } from "./cart";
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
import { Receipt } from "./Receipt";
import { bootstrapPosOnline, syncPendingPosSales } from "./sync";
import styles from "./PosApp.module.css";

type PayMethod = "cash" | "bank_transfer" | "card_terminal";

function StockLeft({ left }: { left: number | null }) {
  if (left === null) return null;
  return (
    <span className={left > 0 ? styles.left : styles.none}>
      {left > 0 ? `${left.toLocaleString("en-NG")} left` : "None left"}
    </span>
  );
}

export default function PosApp() {
  const { logout } = useAuth();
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
  const [category, setCategory] = useState("");
  const [cashInput, setCashInput] = useState("");
  const [open, setOpen] = useState<"" | "pay" | "shift" | "past">("");
  const [saleOpen, setSaleOpen] = useState(false); // Small screens show the sale over the paints
  const [printing, setPrinting] = useState(false);
  const [saving, setSaving] = useState(false);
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
        return firstUnit(cachedMeta.units, cachedMeta.open_shifts);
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
        (res.syncedCount === 1 ? "Sale sent." : `${res.syncedCount} sales sent.`) +
          (res.conflictCount > 0 ? " More was sold than the stock shows, so please tell a manager." : ""),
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
  const shopItems = catalog.filter((item) => item.business_unit === selectedUnitId);
  const categories = [...new Set(shopItems.map((i) => i.category_name ?? "").filter(Boolean))].sort();
  const wanted = search.trim().toLowerCase();
  const shownItems = shopItems
    .filter((item) => {
      // A search looks everywhere, so a chosen category cannot hide what was typed
      if (!wanted) return !category || item.category_name === category;
      return [item.product_name, item.size_label, item.colour, item.sku, item.barcode]
        .join(" ")
        .toLowerCase()
        .includes(wanted);
    })
    .sort(
      (a, b) =>
        a.product_name.localeCompare(b.product_name) || a.retail_price_kobo - b.retail_price_kobo,
    );

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || !wanted) return;
    e.preventDefault();
    // A barcode scanner types the code and then presses Enter
    const exact =
      shopItems.find((i) => i.barcode?.toLowerCase() === wanted || i.sku.toLowerCase() === wanted) ??
      (shownItems.length === 1 ? shownItems[0] : undefined);
    if (exact) {
      setCart((prev) => addOne(prev, exact));
      setSearch("");
    }
  }

  function changeQty(line: PosPendingSaleLine, qty: number) {
    const item = catalog.find((c) => c.id === line.variant_id);
    setCart((prev) =>
      item ? setQty(prev, item, qty) : prev.filter((l) => l.variant_id !== line.variant_id),
    );
  }

  const itemCount = cart.reduce((sum, l) => sum + l.qty, 0);
  const subtotalKobo = cart.reduce((sum, l) => sum + l.line_total_kobo, 0);
  const rawDiscountKobo = Math.max(0, nairaToKobo(discountInput));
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
  const cashKobo = cashInput.trim() ? nairaToKobo(cashInput) : totalKobo;
  const cashShort = payMethod === "cash" && cashKobo < totalKobo;

  function clearSale() {
    setCart([]);
    setDiscountInput("");
    setCashInput("");
    setPayMethod("cash");
    setSaleOpen(false);
  }

  async function handleSignOut() {
    const unfinished = [
      cart.length > 0 && "The sale on the screen will be cleared.",
      waitingCount > 0 && "Some sales are not sent yet. They stay on this device until someone signs in here again.",
      activeShiftId && "Your shift is still open.",
    ].filter(Boolean);
    if (unfinished.length > 0 && !window.confirm(`${unfinished.join("\n")}\n\nSign out anyway?`)) return;
    try {
      await logout();
    } catch {
      setStatusMsg("You could not be signed out. Check the internet and try again.");
    }
  }

  async function handleHoldSale() {
    if (cart.length === 0) return;
    const db = await getPosDb();
    await db.put("held_sales", {
      id: crypto.randomUUID(),
      label: `${cart[0].product_name}${cart.length > 1 ? ` + ${cart.length - 1} more` : ""}`,
      business_unit: selectedUnitId,
      created_at: new Date().toISOString(),
      items: cart,
    });
    clearSale();
    await loadFromIdb();
  }

  async function handleRecallHeld(held: PosHeldLocalSale) {
    if (cart.length > 0) await handleHoldSale(); // Never lose the sale already on the screen
    setCart(held.items);
    const db = await getPosDb();
    await db.delete("held_sales", held.id);
    await loadFromIdb();
  }

  async function handleCompleteSale(e: FormEvent) {
    e.preventDefault();
    if (saving || cart.length === 0 || !selectedUnitId || discountExceedsLimit || cashShort) return;
    setSaving(true); // A second tap must not make a second sale
    try {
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
        cash_received_kobo: payMethod === "cash" ? cashKobo : undefined,
      };
      await queuePosSale(sale);
      clearSale();
      setOpen("");
      setReceiptSale(sale);
      setStatusMsg(online ? "" : "Sale saved on this device. It will be sent when the internet is back.");
      await loadFromIdb();
    } catch {
      setStatusMsg("The sale could not be saved on this device. Please try again.");
      return;
    } finally {
      setSaving(false);
    }
    if (online) await triggerSync();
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
      setOpen("");
      setStatusMsg("Your shift is open.");
    } else if (response.status === 400 && (await bootstrapPosOnline())) {
      setStatusMsg("You already had a shift open here, so it has been brought back.");
    } else {
      setStatusMsg("The shift could not be opened. Please try again.");
    }
    await loadFromIdb();
  }

  async function handleCloseShift() {
    if (!online || !activeShiftId) return;
    setOpen("");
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
      setOpen("");
      setStatusMsg(
        `Shift closed. Cash expected: ${formatNairaFromKobo(data.expected_cash_kobo)}. Difference: ${formatNairaFromKobo(data.difference_kobo ?? 0)}.` +
          (unsent.length > 0 ? ` ${unsent.length} sale(s) not accepted are not in this count.` : ""),
      );
    } else {
      setStatusMsg("The shift could not be closed. Please try again.");
    }
  }

  async function handlePrintReceipt(sale: PosPendingSale) {
    const nextPrintCount = await incrementLocalPrintCount(sale.client_uuid);
    setReceiptSale({ ...sale, print_count: nextPrintCount });
    setPrinting(true);
  }

  const waitingCount = pendingSales.filter((s) => !s.synced).length;
  const rejectedSales = pendingSales.filter((s) => !s.synced && s.sync_error);
  const held = heldSales.filter((h) => !h.business_unit || h.business_unit === selectedUnitId);
  const pastSales = pendingSales.filter((s) => s.business_unit === selectedUnitId).slice(0, 20);

  return (
    <div className={styles.pos}>
      <header className={styles.bar}>
        <strong className={styles.shop}>{currentUnit?.name ?? "Kwargana POS"}</strong>
        <span className={online ? styles.online : styles.offline}>{online ? "Online" : "Offline"}</span>
        {waitingCount > 0 && (
          <button
            type="button"
            className={styles.barBtn}
            disabled={!online}
            onClick={() => void triggerSync()}
          >
            {waitingCount} to send
          </button>
        )}
        <span className={styles.gap} />
        {meta && meta.units.length > 1 && (
          <select
            aria-label="Business"
            className={styles.barBtn}
            value={selectedUnitId}
            disabled={cart.length > 0}
            title={cart.length > 0 ? "Finish or hold this sale first" : undefined}
            onChange={(e) => {
              setSelectedUnitId(e.target.value);
              setCategory("");
              setSearch("");
            }}
          >
            {meta.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" className={styles.barBtn} onClick={() => setOpen("past")}>
          Past sales
        </button>
        <button type="button" className={styles.barBtn} onClick={() => setOpen("shift")}>
          {activeShiftId ? "Close shift" : "Open shift"}
        </button>
        <button
          type="button"
          className={styles.barBtn}
          disabled={!online}
          title={online ? undefined : "You need the internet to sign out"}
          onClick={() => void handleSignOut()}
        >
          Sign out
        </button>
      </header>

      {statusMsg && (
        <div role="status" className={styles.status}>
          <span>{statusMsg}</span>
          <button type="button" aria-label="Hide message" onClick={() => setStatusMsg("")}>
            ×
          </button>
        </div>
      )}

      {rejectedSales.length > 0 && (
        <div role="alert" className={styles.rejected}>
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
          Nothing is lost. Once the problem is fixed, press “{waitingCount} to send” at the top.
        </div>
      )}

      <div className={styles.work}>
        <section className={styles.items} aria-label="Things to sell">
          <input
            type="search"
            aria-label="Search or scan a barcode"
            className={styles.search}
            placeholder="Search or scan a barcode"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          {categories.length > 1 && (
            <div className={styles.chips}>
              {["", ...categories].map((c) => (
                <button
                  key={c || "all"}
                  type="button"
                  className={styles.chip}
                  aria-pressed={category === c}
                  onClick={() => {
                    setCategory(c);
                    setSearch("");
                  }}
                >
                  {c || "All"}
                </button>
              ))}
            </div>
          )}
          {held.length > 0 && (
            <div className={styles.held}>
              <strong>On hold:</strong>
              {held.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={styles.chip}
                  onClick={() => void handleRecallHeld(h)}
                >
                  {h.label}
                </button>
              ))}
            </div>
          )}

          <div className={styles.tiles}>
            {shownItems.map((item) => {
              const inSale = cart.find((l) => l.variant_id === item.id)?.qty;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={styles.tile}
                  data-picked={inSale ? true : undefined}
                  onClick={() => setCart((prev) => addOne(prev, item))}
                >
                  <ProductPicture
                    className={styles.picture}
                    product={{
                      name: item.product_name,
                      category: item.category_name,
                      colour: item.colour,
                      unit: currentUnit?.name,
                      imageUrl: item.image_url,
                    }}
                  />
                  {inSale && <span className={styles.count}>{inSale}</span>}
                  <span className={styles.tileBody}>
                    <strong>{item.product_name}</strong>
                    <span className={styles.size}>{item.size_label}</span>
                    <span className={styles.price}>{formatNairaFromKobo(item.retail_price_kobo)}</span>
                    <StockLeft left={stockLeft(item, pendingSales)} />
                  </span>
                </button>
              );
            })}
          </div>
          {shownItems.length === 0 && (
            <p className={styles.nothing}>
              {wanted
                ? `Nothing matches “${search.trim()}”.`
                : meta
                  ? "Nothing to sell here yet. Add it in the admin first."
                  : "Loading..."}
            </p>
          )}
        </section>

        <section className={styles.sale} data-open={saleOpen || undefined} aria-label="This sale">
          <header className={styles.saleHead}>
            <h1>This sale</h1>
            {cart.length > 0 && (
              <>
                <button type="button" className={styles.plain} onClick={() => void handleHoldSale()}>
                  Hold
                </button>
                <button type="button" className={styles.plain} onClick={clearSale}>
                  Clear
                </button>
              </>
            )}
            <button
              type="button"
              className={`${styles.plain} ${styles.back}`}
              onClick={() => setSaleOpen(false)}
            >
              Add more
            </button>
          </header>

          {cart.length === 0 ? (
            <div className={styles.empty}>
              <img src="/images/pos/empty-sale.svg" alt="" width={600} height={440} />
              <p>Tap what the customer wants. The total adds up here.</p>
            </div>
          ) : (
            <ul className={styles.lines}>
              {cart.map((line) => {
                const name = `${line.product_name} ${line.size_label}`.trim();
                return (
                  <li key={line.variant_id}>
                    <div className={styles.lineName}>
                      <strong>{name}</strong>
                      <span>{formatNairaFromKobo(line.unit_price_kobo)} each</span>
                    </div>
                    <div className={styles.qty}>
                      <button
                        type="button"
                        aria-label={`One less ${name}`}
                        onClick={() => changeQty(line, line.qty - 1)}
                      >
                        −
                      </button>
                      <QtyBox
                        label={`How many ${name}`}
                        qty={line.qty}
                        onChange={(n) => changeQty(line, n)}
                      />
                      <button
                        type="button"
                        aria-label={`One more ${name}`}
                        onClick={() => changeQty(line, line.qty + 1)}
                      >
                        +
                      </button>
                    </div>
                    <strong className={styles.lineTotal}>
                      {formatNairaFromKobo(line.line_total_kobo)}
                    </strong>
                  </li>
                );
              })}
            </ul>
          )}

          <footer className={styles.saleFoot}>
            <div className={styles.total}>
              <span>Total</span>
              <span data-testid="sale-total">{formatNairaFromKobo(totalKobo)}</span>
            </div>
            <button
              type="button"
              className={styles.pay}
              disabled={cart.length === 0}
              onClick={() => setOpen("pay")}
            >
              Take payment
            </button>
          </footer>
        </section>
      </div>

      {cart.length > 0 && (
        <button type="button" className={styles.peek} onClick={() => setSaleOpen(true)}>
          <span>{itemCount} in this sale</span>
          <span>{formatNairaFromKobo(totalKobo)} ›</span>
        </button>
      )}

      {open === "pay" && (
        <Modal title="Take payment" onClose={() => setOpen("")}>
          <form className={styles.payForm} onSubmit={handleCompleteSale}>
            <div className={styles.due}>{formatNairaFromKobo(totalKobo)}</div>
            <div className={styles.methods}>
              {(
                [
                  ["cash", "Cash"],
                  ["bank_transfer", "Transfer"],
                  ["card_terminal", "Card"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={payMethod === key}
                  onClick={() => setPayMethod(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {payMethod === "cash" && (
              <>
                <label className={styles.label}>
                  Cash received (₦)
                  <input
                    inputMode="decimal"
                    placeholder={String(totalKobo / 100)}
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                  />
                </label>
                <div className={styles.chips}>
                  {likelyCash(totalKobo).map((kobo, i) => (
                    <button
                      key={kobo}
                      type="button"
                      className={styles.chip}
                      aria-pressed={cashKobo === kobo}
                      onClick={() => setCashInput(String(kobo / 100))}
                    >
                      {i === 0 ? "Exact" : formatNairaFromKobo(kobo).replace(".00", "")}
                    </button>
                  ))}
                </div>
                <div className={cashShort ? styles.short : styles.change}>
                  <span>{cashShort ? "Still to pay" : "Change to give"}</span>
                  <strong>{formatNairaFromKobo(Math.abs(cashKobo - totalKobo))}</strong>
                </div>
              </>
            )}
            {maxDiscountKobo > 0 && (
              <label className={styles.label}>
                Discount (₦), up to {formatNairaFromKobo(maxDiscountKobo)}
                <input
                  inputMode="decimal"
                  placeholder="0"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                />
              </label>
            )}
            {discountExceedsLimit && (
              <p role="alert" className={styles.alert}>
                That discount is too big. The most you can give is {formatNairaFromKobo(maxDiscountKobo)}.
              </p>
            )}
            <button
              type="submit"
              className={styles.pay}
              disabled={saving || discountExceedsLimit || cashShort}
            >
              {saving ? "Saving..." : "Complete sale"}
            </button>
          </form>
        </Modal>
      )}

      {open === "shift" && (
        <Modal title={activeShiftId ? "Close your shift" : "Open your shift"} onClose={() => setOpen("")}>
          <form
            className={styles.payForm}
            onSubmit={(e) => {
              e.preventDefault();
              void (activeShiftId ? handleCloseShift() : handleOpenShift());
            }}
          >
            {activeShiftId ? (
              <label className={styles.label}>
                Count the cash in the drawer (₦)
                <input
                  key="close"
                  required
                  inputMode="decimal"
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                />
              </label>
            ) : (
              <label className={styles.label}>
                Cash in the drawer now (₦)
                <input
                  key="open"
                  required
                  inputMode="decimal"
                  value={openingCashInput}
                  onChange={(e) => setOpeningCashInput(e.target.value)}
                />
              </label>
            )}
            {!online && <p className={styles.alert}>This needs the internet. You can still sell.</p>}
            <button type="submit" className={styles.pay} disabled={!online}>
              {activeShiftId ? "Close shift" : "Open shift"}
            </button>
          </form>
        </Modal>
      )}

      {open === "past" && (
        <Modal title="Past sales on this device" onClose={() => setOpen("")}>
          {pastSales.length === 0 && <p>No sales yet.</p>}
          <ul className={styles.past}>
            {pastSales.map((s) => (
              <li key={s.client_uuid}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen("");
                    setReceiptSale(s);
                  }}
                >
                  <span>
                    <strong>{s.order_number}</strong>
                    <br />
                    {new Date(s.offline_occurred_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                    {!s.synced && " · not sent yet"}
                  </span>
                  <strong>{formatNairaFromKobo(s.total_kobo)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {receiptSale && (
        <Modal
          title="Sale complete"
          onClose={() => {
            setReceiptSale(null);
            setPrinting(false);
          }}
        >
          {receiptSale.cash_received_kobo !== undefined &&
            receiptSale.cash_received_kobo > receiptSale.total_kobo && (
              <div className={styles.change}>
                <span>Change to give</span>
                <strong>
                  {formatNairaFromKobo(receiptSale.cash_received_kobo - receiptSale.total_kobo)}
                </strong>
              </div>
            )}
          <Receipt sale={receiptSale} meta={meta} />
          <div className={styles.after}>
            <button
              type="button"
              className={styles.plain}
              onClick={() => void handlePrintReceipt(receiptSale)}
            >
              Print receipt{receiptSale.print_count > 0 ? " again" : ""}
            </button>
            <button type="button" className={styles.pay} onClick={() => setReceiptSale(null)}>
              New sale
            </button>
          </div>
        </Modal>
      )}
      {receiptSale && printing && (
        <PrintSheet onDone={() => setPrinting(false)}>
          <style>{"@page { margin: 4mm; }"}</style>
          <Receipt sale={receiptSale} meta={meta} />
        </PrintSheet>
      )}
    </div>
  );
}

/** Typing "12" passes through "1", so the sale only changes when the typing is finished. */
function QtyBox({ label, qty, onChange }: { label: string; qty: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  function finish() {
    if (text?.trim()) onChange(Number(text));
    setText(null);
  }
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={text ?? String(qty)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
