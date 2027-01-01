import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import { loadOrderBoard, type OrderBoard } from "../lib/orderBoard";
import tbl from "./AdminTables.module.css";
import styles from "./OrdersPage.module.css";

type Order = components["schemas"]["AdminOrder"];
type OrderStatus = components["schemas"]["OrderStatusEnum"];
type PaymentMethod = components["schemas"]["PaymentMethodEnum"];

const COLUMNS: { status: OrderStatus; label: string }[] = [
  { status: "new", label: "New" },
  { status: "confirmed", label: "Confirmed" },
  { status: "packed", label: "Packed" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
  { status: "cancelled", label: "Cancelled" },
];

const ALLOWED_NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export function OrdersPage() {
  const { selectedUnitId } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [counts, setCounts] = useState<OrderBoard["counts"]>({});

  // Payment & delivery fee forms
  const [feeInput, setFeeInput] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("bank_transfer");
  const [payAmount, setPayAmount] = useState("");
  const [payRef, setPayRef] = useState("");

  // Refund form
  const [refundLineId, setRefundLineId] = useState("");
  const [refundQty, setRefundQty] = useState("1");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReturnStock, setRefundReturnStock] = useState(false);
  const [refundReason, setRefundReason] = useState("");

  const loadOrders = useCallback(async () => {
    const data = await loadOrderBoard(selectedUnitId);
    if (!data) {
      setFeedback("Orders could not be loaded. Check the connection and refresh the page.");
      return;
    }
    setCounts(data.counts);
    const list = data.results;
    setOrders(list);
    setLoaded(data !== undefined);
    setSelectedOrder((prev) => (prev ? list.find((o) => o.id === prev.id) ?? null : null));
  }, [selectedUnitId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function moveOrder(order: Order, nextStatus: OrderStatus) {
    setFeedback("");
    let returnToStock = false;
    if (
      nextStatus === "cancelled" &&
      (order.status === "packed" || order.status === "out_for_delivery")
    ) {
      returnToStock = window.confirm(
        "Return packed items from this cancelled order back to stock? Click OK to return to stock, or Cancel to leave stock unchanged.",
      );
    }
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/orders/{id}/transition/", {
      params: { path: { id: order.id } },
      body: { status: nextStatus, return_to_stock: returnToStock, reason: "" },
    });
    if (error) {
      setFeedback(`Transition ${order.status} → ${nextStatus} is not allowed.`);
      return;
    }
    setFeedback(`Moved ${order.order_number} to ${nextStatus.replaceAll("_", " ")}.`);
    await loadOrders();
  }

  async function handleDeliveryFee(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    await ensureCsrfCookie();
    const { error } = await apiClient.PATCH("/api/v1/orders/{id}/delivery-fee/", {
      params: { path: { id: selectedOrder.id } },
      body: { delivery_fee_kobo: nairaToKobo(feeInput) },
    });
    if (!error) {
      setFeeInput("");
      setFeedback("Delivery fee updated.");
      await loadOrders();
    }
  }

  async function handlePayment(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/orders/{id}/payments/", {
      params: { path: { id: selectedOrder.id } },
      body: {
        method: payMethod,
        amount_kobo: nairaToKobo(payAmount),
        reference: payRef,
      },
    });
    if (!error) {
      setPayAmount("");
      setPayRef("");
      setFeedback("Payment recorded.");
      await loadOrders();
    }
  }

  async function handleRefund(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrder || !refundLineId) return;
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/orders/{id}/refunds/", {
      params: { path: { id: selectedOrder.id } },
      body: {
        method: payMethod,
        reason: refundReason,
        is_void: false,
        lines: [
          {
            sale_line_id: refundLineId,
            qty_refunded: refundQty,
            refund_amount_kobo: nairaToKobo(refundAmount),
            return_to_stock: refundReturnStock,
          },
        ],
      },
    });
    if (!error) {
      setRefundReason("");
      setRefundAmount("");
      setFeedback("Refund recorded.");
      await loadOrders();
    }
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Order Board (Kanban)</h1>
      </div>

      {feedback && (
        <div role="status" className={tbl.panel}>
          {feedback}
        </div>
      )}

      {loaded && orders.length === 0 && (
        <EmptyState picture="/images/admin/empty-orders.svg">
          No orders yet. New website orders and counter sales appear here.
        </EmptyState>
      )}

      <div className={styles.board} aria-label="Order workflow columns">
        {COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.status);
          return (
            <section
              key={col.status}
              className={styles.column}
              aria-label={col.label}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!draggedOrderId) return;
                const dragged = orders.find((o) => o.id === draggedOrderId);
                setDraggedOrderId(null);
                if (dragged && dragged.status !== col.status) {
                  void moveOrder(dragged, col.status);
                }
              }}
            >
              <div className={styles.columnHeader}>
                <span>{col.label}</span>
                <span>{counts[col.status] ?? colOrders.length}</span>
              </div>
              {(counts[col.status] ?? 0) > colOrders.length && (
                <p className={styles.cardMeta}>Showing the newest {colOrders.length}</p>
              )}

              {colOrders.map((order) => {
                const nextOptions = ALLOWED_NEXT[order.status] ?? [];
                return (
                  <article
                    key={order.id}
                    className={styles.card}
                    draggable={nextOptions.length > 0}
                    onDragStart={() => setDraggedOrderId(order.id)}
                  >
                    <div className={styles.cardTitle}>{order.order_number}</div>
                    <div className={styles.cardMeta}>
                      {order.customer_name || "Counter customer"} · {order.business_unit_name}
                    </div>
                    <div className={styles.cardMeta}>
                      <strong>{formatNairaFromKobo(order.total_kobo)}</strong> ·{" "}
                      {order.payment_status.replaceAll("_", " ")}
                    </div>

                    <div className={styles.cardActions}>
                      {nextOptions.length > 0 && (
                        <select
                          aria-label={`Move order ${order.order_number} to state`}
                          className={styles.moveSelect}
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              void moveOrder(order, e.target.value as OrderStatus);
                              e.target.value = "";
                            }
                          }}
                        >
                          <option value="">Move to...</option>
                          {nextOptions.map((st) => (
                            <option key={st} value={st}>
                              {st.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        onClick={() => {
                          setSelectedOrder(order);
                          setRefundLineId(order.lines[0]?.id ?? "");
                        }}
                      >
                        Manage Order
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>

      {selectedOrder && (
        <section className={styles.detailDrawer}>
          <h2>
            Order {selectedOrder.order_number} — {selectedOrder.customer_name} (
            {selectedOrder.customer_phone_e164})
          </h2>
          <p className={tbl.muted}>
            Delivery: {selectedOrder.delivery_address}, {selectedOrder.delivery_area},{" "}
            {selectedOrder.delivery_state}
          </p>
          <p>
            Status: <strong>{selectedOrder.status}</strong> · Payment:{" "}
            <strong>{selectedOrder.payment_status}</strong> · Total:{" "}
            <strong>{formatNairaFromKobo(selectedOrder.total_kobo)}</strong>
          </p>
          <div style={{ margin: "0.75rem 0" }}>
            <a
              href={`/api/v1/orders/${selectedOrder.id}/invoice.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className={tbl.secondaryBtn}
            >
              Download A4 PDF Invoice
            </a>
          </div>

          <h3>Items</h3>
          <ul>
            {selectedOrder.lines.map((l) => (
              <li key={l.id}>
                {l.qty} × {l.product_name_snapshot} ({l.sku_snapshot}) —{" "}
                {formatNairaFromKobo(l.line_total_kobo)} [{l.pricing_tier}]
              </li>
            ))}
          </ul>

          <div style={{ display: "grid", gap: "1.5rem", marginTop: "1.5rem" }}>
            <form className={tbl.formRow} onSubmit={handleDeliveryFee}>
              <div className={tbl.field}>
                <label htmlFor="ord-fee">Set Delivery Fee (₦)</label>
                <input
                  id="ord-fee"
                  placeholder="e.g. 2500"
                  required
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                />
              </div>
              <button type="submit" className={tbl.secondaryBtn}>
                Update Delivery Fee
              </button>
            </form>

            <form className={tbl.formRow} onSubmit={handlePayment}>
              <div className={tbl.field}>
                <label htmlFor="pay-method">Payment Method</label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="card_terminal">Card terminal</option>
                </select>
              </div>
              <div className={tbl.field}>
                <label htmlFor="pay-amt">Amount (₦)</label>
                <input
                  id="pay-amt"
                  required
                  placeholder="e.g. 15000"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className={tbl.field}>
                <label htmlFor="pay-ref">Reference</label>
                <input
                  id="pay-ref"
                  placeholder="Transfer/POS ref"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </div>
              <button type="submit" className={tbl.primaryBtn}>
                Record Payment
              </button>
            </form>

            {selectedOrder.payment_status !== "unpaid" && (
              <form className={tbl.formRow} onSubmit={handleRefund}>
                <div className={tbl.field}>
                  <label htmlFor="ref-line">Refund Line</label>
                  <select
                    id="ref-line"
                    value={refundLineId}
                    onChange={(e) => setRefundLineId(e.target.value)}
                  >
                    {selectedOrder.lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.sku_snapshot} ({l.qty})
                      </option>
                    ))}
                  </select>
                </div>
                <div className={tbl.field}>
                  <label htmlFor="ref-qty">Qty</label>
                  <input
                    id="ref-qty"
                    required
                    value={refundQty}
                    onChange={(e) => setRefundQty(e.target.value)}
                  />
                </div>
                <div className={tbl.field}>
                  <label htmlFor="ref-amt">Refund Amount (₦)</label>
                  <input
                    id="ref-amt"
                    required
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                </div>
                <div className={tbl.field}>
                  <label htmlFor="ref-reason">Reason</label>
                  <input
                    id="ref-reason"
                    required
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                  />
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                  <input
                    type="checkbox"
                    checked={refundReturnStock}
                    onChange={(e) => setRefundReturnStock(e.target.checked)}
                  />
                  Return items to stock
                </label>
                <button type="submit" className={tbl.secondaryBtn}>
                  Record Refund
                </button>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
