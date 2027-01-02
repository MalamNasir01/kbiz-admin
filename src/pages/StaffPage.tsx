import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { errorText } from "../lib/shop";
import styles from "./AdminTables.module.css";

type StaffUser = components["schemas"]["UserMe"];
type CustomerRow = components["schemas"]["CustomerProfile"];
type RoleEnum = components["schemas"]["RoleEnum"];

export function StaffPage() {
  const { user, units, unit: shop } = useAuth();
  const isOwner = user?.role === "owner";

  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [message, setMessage] = useState("");

  // Create staff form
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<RoleEnum>("cashier");
  const [password, setPassword] = useState("");

  // Assign unit / discount form
  const [targetUserId, setTargetUserId] = useState("");
  const [targetUnitId, setTargetUnitId] = useState(shop?.id ?? "");
  const [maxDiscountPct, setMaxDiscountPct] = useState("5");

  const loadAll = useCallback(async () => {
    const [staffRes, custRes] = await Promise.all([
      apiClient.GET("/api/v1/users/"),
      apiClient.GET("/api/v1/customers/"),
    ]);
    setStaff(staffRes.data?.results ?? []);
    setCustomers(custRes.data?.results ?? []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { data: made, error } = await apiClient.POST("/api/v1/users/", {
      body: {
        username,
        full_name: fullName,
        phone_e164: phone,
        role,
        password,
        is_active: true,
      },
    });
    if (error) {
      setMessage(errorText(error, "That could not be saved. The username may already be taken."));
      return;
    }
    let message = `${fullName || username} can now sign in.`;
    // Without a shop, a new cashier would open the POS and find nothing to sell
    if (role !== "owner" && shop) {
      const { error: unassigned } = await apiClient.PUT("/api/v1/users/{id}/units/", {
        params: { path: { id: made.id } },
        body: { memberships: [{ business_unit: shop.id, max_discount_bps: 0 }] },
      });
      message = unassigned
        ? `${fullName || username} is saved. Now choose their shop below, or they cannot sell.`
        : `${fullName || username} can now sign in and work in ${shop.name}.`;
    }
    setUsername("");
    setFullName("");
    setPhone("");
    setPassword("");
    setMessage(message);
    await loadAll();
  }

  async function handleAssignUnit(e: FormEvent) {
    e.preventDefault();
    if (!targetUserId || !targetUnitId) return;
    setMessage("");
    await ensureCsrfCookie();
    const bps = Math.round(Number(maxDiscountPct) * 100);
    const chosen = staff.find((u) => u.id === targetUserId);

    if (isOwner) {
      const existing = chosen?.unit_memberships ?? [];
      const merged = [
        ...existing
          .filter((m) => m.business_unit !== targetUnitId)
          .map((m) => ({
            business_unit: m.business_unit,
            max_discount_bps: m.max_discount_bps ?? 0,
          })),
        { business_unit: targetUnitId, max_discount_bps: bps },
      ];
      const { error } = await apiClient.PUT("/api/v1/users/{id}/units/", {
        params: { path: { id: targetUserId } },
        body: { memberships: merged },
      });
      if (error) {
        setMessage("That could not be saved. Try again.");
        return;
      }
      setMessage("Saved.");
    } else {
      const { error } = await apiClient.PATCH("/api/v1/users/{id}/discount-limit/", {
        params: { path: { id: targetUserId } },
        body: { business_unit: targetUnitId, max_discount_bps: bps },
      });
      if (error) {
        setMessage("That could not be saved. Try again.");
        return;
      }
      setMessage("Saved.");
    }
    await loadAll();
  }

  async function handleToggleWholesale(c: CustomerRow) {
    await ensureCsrfCookie();
    await apiClient.PATCH("/api/v1/customers/{id}/", {
      params: { path: { id: c.id } },
      body: { is_wholesale: !c.is_wholesale },
    });
    await loadAll();
  }

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Staff</h1>
      </div>

      {message && (
        <p role="status" className={styles.notice}>
          {message}
        </p>
      )}

      {isOwner && (
        <section className={styles.panel}>
          <h2>Add Staff Member</h2>
          <form className={styles.formRow} onSubmit={handleCreateStaff}>
            <div className={styles.field}>
              <label htmlFor="st-username">Username to sign in with</label>
              <input
                id="st-username"
                type="text"
                required
                minLength={3}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="storekeeper"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="st-name">Full Name</label>
              <input
                id="st-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="st-phone">Phone (Nigeria)</label>
              <input
                id="st-phone"
                type="text"
                placeholder="0803..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="st-role">Role</label>
              <select
                id="st-role"
                value={role}
                onChange={(e) => setRole(e.target.value as RoleEnum)}
              >
                <option value="manager">Manager</option>
                <option value="cashier">Cashier</option>
                {(shop?.enable_poultry || shop?.enable_crops) && (
                  <option value="farm_staff">Farm staff</option>
                )}
                <option value="owner">Owner</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="st-pass">First password (10 letters or more)</label>
              <input
                id="st-pass"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className={styles.primaryBtn}>
              Add staff
            </button>
          </form>
        </section>
      )}

      <section className={styles.panel}>
        <h2>{isOwner ? "Where they work, and the discount they may give" : "The discount a cashier may give"}</h2>
        <form className={styles.formRow} onSubmit={handleAssignUnit}>
          <div className={styles.field}>
            <label htmlFor="as-user">Who</label>
            <select
              id="as-user"
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
            >
              <option value="">Choose...</option>
              {staff
                .filter((u) => (isOwner ? u.role !== "owner" : u.role === "cashier"))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name || u.username} ({u.role})
                  </option>
                ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="as-unit">Business</label>
            <select
              id="as-unit"
              required
              value={targetUnitId}
              onChange={(e) => setTargetUnitId(e.target.value)}
            >
              <option value="">Choose...</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="as-disc">Largest discount (%)</label>
            <input
              id="as-disc"
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={maxDiscountPct}
              onChange={(e) => setMaxDiscountPct(e.target.value)}
            />
          </div>
          <button type="submit" className={styles.primaryBtn}>
            Save
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>Everyone</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Works in</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name || "—"}</td>
                  <td>{u.username}</td>
                  <td>{u.role.replace("_", " ")}</td>
                  <td>
                    {u.role === "owner"
                      ? "Everywhere"
                      : u.unit_memberships.length > 0
                        ? u.unit_memberships
                            .map(
                              (m) =>
                                `${m.business_unit_name} (${((m.max_discount_bps ?? 0) / 100).toFixed(1)}% discount)`,
                            )
                            .join(", ")
                        : "Nowhere yet"}
                  </td>
                  <td>{u.is_active ? "Can sign in" : "Blocked"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Customers and who gets bulk prices</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>State / Area</th>
                <th>Price</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td>{c.full_name}</td>
                  <td>{c.phone_e164}</td>
                  <td>
                    {c.state} {c.area_landmark ? `/ ${c.area_landmark}` : ""}
                  </td>
                  <td>
                    <strong>{c.is_wholesale ? "Bulk price" : "Normal price"}</strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleToggleWholesale(c)}
                    >
                      {c.is_wholesale ? "Give normal price" : "Give bulk price"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
