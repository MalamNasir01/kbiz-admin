import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import styles from "./AdminTables.module.css";

type StaffUser = components["schemas"]["UserMe"];
type BusinessUnit = components["schemas"]["BusinessUnit"];
type CustomerRow = components["schemas"]["CustomerProfile"];
type RoleEnum = components["schemas"]["RoleEnum"];

export function StaffPage() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";

  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [message, setMessage] = useState("");

  // Create staff form
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<RoleEnum>("cashier");
  const [password, setPassword] = useState("");

  // Assign unit / discount form
  const [targetUserId, setTargetUserId] = useState("");
  const [targetUnitId, setTargetUnitId] = useState("");
  const [maxDiscountPct, setMaxDiscountPct] = useState("5");

  const loadAll = useCallback(async () => {
    const [staffRes, unitsRes, custRes] = await Promise.all([
      apiClient.GET("/api/v1/users/"),
      apiClient.GET("/api/v1/business-units/"),
      apiClient.GET("/api/v1/customers/"),
    ]);
    setStaff(staffRes.data?.results ?? []);
    setUnits(unitsRes.data?.results ?? []);
    setCustomers(custRes.data?.results ?? []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/users/", {
      body: {
        email,
        full_name: fullName,
        phone_e164: phone,
        role,
        password,
        is_active: true,
      },
    });
    if (error) {
      setMessage("Could not create staff user. Ensure email is unique and password is at least 10 characters.");
      return;
    }
    setEmail("");
    setFullName("");
    setPhone("");
    setPassword("");
    setMessage("Staff user created.");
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
        setMessage("Could not update unit assignments.");
        return;
      }
      setMessage("Unit assignment and discount cap updated.");
    } else {
      const { error } = await apiClient.PATCH("/api/v1/users/{id}/discount-limit/", {
        params: { path: { id: targetUserId } },
        body: { business_unit: targetUnitId, max_discount_bps: bps },
      });
      if (error) {
        setMessage("Could not update cashier discount limit.");
        return;
      }
      setMessage("Cashier discount limit updated.");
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
        <h1>Staff &amp; Customers</h1>
      </div>

      {message && (
        <div className={styles.panel}>
          <strong>{message}</strong>
        </div>
      )}

      {isOwner && (
        <section className={styles.panel}>
          <h2>Add Staff Member</h2>
          <form className={styles.formRow} onSubmit={handleCreateStaff}>
            <div className={styles.field}>
              <label htmlFor="st-email">Email</label>
              <input
                id="st-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                <option value="farm_staff">Farm Staff</option>
                <option value="owner">Owner</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="st-pass">Temporary Password (min 10 chars)</label>
              <input
                id="st-pass"
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className={styles.primaryBtn}>
              Create Staff
            </button>
          </form>
        </section>
      )}

      <section className={styles.panel}>
        <h2>{isOwner ? "Assign Business Unit & Cashier Discount Cap" : "Set Cashier Discount Limit"}</h2>
        <form className={styles.formRow} onSubmit={handleAssignUnit}>
          <div className={styles.field}>
            <label htmlFor="as-user">Staff Member</label>
            <select
              id="as-user"
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
            >
              <option value="">Select staff...</option>
              {staff
                .filter((u) => (isOwner ? u.role !== "owner" : u.role === "cashier"))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name || u.email} ({u.role})
                  </option>
                ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="as-unit">Business Unit</label>
            <select
              id="as-unit"
              required
              value={targetUnitId}
              onChange={(e) => setTargetUnitId(e.target.value)}
            >
              <option value="">Select unit...</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="as-disc">Max Cashier Discount (%)</label>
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
            Save Assignment
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>Staff Directory</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Assigned Units &amp; Discount Caps</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name || "—"}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    {u.role === "owner"
                      ? "All business units"
                      : u.unit_memberships.length > 0
                        ? u.unit_memberships
                            .map(
                              (m) =>
                                `${m.business_unit_name} (${((m.max_discount_bps ?? 0) / 100).toFixed(1)}% max disc)`,
                            )
                            .join(", ")
                        : "Unassigned"}
                  </td>
                  <td>{u.is_active ? "Active" : "Inactive"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Customer Directory &amp; Wholesale Eligibility</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>State / Area</th>
                <th>Pricing Tier</th>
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
                    <strong>{c.is_wholesale ? "Wholesale" : "Retail"}</strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleToggleWholesale(c)}
                    >
                      {c.is_wholesale ? "Remove Wholesale" : "Mark Wholesale"}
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
