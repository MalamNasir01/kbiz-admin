import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import styles from "./DashboardHome.module.css";

type BusinessUnit = components["schemas"]["BusinessUnit"];

export function DashboardHome() {
  const { user, selectedUnitId, setSelectedUnitId, logout } = useAuth();
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [name, setName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [sellsOnline, setSellsOnline] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");

  async function loadUnits() {
    const { data } = await apiClient.GET("/api/v1/business-units/");
    setUnits(data?.results ?? []);
  }

  useEffect(() => {
    void loadUnits();
  }, []);

  async function handleAddUnit(e: FormEvent) {
    e.preventDefault();
    setStatusMsg("");
    await ensureCsrfCookie();
    const res = await apiClient.POST("/api/v1/business-units/", {
      body: {
        name,
        receipt_prefix: prefix.toUpperCase(),
        sells_online: sellsOnline,
      },
    });
    if (!res.error) {
      setName("");
      setPrefix("");
      setStatusMsg("Business unit added.");
      await loadUnits();
    } else {
      setStatusMsg("Could not add business unit. Check name and prefix.");
    }
  }

  const visibleUnits =
    selectedUnitId === "all" ? units : units.filter((u) => u.id === selectedUnitId);

  return (
    <div className={styles.layout}>
      <header className={styles.topbar}>
        <div>
          <strong className={styles.brand}>Kwargana Admin</strong>
          <span className={styles.roleBadge}>{user?.role}</span>
        </div>
        <div className={styles.actions}>
          <label htmlFor="unit-switcher" className={styles.srOnly}>
            Filter by business unit
          </label>
          <select
            id="unit-switcher"
            className={styles.select}
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
          >
            {user?.role === "owner" && <option value="all">All businesses</option>}
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <Link to="/pos" className={styles.posLink}>
            Open POS
          </Link>
          <button type="button" className={styles.logoutBtn} onClick={() => void logout()}>
            Sign Out
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <h1>Business Units</h1>
        <div className={styles.grid}>
          {visibleUnits.map((unit) => (
            <article key={unit.id} className={styles.card}>
              <h2>{unit.name}</h2>
              <p className={styles.muted}>Receipt prefix: {unit.receipt_prefix}</p>
              <p className={styles.muted}>
                Storefront: {unit.sells_online ? "Online" : "Counter only"}
              </p>
            </article>
          ))}
        </div>

        {user?.role === "owner" && (
          <section className={styles.formSection}>
            <h2>Add Business Unit</h2>
            <form onSubmit={handleAddUnit} className={styles.inlineForm}>
              <input
                aria-label="Unit name"
                placeholder="e.g. Fishery"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                aria-label="Receipt prefix"
                placeholder="Prefix (e.g. FSH)"
                required
                maxLength={6}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={sellsOnline}
                  onChange={(e) => setSellsOnline(e.target.checked)}
                />
                Sells online
              </label>
              <button type="submit" className={styles.primaryBtn}>
                Create Unit
              </button>
            </form>
            {statusMsg && <p className={styles.muted}>{statusMsg}</p>}
          </section>
        )}
      </main>
    </div>
  );
}
