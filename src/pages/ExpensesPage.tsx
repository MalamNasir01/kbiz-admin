import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import tbl from "./AdminTables.module.css";

type ExpenseRow = components["schemas"]["Expense"];
type CategoryRow = components["schemas"]["ExpenseCategory"];
type UnitRow = components["schemas"]["BusinessUnit"];

export function ExpensesPage() {
  const { selectedUnitId } = useAuth();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [unitId, setUnitId] = useState("");
  const [catId, setCatId] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
    const [expRes, catRes, unitRes] = await Promise.all([
      apiClient.GET("/api/v1/expenses/", { params: { query } }),
      apiClient.GET("/api/v1/expense-categories/"),
      apiClient.GET("/api/v1/business-units/"),
    ]);
    setExpenses(expRes.data?.results ?? []);
    setCategories(catRes.data?.results ?? []);
    const uList = unitRes.data?.results ?? [];
    setUnits(uList);
    setUnitId((prev) => prev || (selectedUnitId !== "all" ? selectedUnitId : uList[0]?.id ?? ""));
  }, [selectedUnitId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/expenses/", {
      body: {
        business_unit: unitId,
        category: catId,
        amount_kobo: nairaToKobo(amountInput),
        expense_date: expenseDate,
        note,
      },
    });
    if (error) {
      setMsg("Could not record expense.");
      return;
    }
    setAmountInput("");
    setNote("");
    setMsg("Operating expense recorded.");
    await loadData();
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Operating Expenses</h1>
      </div>

      <section className={tbl.panel}>
        <h2>Record Expense</h2>
        <p className={tbl.muted}>
          Log overhead costs here (rent, generator fuel, salaries). Do not log stock purchases or
          farm feed/inputs — those are tracked automatically through inventory and COGS.
        </p>
        <form className={tbl.formRow} onSubmit={handleCreate}>
          <div className={tbl.field}>
            <label htmlFor="e-unit">Business Unit</label>
            <select id="e-unit" required value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-cat">Category</label>
            <select id="e-cat" required value={catId} onChange={(e) => setCatId(e.target.value)}>
              <option value="">Select category...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-amt">Amount (₦)</label>
            <input
              id="e-amt"
              required
              placeholder="e.g. 5000"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-date">Date</label>
            <input
              id="e-date"
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="e-note">Note</label>
            <input id="e-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button type="submit" className={tbl.primaryBtn}>
            Save Expense
          </button>
        </form>
        {msg && <p className={tbl.muted}>{msg}</p>}
      </section>

      <section className={tbl.panel}>
        <h2>Recorded Expenses</h2>
        <div className={tbl.tableWrap}>
          <table className={tbl.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Unit</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td>{ex.expense_date}</td>
                  <td>{ex.business_unit_name}</td>
                  <td>{ex.category_name}</td>
                  <td>{formatNairaFromKobo(ex.amount_kobo)}</td>
                  <td>{ex.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
