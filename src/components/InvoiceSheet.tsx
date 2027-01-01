import { useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { formatNairaFromKobo } from "../lib/money";
import { PAYMENT_WORDS, type Order } from "../lib/orderSteps";
import { filledIn, qty } from "../lib/shop";
import { PrintSheet } from "./PrintSheet";

type Shop = components["schemas"]["PublicStorefrontConfig"];

export function InvoiceSheet({ order, onDone }: { order: Order; onDone: () => void }) {
  const [shop, setShop] = useState<Partial<Shop> | null>(null);

  useEffect(() => {
    // Managers may not read the settings, but the shop's public details are open to everyone
    void apiClient
      .GET("/api/v1/storefront/config/")
      .then(({ data }) => setShop(data ?? {}))
      .catch(() => setShop({}));
  }, []);

  if (!shop) return null;
  const extra: [string, number | null][] = [
    ["Discount", -order.discount_kobo],
    ["Tax", order.tax_kobo],
    ["Delivery", order.delivery_fee_kobo],
  ];

  return (
    <PrintSheet onDone={onDone}>
      <h1>{shop.business_name ?? "Kwargana Biz Enterprise"}</h1>
      <div>{filledIn(shop.physical_address)}</div>
      <div>{filledIn(shop.contact_phone)}</div>
      <p>
        <strong>Invoice {order.invoice_number ?? order.order_number}</strong>
        <br />
        Order {order.order_number}, {new Date(order.created_at).toLocaleDateString("en-NG", { dateStyle: "long" })}
        <br />
        {PAYMENT_WORDS[order.payment_status]}
      </p>
      <p>
        For: {order.customer_name || "Counter customer"}
        <br />
        {[order.delivery_address, order.delivery_area, order.delivery_state].filter(Boolean).join(", ")}
      </p>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Quantity</th>
            <th className="num">Price</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.id}>
              <td>
                {l.product_name_snapshot} {l.variant_label_snapshot}
              </td>
              <td className="num">{qty(l.qty)}</td>
              <td className="num">{formatNairaFromKobo(l.unit_price_kobo)}</td>
              <td className="num">{formatNairaFromKobo(l.line_total_kobo)}</td>
            </tr>
          ))}
          {extra
            .filter(([, kobo]) => kobo)
            .map(([label, kobo]) => (
              <tr key={label}>
                <td colSpan={3}>{label}</td>
                <td className="num">{formatNairaFromKobo(kobo ?? 0)}</td>
              </tr>
            ))}
          <tr>
            <td colSpan={3}>
              <strong>Total</strong>
            </td>
            <td className="num">
              <strong>{formatNairaFromKobo(order.total_kobo)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      <p>Thank you for buying from us.</p>
    </PrintSheet>
  );
}
