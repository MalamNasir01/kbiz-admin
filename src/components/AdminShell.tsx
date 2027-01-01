import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { isPaintShop } from "../lib/shop";
import styles from "./AdminShell.module.css";

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, units, unit, selectedUnitId, setSelectedUnitId, logout } = useAuth();
  const owner = user?.role === "owner";
  const canManage = owner || user?.role === "manager";

  const links: [string, string, boolean | undefined][] = [
    ["/", "Dashboard", true],
    ["/products", isPaintShop(unit) ? "Paints" : "Products", true],
    ["/stock", "Stock", true],
    ["/orders", "Orders", canManage],
    ["/poultry", "Flocks", unit?.enable_poultry],
    ["/crops", "Crops", unit?.enable_crops],
    ["/expenses", "Expenses", canManage],
    ["/reports", "Reports", canManage],
    ["/staff", "Staff", canManage],
    ["/shop", "Shop details", owner],
    ["/audit", "Activity", owner],
  ];

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand}>
          <img src="/images/brand/app-icon.svg" alt="" width={36} height={36} />
          Kwargana Admin
        </Link>

        <div className={styles.actions}>
          {units.length > 1 && (
            <label className={styles.business}>
              <span>Business</span>
              <select
                className={styles.select}
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Link to="/pos" className={styles.posLink}>
            Open POS
          </Link>
          <button type="button" className={styles.logoutBtn} onClick={() => void logout()}>
            Sign Out
          </button>
        </div>
      </header>

      <nav className={styles.sidebar} aria-label="Admin sections">
        {links
          .filter(([, , show]) => show)
          .map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
            >
              {label}
            </NavLink>
          ))}
      </nav>

      {/* A new key clears forms and lists left over from the business before */}
      <main key={selectedUnitId} className={styles.content}>
        {children}
      </main>
    </div>
  );
}
