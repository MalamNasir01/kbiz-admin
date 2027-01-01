import { useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import tbl from "../pages/AdminTables.module.css";

type Preview = components["schemas"]["CsvImportPreviewResponse"];

/** For many items at once. Tucked away, because adding one by one is the normal way. */
export function CsvTools({
  unitId,
  onImported,
}: {
  unitId: string;
  onImported: (message: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");

  async function check(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { data } = await apiClient.POST("/api/v1/catalog/import/preview/", { body: { csv_text: text } });
    setPreview(data ?? null);
    if (!data) setMessage("The list could not be read.");
  }

  async function save() {
    await ensureCsrfCookie();
    const { data } = await apiClient.POST("/api/v1/catalog/import/commit/", { body: { csv_text: text } });
    if (!data) {
      setMessage("The list could not be saved. Check it again.");
      return;
    }
    setPreview(null);
    setText("");
    await onImported(`${data.created_count} added and ${data.updated_count} updated.`);
  }

  return (
    <details className={tbl.panel}>
      <summary>Add or change many at once with a spreadsheet</summary>
      <p className={tbl.muted}>
        Download your list, change it in Excel, save it as CSV, then paste it below. Prices in the
        spreadsheet are in kobo: ₦1,000 is 100000.
      </p>
      <a
        className={tbl.secondaryBtn}
        href={`/api/v1/catalog/export/?business_unit=${encodeURIComponent(unitId)}`}
        download
      >
        Download the list
      </a>
      <form className={tbl.stack} style={{ marginTop: "1rem" }} onSubmit={check}>
        <div className={tbl.field}>
          <label htmlFor="csv-input">Paste the changed list, including its first line</label>
          <textarea
            id="csv-input"
            rows={5}
            required
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPreview(null);
            }}
          />
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button type="submit" className={tbl.secondaryBtn}>
            Check it
          </button>
          {preview && preview.error_count === 0 && (
            <button type="button" className={tbl.primaryBtn} onClick={() => void save()}>
              Save {preview.valid_count} rows
            </button>
          )}
        </div>
      </form>
      {message && <p role="alert">{message}</p>}
      {preview && preview.error_count > 0 && (
        <ul>
          {preview.rows
            .filter((r) => r.status !== "valid")
            .map((r) => (
              <li key={r.row_number}>
                Row {r.row_number}: {r.row_errors.join(" ")}
              </li>
            ))}
        </ul>
      )}
    </details>
  );
}
