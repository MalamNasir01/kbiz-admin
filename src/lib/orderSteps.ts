import type { components } from "../api/schema";

export type Order = components["schemas"]["AdminOrder"];
export type OrderStatus = components["schemas"]["OrderStatusEnum"];

export const STATUS_WORDS: Record<OrderStatus, string> = {
  new: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  out_for_delivery: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The one thing to do next, written on the button that does it. */
export const NEXT_STEP: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: "confirmed", label: "Confirm order" },
  confirmed: { to: "packed", label: "Mark as packed" },
  packed: { to: "out_for_delivery", label: "Send out" },
  out_for_delivery: { to: "delivered", label: "Mark as delivered" },
};

export const PAYMENT_WORDS: Record<components["schemas"]["PaymentStatusEnum"], string> = {
  unpaid: "Not paid",
  paid: "Paid",
  partially_refunded: "Part refunded",
  refunded: "Refunded",
};

/** What the customer still owes. */
export function amountDue(order: Order): number {
  const paid = order.payments.reduce((sum, p) => sum + p.amount_kobo, 0);
  return Math.max(0, order.total_kobo - paid);
}

export function itemsLine(order: Order): string {
  return order.lines
    .map((l) => `${Number(l.qty)} × ${[l.product_name_snapshot, l.variant_label_snapshot].filter(Boolean).join(" ")}`)
    .join(", ");
}
