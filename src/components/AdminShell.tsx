import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { apiClient } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import styles from "./AdminShell.module.css";

type BusinessUnit = components["schemas"]["BusinessUnit"];

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, selectedUnitId, setSelectedUnitId, logout } = useAuth();
  const [units, setUnits] = useState<BusinessUnit[]>([]);

  useEffect(() => {
    void apiClient.GET("/api/v1/business-units/").then(({ data }) => {
      setUnits(data?.results ?? []);
    });
  }, []);

  const canManage = user?.role === "owner" || user?.role === "manager";
  const canFarm =
    user?.role === "owner" || user?.role === "manager" || user?.role === "farm_staff";

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brandGroup}>
          <Link to="/" className={styles.brand}>
            <img src="/images/brand/app-icon.svg" alt="" width={36} height={36} />
            Kwargana Admin
          </Link>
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

      <nav className={styles.sidebar} aria-label="Admin sections">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/catalog"
          className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
        >
          Catalog &amp; CSV
        </NavLink>
        <NavLink
          to="/inventory"
          className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
        >
          Inventory &amp; Ledger
        </NavLink>
        {canManage && (
          <>
            <NavLink
              to="/orders"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Orders (Kanban)
            </NavLink>
            <NavLink
              to="/purchasing"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Purchasing
            </NavLink>
            <NavLink
              to="/expenses"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Expenses
            </NavLink>
            <NavLink
              to="/reports"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Reports &amp; Daily PDF
            </NavLink>
            <NavLink
              to="/staff"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Staff &amp; Customers
            </NavLink>
          </>
        )}
        {user?.role === "owner" && (
          <>
            <NavLink
              to="/settings"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Settings &amp; 2FA
            </NavLink>
            <NavLink
              to="/audit"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Audit Log
            </NavLink>
          </>
        )}
        {canFarm && (
          <>
            <NavLink
              to="/poultry"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Poultry
            </NavLink>
            <NavLink
              to="/crops"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              Crop Farm
            </NavLink>
          </>
        )}
      </nav>

      <main className={styles.content}>{children}</main>
    </div>
  );
}
