import { useCallback, useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { formatNairaFromKobo } from "../lib/money";
import tbl from "./AdminTables.module.css";

type CycleRow = components["schemas"]["PlantingCycle"];
type CycleSummary = components["schemas"]["CycleSummaryResponse"];

export function CropsPage() {
  const { user, selectedUnitId } = useAuth();
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [summary, setSummary] = useState<CycleSummary | null>(null);

  const loadCycles = useCallback(async () => {
    const query = selectedUnitId !== "all" ? { business_unit: selectedUnitId } : {};
    const { data } = await apiClient.GET("/api/v1/crops/cycles/", { params: { query } });
    setCycles(data?.results ?? []);
  }, [selectedUnitId]);

  useEffect(() => {
    void loadCycles();
  }, [loadCycles]);

  async function inspectCycle(id: string) {
    const { data } = await apiClient.GET("/api/v1/crops/cycles/{id}/summary/", {
      params: { path: { id } },
    });
    setSummary(data ?? null);
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Crop Farm — Fields &amp; Planting Cycles</h1>
      </div>

      <section className={tbl.panel}>
        <h2>Planting Cycles</h2>
        {cycles.length === 0 ? (
          <EmptyState picture="/images/admin/empty-crops.svg">No planting cycles recorded yet.</EmptyState>
        ) : (
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>Cycle</th>
                  <th>Crop</th>
                  <th>Area</th>
                  <th>Planted</th>
                  <th>Expected Harvest</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {cycles.map((c) => (
                  <tr key={c.id}>
                    <td>{c.cycle_code}</td>
                    <td>{c.crop_name}</td>
                    <td>{c.area_planted}</td>
                    <td>{c.planting_date}</td>
                    <td>{c.expected_harvest_date}</td>
                    <td>{c.status}</td>
                    <td>
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        onClick={() => void inspectCycle(c.id)}
                      >
                        Summary
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {summary && (
        <section className={tbl.panel}>
          <h2>
            {summary.cycle_code} — {summary.crop_name}
          </h2>
          <p>
            Harvested: <strong>{summary.total_harvested_qty}</strong> · Losses:{" "}
            <strong>{summary.total_loss_qty}</strong> · Yield / Area:{" "}
            <strong>{summary.yield_per_area}</strong>
            {user?.can_view_costs_and_profit && typeof summary.profit_kobo === "number" && (
              <>
                {" "}
                · Total Cost: <strong>{formatNairaFromKobo(summary.total_cost_kobo ?? 0)}</strong> ·
                Profit: <strong>{formatNairaFromKobo(summary.profit_kobo)}</strong>
              </>
            )}
          </p>
        </section>
      )}
    </div>
  );
}
