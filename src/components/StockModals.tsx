import { useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { nairaToKobo } from "../lib/money";
import { errorText, qty } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { Modal } from "./Modal";

export interface StockItem {
  variant: string;
  name: string;
  onHand: number;
}

interface Props {
  item: StockItem;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

function useSaving() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<{ error?: unknown }>, done: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await ensureCsrfCookie();
      const res = await action();
      if (res.error) setError(errorText(res.error, "That could not be saved. Check the numbers."));
      else await done();
    } catch {
      setError("No connection. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function RestockModal({ item, onClose, onSaved }: Props) {
  const [quantity, setQuantity] = useState("");
  const [cost, setCost] = useState("");
  const { busy, error, run } = useSaving();

  function save(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        apiClient.POST("/api/v1/inventory/restock/", {
          body: {
            variant: item.variant,
            quantity,
            unit_cost_kobo: cost.trim() ? nairaToKobo(cost) : null,
            note: "",
          },
        }),
      () => onSaved(`Added ${qty(quantity)} to ${item.name}.`),
    );
  }

  return (
    <Modal title={`Add stock: ${item.name}`} onClose={onClose}>
      <form className={tbl.stack} onSubmit={save}>
        <p className={tbl.muted}>You have {qty(item.onHand)} now.</p>
        <div className={tbl.field}>
          <label htmlFor="restock-qty">How many came in</label>
          <input
            id="restock-qty"
            type="number"
            min="0"
            step="any"
            required
            autoFocus
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className={tbl.field}>
          <label htmlFor="restock-cost">What each one cost you, in ₦ (optional)</label>
          <input
            id="restock-cost"
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
          <small>Leave it empty if the price you pay has not changed.</small>
        </div>
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
        <div className={tbl.footer}>
          <button type="submit" className={tbl.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : "Add stock"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type Why = components["schemas"]["ManualMovementTypeEnum"];

export function CorrectStockModal({ item, onClose, onSaved }: Props) {
  const [why, setWhy] = useState<Why>("adjustment");
  const [amount, setAmount] = useState("");
  const { busy, error, setError, run } = useSaving();
  const counting = why === "adjustment";

  function save(e: FormEvent) {
    e.preventDefault();
    const change = counting ? Number(amount) - item.onHand : -Number(amount);
    if (change === 0) {
      setError(counting ? "That is the number already saved." : "Enter how many.");
      return;
    }
    void run(
      () =>
        apiClient.POST("/api/v1/inventory/adjustments/", {
          body: {
            variant: item.variant,
            movement_type: why,
            qty_delta: change.toFixed(3),
            reason: counting ? `Counted ${qty(amount)}` : why === "damage" ? "Damaged" : "Used in the shop",
          },
        }),
      () => onSaved(`${item.name} now has ${qty(item.onHand + change)}.`),
    );
  }

  return (
    <Modal title={`Correct stock: ${item.name}`} onClose={onClose}>
      <form className={tbl.stack} onSubmit={save}>
        <p className={tbl.muted}>The system says you have {qty(item.onHand)}.</p>
        <div className={tbl.field}>
          <label htmlFor="correct-why">What happened</label>
          <select id="correct-why" value={why} onChange={(e) => setWhy(e.target.value as Why)}>
            <option value="adjustment">I counted them again</option>
            <option value="damage">Some are damaged or missing</option>
            <option value="internal_use">We used some ourselves</option>
          </select>
        </div>
        <div className={tbl.field}>
          <label htmlFor="correct-amount">{counting ? "How many are really there" : "How many"}</label>
          <input
            id="correct-amount"
            type="number"
            min="0"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
        <div className={tbl.footer}>
          <button type="submit" className={tbl.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
