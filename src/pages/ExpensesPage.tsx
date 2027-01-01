import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import { errorText } from "../lib/shop";
import tbl from "./AdminTables.module.css";

type Expense = components["schemas"]["Expense"];
type Kind = components["schemas"]["ExpenseCategory"];

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });

export function ExpensesPage() {
  const { selectedUnitId } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [kind, setKind] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [lists, kindRes] = await Promise.all([
      Promise.all(
        Array.from({ length: pages }, (_, i) =>
          apiClient.GET("/api/v1/expenses/", {
            params: { query: { business_unit: selectedUnitId, page: i + 1 } },
          }),
        ),
      ),
      apiClient.GET("/api/v1/expense-categories/"),
    ]);
    setExpenses([
      ...new Map(lists.flatMap((l) => l.data?.results ?? []).map((e) => [e.id, e])).values(),
    ]);
    setTotal(lists[0].data?.count ?? 0);
    setKinds(kindRes.data?.results ?? []);
  }, [selectedUnitId, pages]);

  useEffect(() => {
    load().catch(() => setError("Expenses could not be loaded. Refresh the page."));
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    if (nairaToKobo(amount) <= 0) {
      setError("Enter how much you spent.");
      return;
    }
    try {
      await ensureCsrfCookie();
      const { error: bad } = await apiClient.POST("/api/v1/expenses/", {
        body: {
          business_unit: selectedUnitId,
          category: kind,
          amount_kobo: nairaToKobo(amount),
          expense_date: date,
          note,
        },
      });
      if (bad) {
        setError(errorText(bad, "The expense could not be saved."));
        return;
      }
      setMessage(`Saved ${formatNairaFromKobo(nairaToKobo(amount))}.`);
      setAmount("");
      setNote("");
      await load();
    } catch {
      setError("No connection. Try again in a moment.");
    }
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Expenses</h1>
      </div>

      <section className={tbl.panel}>
        <h2>Add an expense</h2>
        <p className={tbl.muted}>
          Rent, fuel, salaries and other running costs. Leave out the paint you buy to sell: put that
          in with “Add stock”.
        </p>
        <form className={tbl.formRow} onSubmit={save}>
          <div className={tbl.field}>
            <label htmlFor="e-amt">Amount (₦)</label>
            <input
              id="e-amt"
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-cat">What for</label>
            <select id="e-cat" required value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Choose...</option>
              {kinds.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-date">Date</label>
            <input id="e-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-note">Note (optional)</label>
            <input id="e-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button type="submit" className={tbl.primaryBtn}>
            Save expense
          </button>
        </form>
        {message && (
          <p role="status" className={tbl.notice} style={{ marginTop: "1rem" }}>
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
      </section>

      <section className={tbl.panel}>
        <h2>What you have spent</h2>
        {expenses.length === 0 ? (
          <p className={tbl.muted}>Nothing recorded yet.</p>
        ) : (
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>For</th>
                  <th>Note</th>
                  <th className={tbl.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td>{ex.expense_date}</td>
                    <td>{ex.category_name}</td>
                    <td>{ex.note || "—"}</td>
                    <td className={tbl.num}>{formatNairaFromKobo(ex.amount_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > expenses.length && (
          <div className={tbl.footer}>
            <button type="button" className={tbl.secondaryBtn} onClick={() => setPages(pages + 1)}>
              Show more
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
