import { useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import {
  amountDue,
  NEXT_STEP,
  PAYMENT_WORDS,
  STATUS_WORDS,
  type Order,
  type OrderStatus,
} from "../lib/orderSteps";
import { errorText, qty } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { InvoiceSheet } from "./InvoiceSheet";
import { Modal } from "./Modal";

type Method = components["schemas"]["PaymentMethodEnum"];

interface Props {
  order: Order;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onMove: (to: OrderStatus, backToStock: boolean, reason: string) => Promise<void>;
}

function MethodPicker({ id, value, onChange }: { id: string; value: Method; onChange: (m: Method) => void }) {
  return (
    <div className={tbl.field}>
      <label htmlFor={id}>How</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as Method)}>
        <option value="bank_transfer">Bank transfer</option>
        <option value="cash">Cash</option>
        <option value="card_terminal">Card</option>
      </select>
    </div>
  );
}

export function OrderDetails({ order, onClose, onChanged, onMove }: Props) {
  const due = amountDue(order);
  const step = NEXT_STEP[order.status];
  const website = order.channel === "website";
  const packed = order.status === "packed" || order.status === "out_for_delivery";

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fee, setFee] = useState(order.delivery_fee_kobo === null ? "" : String(order.delivery_fee_kobo / 100));
  const [method, setMethod] = useState<Method>("bank_transfer");
  const [amount, setAmount] = useState(String(due / 100));
  const [reference, setReference] = useState("");
  const [lineId, setLineId] = useState(order.lines[0]?.id ?? "");
  const [backQty, setBackQty] = useState("1");
  const [backAmount, setBackAmount] = useState("");
  const [backWhy, setBackWhy] = useState("");
  const [toShelf, setToShelf] = useState(true);
  const [cancelWhy, setCancelWhy] = useState("");

  async function run(action: () => Promise<{ error?: unknown }>, saved: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await ensureCsrfCookie();
      const res = await action();
      if (res.error) setError(errorText(res.error, "That could not be saved. Check it and try again."));
      else {
        setMessage(saved);
        await onChanged();
      }
    } catch {
      setError("No connection. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const path = { params: { path: { id: order.id } } };

  function saveFee(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        apiClient.PATCH("/api/v1/orders/{id}/delivery-fee/", {
          ...path,
          body: { delivery_fee_kobo: nairaToKobo(fee) },
        }),
      "Delivery fee saved.",
    );
  }

  function savePayment(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        apiClient.POST("/api/v1/orders/{id}/payments/", {
          ...path,
          body: { method, amount_kobo: nairaToKobo(amount), reference },
        }),
      "Payment saved.",
    );
  }

  function saveRefund(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        apiClient.POST("/api/v1/orders/{id}/refunds/", {
          ...path,
          body: {
            method,
            reason: backWhy,
            is_void: false,
            lines: [
              {
                sale_line_id: lineId,
                qty_refunded: backQty,
                refund_amount_kobo: nairaToKobo(backAmount),
                return_to_stock: toShelf,
              },
            ],
          },
        }),
      "Refund saved.",
    );
  }

  return (
    <Modal title={`Order ${order.order_number}`} onClose={onClose} wide>
      <div className={tbl.stack}>
        {message && (
          <p role="status" className={tbl.notice}>
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}

        <div className={tbl.two}>
          <div>
            <strong>{order.customer_name || "Counter customer"}</strong>
            {order.customer_phone_e164 && (
              <div>
                <a href={`tel:${order.customer_phone_e164}`}>{order.customer_phone_e164}</a> ·{" "}
                <a
                  href={`https://wa.me/${order.customer_phone_e164.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              </div>
            )}
            <div>
              {[order.delivery_address, order.delivery_area, order.delivery_state].filter(Boolean).join(", ")}
            </div>
            {order.delivery_note && <div className={tbl.muted}>Note: {order.delivery_note}</div>}
          </div>
          <div>
            <div>
              <strong>{STATUS_WORDS[order.status]}</strong> · {PAYMENT_WORDS[order.payment_status]}
            </div>
            <div className={tbl.muted}>
              {website ? "Website order" : "Counter sale"},{" "}
              {new Date(order.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
            </div>
          </div>
        </div>

        <div className={tbl.tableWrap}>
          <table className={tbl.table}>
            <tbody>
              {order.lines.map((l) => (
                <tr key={l.id}>
                  <td>
                    {l.product_name_snapshot} {l.variant_label_snapshot}
                  </td>
                  <td className={tbl.num}>
                    {qty(l.qty)} × {formatNairaFromKobo(l.unit_price_kobo)}
                  </td>
                  <td className={tbl.num}>{formatNairaFromKobo(l.line_total_kobo)}</td>
                </tr>
              ))}
              {order.discount_kobo > 0 && (
                <tr>
                  <td colSpan={2}>Discount</td>
                  <td className={tbl.num}>−{formatNairaFromKobo(order.discount_kobo)}</td>
                </tr>
              )}
              {order.tax_kobo > 0 && (
                <tr>
                  <td colSpan={2}>Tax</td>
                  <td className={tbl.num}>{formatNairaFromKobo(order.tax_kobo)}</td>
                </tr>
              )}
              {website && (
                <tr>
                  <td colSpan={2}>Delivery</td>
                  <td className={tbl.num}>
                    {order.delivery_fee_kobo === null
                      ? "Not set yet"
                      : formatNairaFromKobo(order.delivery_fee_kobo)}
                  </td>
                </tr>
              )}
              <tr>
                <td colSpan={2}>
                  <strong>Total</strong>
                </td>
                <td className={tbl.num}>
                  <strong>{formatNairaFromKobo(order.total_kobo)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {website && order.payment_status === "unpaid" && order.status !== "cancelled" && (
          <form className={tbl.formRow} onSubmit={saveFee}>
            <div className={tbl.field}>
              <label htmlFor="o-fee">Delivery fee (₦)</label>
              <input
                id="o-fee"
                inputMode="decimal"
                required
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
            </div>
            <button type="submit" className={tbl.secondaryBtn} disabled={busy}>
              Save fee
            </button>
          </form>
        )}

        {order.payment_status === "unpaid" && order.status !== "cancelled" && (
          <form className={tbl.formRow} onSubmit={savePayment}>
            <div className={tbl.field}>
              <label htmlFor="o-amount">Money received (₦)</label>
              <input
                id="o-amount"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <MethodPicker id="o-method" value={method} onChange={setMethod} />
            <div className={tbl.field}>
              <label htmlFor="o-ref">Reference (optional)</label>
              <input id="o-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            <button type="submit" className={tbl.primaryBtn} disabled={busy}>
              Save payment
            </button>
          </form>
        )}

        {(order.payment_status === "paid" || order.payment_status === "partially_refunded") && (
          <details>
            <summary>Give money back</summary>
            <form className={tbl.stack} style={{ marginTop: "0.75rem" }} onSubmit={saveRefund}>
              <div className={tbl.two}>
                <div className={tbl.field}>
                  <label htmlFor="o-line">For which item</label>
                  <select id="o-line" value={lineId} onChange={(e) => setLineId(e.target.value)}>
                    {order.lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.product_name_snapshot} {l.variant_label_snapshot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={tbl.field}>
                  <label htmlFor="o-back-qty">How many came back</label>
                  <input
                    id="o-back-qty"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={backQty}
                    onChange={(e) => setBackQty(e.target.value)}
                  />
                </div>
                <div className={tbl.field}>
                  <label htmlFor="o-back-amount">Money to give back (₦)</label>
                  <input
                    id="o-back-amount"
                    inputMode="decimal"
                    required
                    value={backAmount}
                    onChange={(e) => setBackAmount(e.target.value)}
                  />
                </div>
                <MethodPicker id="o-back-method" value={method} onChange={setMethod} />
                <div className={tbl.field}>
                  <label htmlFor="o-back-why">Why</label>
                  <input
                    id="o-back-why"
                    required
                    minLength={3}
                    value={backWhy}
                    onChange={(e) => setBackWhy(e.target.value)}
                  />
                </div>
              </div>
              <label className={tbl.check}>
                <input type="checkbox" checked={toShelf} onChange={(e) => setToShelf(e.target.checked)} />
                They can be sold again, so add them back to stock
              </label>
              <button type="submit" className={tbl.secondaryBtn} disabled={busy}>
                Save refund
              </button>
            </form>
          </details>
        )}

        {step && (
          <details>
            <summary>Cancel this order</summary>
            <form
              className={tbl.stack}
              style={{ marginTop: "0.75rem" }}
              onSubmit={(e) => {
                e.preventDefault();
                void onMove("cancelled", packed && toShelf, cancelWhy);
              }}
            >
              <div className={tbl.field}>
                <label htmlFor="o-cancel-why">Why (optional)</label>
                <input id="o-cancel-why" value={cancelWhy} onChange={(e) => setCancelWhy(e.target.value)} />
              </div>
              {packed ? (
                <label className={tbl.check}>
                  <input type="checkbox" checked={toShelf} onChange={(e) => setToShelf(e.target.checked)} />
                  Put the packed items back in stock
                </label>
              ) : (
                <p className={tbl.muted}>The items set aside for it can be sold again.</p>
              )}
              <button type="submit" className={tbl.secondaryBtn}>
                Yes, cancel it
              </button>
            </form>
          </details>
        )}

        <div className={tbl.footer}>
          <button type="button" className={tbl.secondaryBtn} onClick={() => setPrinting(true)}>
            Print or save invoice
          </button>
          {step && (
            <button
              type="button"
              className={tbl.primaryBtn}
              onClick={() => void onMove(step.to, false, "")}
            >
              {step.label}
            </button>
          )}
        </div>
      </div>
      {printing && <InvoiceSheet order={order} onDone={() => setPrinting(false)} />}
    </Modal>
  );
}
