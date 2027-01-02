import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { actionWords, describeChange, THING_WORDS } from "../lib/activityWords";
import { shopToday } from "../lib/period";
import { errorText } from "../lib/shop";
import tbl from "./AdminTables.module.css";

type AuditRow = components["schemas"]["AuditLog"];
type Person = components["schemas"]["UserMe"];

const EVERYTHING = { entity_type: "", actor: "", date_from: "", date_to: "" };

export function AuditLogPage() {
  const { units } = useAuth();
  const [filters, setFilters] = useState(EVERYTHING);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const asked = useRef(0);

  const load = useCallback(async (wanted: typeof EVERYTHING, number: number) => {
    const turn = ++asked.current; // Only the newest answer may be shown
    setError("");
    const chosen = Object.fromEntries(Object.entries(wanted).filter(([, value]) => value));
    try {
      const { data, error: bad } = await apiClient.GET("/api/v1/audit-logs/", {
        params: { query: { ...chosen, page: number, page_size: 50 } },
      });
      if (turn !== asked.current) return;
      if (!data) {
        setError(errorText(bad, "The audit log could not be loaded. Try again."));
        return;
      }
      setTotal(data.count);
      setPage(number);
      // Something recorded meanwhile moves every row down by one, so skip any already shown
      setRows((old) =>
        number === 1
          ? data.results
          : [...old, ...data.results.filter((r) => !old.some((o) => o.id === r.id))],
      );
    } catch {
      if (turn === asked.current) setError("No connection. Try again in a moment.");
    }
  }, []);

  useEffect(() => {
    void load(filters, 1);
  }, [filters, load]);

  useEffect(() => {
    void apiClient
      .GET("/api/v1/users/")
      .then(({ data }) => setPeople(data?.results ?? []))
      .catch(() => {});
  }, []);

  const today = shopToday();
  const set = (change: Partial<typeof EVERYTHING>) => setFilters((old) => ({ ...old, ...change }));

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Audit log</h1>
      </div>
      <section className={tbl.panel}>
        <p className={tbl.muted} style={{ marginTop: 0 }}>
          Every important change, who made it and when. Nobody can edit or delete these records.
        </p>
        <div className={tbl.formRow}>
          <div className={tbl.field}>
            <label htmlFor="audit-what">About</label>
            <select
              id="audit-what"
              value={filters.entity_type}
              onChange={(e) => set({ entity_type: e.target.value })}
            >
              <option value="">Everything</option>
              {Object.entries(THING_WORDS).map(([key, words]) => (
                <option key={key} value={key}>
                  {words}
                </option>
              ))}
            </select>
          </div>
          <div className={tbl.field}>
            <label htmlFor="audit-who">Who</label>
            <select id="audit-who" value={filters.actor} onChange={(e) => set({ actor: e.target.value })}>
              <option value="">Everyone</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name || p.username}
                </option>
              ))}
            </select>
          </div>
          <div className={tbl.field}>
            <label htmlFor="audit-from">From</label>
            <input
              id="audit-from"
              type="date"
              value={filters.date_from}
              max={filters.date_to || today}
              onChange={(e) => set({ date_from: e.target.value })}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="audit-to">To</label>
            <input
              id="audit-to"
              type="date"
              value={filters.date_to}
              min={filters.date_from || undefined}
              max={today}
              onChange={(e) => set({ date_to: e.target.value })}
            />
          </div>
          {Object.values(filters).some(Boolean) && (
            <button type="button" className={tbl.secondaryBtn} onClick={() => setFilters(EVERYTHING)}>
              Show everything
            </button>
          )}
        </div>
      </section>

      <section className={tbl.panel}>
        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
        {total !== null && (
          <p className={tbl.muted} style={{ marginTop: 0 }}>
            {total === 0
              ? "Nothing was recorded for this choice."
              : `Showing ${rows.length} of ${total.toLocaleString("en-NG")}, newest first.`}
          </p>
        )}
        {rows.length > 0 && (
          <div className={tbl.tableWrap}>
            <table className={tbl.table}>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What happened</th>
                  <th>Details</th>
                  <th>Business</th>
                  <th>From address</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {new Date(row.created_at).toLocaleString("en-NG", {
                        timeZone: "Africa/Lagos",
                        dateStyle: "medium",
                        timeStyle: "medium",
                      })}
                    </td>
                    <td>
                      {row.actor_name || row.actor_email || "Automatic"}
                      <div className={tbl.muted}>{row.actor_role?.replaceAll("_", " ")}</div>
                    </td>
                    <td>
                      <strong>{actionWords(row.action)}</strong>
                    </td>
                    <td>
                      {describeChange(row.before_data, row.after_data).map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </td>
                    <td>{units.find((u) => u.id === row.business_unit_id)?.name ?? "—"}</td>
                    <td>{row.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total !== null && rows.length < total && (
          <div className={tbl.footer}>
            <button type="button" className={tbl.secondaryBtn} onClick={() => void load(filters, page + 1)}>
              Show more
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
