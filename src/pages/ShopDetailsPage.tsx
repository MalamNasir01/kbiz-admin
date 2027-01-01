import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import { errorText, filledIn, loadEvery } from "../lib/shop";
import tbl from "./AdminTables.module.css";

type Zone = components["schemas"]["DeliveryZone"];

const FIELDS = [
  ["business_name", "Shop name", "text", ""],
  ["whatsapp_number_e164", "WhatsApp number for orders", "tel", "+2348030000000"],
  ["contact_phone", "Phone number", "tel", "+2348030000000"],
  ["contact_email", "Email", "email", ""],
  ["physical_address", "Address", "text", ""],
] as const;
type Key = (typeof FIELDS)[number][0];

/** Only what customers see and need: everything here shows on the website and the receipt. */
export function ShopDetailsPage() {
  const [values, setValues] = useState<Record<Key, string> | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [state, setState] = useState("");
  const [area, setArea] = useState("");
  const [fee, setFee] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [settings, areas] = await Promise.all([
      apiClient.GET("/api/v1/settings/"),
      loadEvery<Zone>((page) =>
        apiClient.GET("/api/v1/delivery-zones/", { params: { query: { page } } }),
      ),
    ]);
    if (!settings.data) throw new Error("no settings");
    const saved = settings.data;
    setValues(Object.fromEntries(FIELDS.map(([key]) => [key, filledIn(saved[key])])) as Record<Key, string>);
    setZones(areas);
  }, []);

  useEffect(() => {
    load().catch(() => setError("Your shop details could not be loaded. Refresh the page."));
  }, [load]);

  async function run(action: () => Promise<{ error?: unknown }>, saved: string) {
    setMessage("");
    setError("");
    try {
      await ensureCsrfCookie();
      const res = await action();
      if (res.error) {
        setError(errorText(res.error, "That could not be saved. Check it and try again."));
        return false;
      }
      setMessage(saved);
      await load();
      return true;
    } catch {
      setError("No connection. Try again in a moment.");
      return false;
    }
  }

  function saveDetails(e: FormEvent) {
    e.preventDefault();
    if (values) void run(() => apiClient.PATCH("/api/v1/settings/", { body: values }), "Shop details saved.");
  }

  async function addZone(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        apiClient.POST("/api/v1/delivery-zones/", {
          body: { state: state.trim(), area_name: area.trim(), fee_kobo: nairaToKobo(fee), is_active: true },
        }),
      `${area} added.`,
    );
    if (ok) {
      setArea("");
      setFee("");
    }
  }

  function changeFee(z: Zone) {
    const next = window.prompt(`New delivery fee for ${z.area_name}, in ₦`, String(z.fee_kobo / 100));
    if (!next?.trim()) return;
    void run(
      () =>
        apiClient.PATCH("/api/v1/delivery-zones/{id}/", {
          params: { path: { id: z.id } },
          body: { fee_kobo: nairaToKobo(next) },
        }),
      `Delivery fee for ${z.area_name} changed.`,
    );
  }

  function toggleZone(z: Zone) {
    void run(
      () =>
        apiClient.PATCH("/api/v1/delivery-zones/{id}/", {
          params: { path: { id: z.id } },
          body: { is_active: !z.is_active },
        }),
      z.is_active ? `You no longer deliver to ${z.area_name}.` : `You deliver to ${z.area_name} again.`,
    );
  }

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Shop details</h1>
      </div>
      {message && (
        <p role="status" className={tbl.notice}>
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className={tbl.error}>
          {error}
        </p>
      )}

      {values && (
        <section className={tbl.panel}>
          <p className={tbl.muted}>Customers see these on the website and on their receipts.</p>
          <form onSubmit={saveDetails}>
            <div className={tbl.two}>
              {FIELDS.map(([key, label, type, example]) => (
                <div key={key} className={tbl.field}>
                  <label htmlFor={`shop-${key}`}>{label}</label>
                  <input
                    id={`shop-${key}`}
                    type={type}
                    placeholder={example}
                    required={key === "business_name"}
                    value={values[key]}
                    onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                  />
                  {key === "whatsapp_number_e164" && !values[key] && (
                    <small>Needed: without it, website orders do not open a chat with you.</small>
                  )}
                </div>
              ))}
            </div>
            <div className={tbl.footer}>
              <button type="submit" className={tbl.primaryBtn}>
                Save details
              </button>
            </div>
          </form>
        </section>
      )}

      <section className={tbl.panel}>
        <h2>Where you deliver</h2>
        <form className={tbl.formRow} onSubmit={addZone}>
          <div className={tbl.field}>
            <label htmlFor="z-state">State</label>
            <input id="z-state" required placeholder="Kaduna" value={state} onChange={(e) => setState(e.target.value)} />
          </div>
          <div className={tbl.field}>
            <label htmlFor="z-area">Area</label>
            <input id="z-area" required placeholder="Barnawa" value={area} onChange={(e) => setArea(e.target.value)} />
          </div>
          <div className={tbl.field}>
            <label htmlFor="z-fee">Delivery fee (₦)</label>
            <input
              id="z-fee"
              required
              inputMode="decimal"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </div>
          <button type="submit" className={tbl.primaryBtn}>
            Add area
          </button>
        </form>
        {zones.length > 0 && (
          <div className={tbl.tableWrap} style={{ marginTop: "1rem" }}>
            <table className={tbl.table}>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td>
                      <strong>{z.area_name}</strong>, {z.state}{" "}
                      {!z.is_active && <span className={tbl.badgeWarn}>Stopped</span>}
                    </td>
                    <td className={tbl.num}>{formatNairaFromKobo(z.fee_kobo)}</td>
                    <td className={tbl.num}>
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        aria-label={`Change fee for ${z.area_name}`}
                        onClick={() => changeFee(z)}
                      >
                        Change fee
                      </button>{" "}
                      <button
                        type="button"
                        className={tbl.secondaryBtn}
                        aria-label={`${z.is_active ? "Stop" : "Start"} delivering to ${z.area_name}`}
                        onClick={() => toggleZone(z)}
                      >
                        {z.is_active ? "Stop" : "Start"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
