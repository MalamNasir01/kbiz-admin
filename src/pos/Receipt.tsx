import { formatNairaFromKobo } from "../lib/money";
import { filledIn, qty } from "../lib/shop";
import type { PosBootstrapMeta, PosPendingSale } from "./db";
import styles from "./Receipt.module.css";

const PAID_BY = { cash: "Cash", bank_transfer: "Bank transfer", card_terminal: "Card" };

/** The same receipt on screen and on paper. On paper it grows or shrinks to fit the roll or page. */
export function Receipt({ sale, meta }: { sale: PosPendingSale; meta: PosBootstrapMeta | null }) {
  const cash = sale.payment_method === "cash" ? sale.cash_received_kobo : undefined;
  const row = (label: string, kobo: number) => (
    <div className={styles.row}>
      <span>{label}</span>
      <span>{formatNairaFromKobo(kobo)}</span>
    </div>
  );

  return (
    <div className={styles.receipt}>
      <div className={styles.head}>
        <strong>{meta?.business_name ?? "Kwargana Biz Enterprise"}</strong>
        {[meta?.physical_address, meta?.contact_phone].map(filledIn).filter(Boolean).map((text) => (
          <div key={text}>{text}</div>
        ))}
      </div>
      {sale.print_count > 1 && <div className={styles.copy}>COPY</div>}
      <div className={styles.meta}>
        <div>Receipt {sale.order_number}</div>
        <div>
          {new Date(sale.offline_occurred_at).toLocaleString("en-NG", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </div>
      </div>
      {sale.items.map((l) => (
        <div key={l.variant_id} className={styles.item}>
          <div>
            {l.product_name} {l.size_label}
          </div>
          {row(`${qty(l.qty)} × ${formatNairaFromKobo(l.unit_price_kobo)}`, l.line_total_kobo)}
        </div>
      ))}
      <div className={styles.sums}>
        {sale.total_kobo !== sale.subtotal_kobo && row("Subtotal", sale.subtotal_kobo)}
        {sale.discount_kobo > 0 && row("Discount", -sale.discount_kobo)}
        {sale.tax_kobo > 0 && row(meta?.tax_label || "Tax", sale.tax_kobo)}
        <div className={styles.total}>{row("TOTAL", sale.total_kobo)}</div>
        {row(`Paid: ${PAID_BY[sale.payment_method]}`, cash ?? sale.total_kobo)}
        {cash !== undefined && cash > sale.total_kobo && row("Change", cash - sale.total_kobo)}
      </div>
      <div className={styles.thanks}>Thank you. Please come again.</div>
    </div>
  );
}
