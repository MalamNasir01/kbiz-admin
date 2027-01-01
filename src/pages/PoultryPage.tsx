import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { formatNairaFromKobo } from "../lib/money";
import tbl from "./AdminTables.module.css";

type FlockBatch = components["schemas"]["FlockBatchNoCost"];
type FlockSummary = components["schemas"]["FlockSummaryResponse"];

export function PoultryPage() {
  const { user, selectedUnitId } = useAuth();
  const [batches, setBatches] = useState<FlockBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<FlockBatch | null>(null);
  const [summary, setSummary] = useState<FlockSummary | null>(null);
  const [deaths, setDeaths] = useState("0");
  const [goodEggs, setGoodEggs] = useState("0");
  const [brokenEggs, setBrokenEggs] = useState("0");
  const [medNote, setMedNote] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadBatches = useCallback(async () => {
    const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
    const { data } = await apiClient.GET("/api/v1/poultry/batches/", { params: { query } });
    setBatches(data?.results ?? []);
  }, [selectedUnitId]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  async function selectBatch(batch: FlockBatch) {
    setSelectedBatch(batch);
    const { data } = await apiClient.GET("/api/v1/poultry/batches/{id}/summary/", {
      params: { path: { id: batch.id } },
    });
    setSummary(data ?? null);
  }

  async function handleDailyLog(e: FormEvent) {
    e.preventDefault();
    if (!selectedBatch) return;
    setFeedback("");
    await ensureCsrfCookie();
    const today = new Date().toISOString().slice(0, 10);
    const { error } = await apiClient.POST("/api/v1/poultry/batches/{id}/daily-records/", {
      params: { path: { id: selectedBatch.id } },
      body: {
        record_date: today,
        deaths_count: Number.parseInt(deaths, 10) || 0,
        death_cause: "",
        feed_variant: null,
        feed_qty_used: "0",
        egg_variant: selectedBatch.egg_variant ?? null,
        good_eggs_qty: goodEggs || "0",
        broken_eggs_qty: brokenEggs || "0",
        medication_note: medNote,
        medication_cost_kobo: 0,
      },
    });
    if (error) {
      setFeedback("Could not save daily record. Verify egg variant and live bird count.");
      return;
    }
    setDeaths("0");
    setGoodEggs("0");
    setBrokenEggs("0");
    setMedNote("");
    setFeedback("Daily poultry record saved and stock updated.");
    await loadBatches();
    await selectBatch(selectedBatch);
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Poultry — Flocks &amp; Daily Production</h1>
      </div>

      {feedback && (
        <div role="status" className={tbl.panel}>
          {feedback}
        </div>
      )}

      <section className={tbl.panel}>
        <h2>Flock Batches</h2>
        {batches.length === 0 ? (
          <EmptyState picture="/images/admin/empty-flocks.svg">No flock batches recorded yet.</EmptyState>
        ) : (
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Bird Type</th>
                  <th>House</th>
                  <th>Starting</th>
                  <th>Live Birds</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td>{b.batch_code}</td>
                    <td>{b.bird_type}</td>
                    <td>{b.house}</td>
                    <td>{b.starting_count}</td>
                    <td>
                      <strong>{b.live_bird_count}</strong>
                    </td>
                    <td>{b.status}</td>
                    <td>
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        onClick={() => void selectBatch(b)}
                      >
                        Inspect / Log
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedBatch && summary && (
        <section className={tbl.panel}>
          <h2>
            {selectedBatch.batch_code} ({selectedBatch.bird_type})
          </h2>
          <p>
            Live: <strong>{summary.live_bird_count}</strong> · Mortality:{" "}
            <strong>{summary.mortality_rate_pct}%</strong> · Feed Used:{" "}
            <strong>{summary.total_feed_used_qty}</strong> · Good Eggs:{" "}
            <strong>{summary.total_good_eggs}</strong>
            {user?.can_view_costs_and_profit && typeof summary.profit_kobo === "number" && (
              <>
                {" "}
                · Cost: <strong>{formatNairaFromKobo(summary.total_cost_kobo ?? 0)}</strong> ·
                Profit: <strong>{formatNairaFromKobo(summary.profit_kobo)}</strong>
              </>
            )}
          </p>

          <form className={tbl.formRow} onSubmit={handleDailyLog}>
            <div className={tbl.field}>
              <label htmlFor="p-deaths">Deaths</label>
              <input
                id="p-deaths"
                type="number"
                min={0}
                value={deaths}
                onChange={(e) => setDeaths(e.target.value)}
              />
            </div>
            <div className={tbl.field}>
              <label htmlFor="p-good-eggs">Good Eggs / Crates</label>
              <input
                id="p-good-eggs"
                value={goodEggs}
                onChange={(e) => setGoodEggs(e.target.value)}
              />
            </div>
            <div className={tbl.field}>
              <label htmlFor="p-broken">Broken Eggs</label>
              <input
                id="p-broken"
                value={brokenEggs}
                onChange={(e) => setBrokenEggs(e.target.value)}
              />
            </div>
            <div className={tbl.field}>
              <label htmlFor="p-med">Medication / Vaccination Note</label>
              <input
                id="p-med"
                value={medNote}
                onChange={(e) => setMedNote(e.target.value)}
              />
            </div>
            <button type="submit" className={tbl.primaryBtn}>
              Save Daily Record
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
