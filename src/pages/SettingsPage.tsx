import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { useAuth } from "../auth/AuthContext";
import { formatNairaFromKobo, nairaToKobo } from "../lib/money";
import styles from "./AdminTables.module.css";

type BusinessUnit = components["schemas"]["BusinessUnit"];
type SystemSetting = components["schemas"]["SystemSetting"];
type DeliveryZone = components["schemas"]["DeliveryZone"];
type TwoFactorSetup = components["schemas"]["TwoFactorSetupResponse"];

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [setting, setSetting] = useState<SystemSetting | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [message, setMessage] = useState("");

  // New Business Unit form
  const [unitName, setUnitName] = useState("");
  const [unitPrefix, setUnitPrefix] = useState("");
  const [sellsOnline, setSellsOnline] = useState(true);
  const [enablePoultry, setEnablePoultry] = useState(false);
  const [enableCrops, setEnableCrops] = useState(false);

  // Settings form state
  const [businessName, setBusinessName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [physicalAddress, setPhysicalAddress] = useState("");
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRatePct, setTaxRatePct] = useState("0");
  const [taxLabel, setTaxLabel] = useState("VAT");
  const [resExpiryHours, setResExpiryHours] = useState("24");
  const [reportTime, setReportTime] = useState("21:00:00");
  const [reportRecipients, setReportRecipients] = useState("");

  // Delivery Zone form
  const [zoneState, setZoneState] = useState("");
  const [zoneArea, setZoneArea] = useState("");
  const [zoneFeeNaira, setZoneFeeNaira] = useState("");
  const [zoneEta, setZoneEta] = useState("Same day / Next day");

  // 2FA state
  const [twoFaSetup, setTwoFaSetup] = useState<TwoFactorSetup | null>(null);
  const [twoFaCode, setTwoFaCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");

  const loadAll = useCallback(async () => {
    const [uRes, sRes, zRes] = await Promise.all([
      apiClient.GET("/api/v1/business-units/"),
      apiClient.GET("/api/v1/settings/"),
      apiClient.GET("/api/v1/delivery-zones/"),
    ]);
    setUnits(uRes.data?.results ?? []);
    setZones(zRes.data?.results ?? []);
    if (sRes.data) {
      const s = sRes.data;
      setSetting(s);
      setBusinessName(s.business_name ?? "");
      setWhatsappNumber(s.whatsapp_number_e164 ?? "");
      setContactPhone(s.contact_phone ?? "");
      setPhysicalAddress(s.physical_address ?? "");
      setTaxEnabled(Boolean(s.tax_enabled));
      setTaxRatePct(((s.tax_rate_bps ?? 0) / 100).toString());
      setTaxLabel(s.tax_label ?? "VAT");
      setResExpiryHours(String(s.reservation_expiry_hours ?? 24));
      setReportTime(s.daily_report_time ?? "21:00:00");
      const rec = Array.isArray(s.daily_report_recipients) ? s.daily_report_recipients : [];
      setReportRecipients(rec.map(String).join(", "));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateUnit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/business-units/", {
      body: {
        name: unitName,
        receipt_prefix: unitPrefix.toUpperCase(),
        sells_online: sellsOnline,
        enable_poultry: enablePoultry,
        enable_crops: enableCrops,
        is_active: true,
      },
    });
    if (error) {
      setMessage("Could not create business unit. Ensure name and prefix are unique.");
      return;
    }
    setUnitName("");
    setUnitPrefix("");
    setMessage("New business unit added. Reload or switch unit from the top bar.");
    await loadAll();
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const recipients = reportRecipients
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const { error } = await apiClient.PATCH("/api/v1/settings/", {
      body: {
        business_name: businessName,
        whatsapp_number_e164: whatsappNumber,
        contact_phone: contactPhone,
        physical_address: physicalAddress,
        tax_enabled: taxEnabled,
        tax_rate_bps: Math.round(Number(taxRatePct) * 100),
        tax_label: taxLabel,
        reservation_expiry_hours: Number(resExpiryHours),
        daily_report_time: reportTime,
        daily_report_recipients: recipients,
      },
    });
    if (error) {
      setMessage("Could not save settings. Check phone format and numeric fields.");
      return;
    }
    setMessage("System settings saved.");
    await loadAll();
  }

  async function handleAddZone(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/delivery-zones/", {
      body: {
        state: zoneState,
        area_name: zoneArea,
        fee_kobo: nairaToKobo(zoneFeeNaira),
        estimated_delivery: zoneEta,
        is_active: true,
      },
    });
    if (error) {
      setMessage("Could not add delivery zone.");
      return;
    }
    setZoneState("");
    setZoneArea("");
    setZoneFeeNaira("");
    setMessage("Delivery zone added.");
    await loadAll();
  }

  async function handleSetup2FA() {
    setMessage("");
    await ensureCsrfCookie();
    const { data, error } = await apiClient.POST("/api/v1/auth/2fa/setup/");
    if (error || !data) {
      setMessage("Could not initialize 2FA setup.");
      return;
    }
    setTwoFaSetup(data);
  }

  async function handleEnable2FA(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { data, error } = await apiClient.POST("/api/v1/auth/2fa/enable/", {
      body: { code: twoFaCode },
    });
    if (error || !data) {
      setMessage("Invalid 6-digit code. Please check your authenticator app.");
      return;
    }
    setRecoveryCodes(data.recovery_codes);
    setTwoFaSetup(null);
    setTwoFaCode("");
    setMessage("Two-factor authentication is now enabled. Store your recovery codes safely.");
    await refreshUser();
  }

  async function handleDisable2FA(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await ensureCsrfCookie();
    const { error } = await apiClient.POST("/api/v1/auth/2fa/disable/", {
      body: { password: disablePassword, code: disableCode },
    });
    if (error) {
      setMessage("Could not disable 2FA. Check your password and code.");
      return;
    }
    setDisablePassword("");
    setDisableCode("");
    setMessage("Two-factor authentication disabled.");
    await refreshUser();
  }

  return (
    <div>
      <div className={styles.headerRow}>
        <h1>Business Units &amp; Settings</h1>
      </div>

      {message && (
        <div className={styles.panel}>
          <strong>{message}</strong>
        </div>
      )}

      <section className={styles.panel}>
        <h2>Add New Business Unit (No Code Change Required)</h2>
        <form className={styles.formRow} onSubmit={handleCreateUnit}>
          <div className={styles.field}>
            <label htmlFor="bu-name">Unit Name</label>
            <input
              id="bu-name"
              type="text"
              required
              placeholder="e.g. Fish Farm or Hardware Store"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="bu-prefix">Receipt Prefix (2-6 letters)</label>
            <input
              id="bu-prefix"
              type="text"
              required
              maxLength={6}
              placeholder="e.g. FSH"
              value={unitPrefix}
              onChange={(e) => setUnitPrefix(e.target.value)}
            />
          </div>
          <label>
            <input
              type="checkbox"
              checked={sellsOnline}
              onChange={(e) => setSellsOnline(e.target.checked)}
            />{" "}
            Sells online
          </label>
          <label>
            <input
              type="checkbox"
              checked={enablePoultry}
              onChange={(e) => setEnablePoultry(e.target.checked)}
            />{" "}
            Poultry module
          </label>
          <label>
            <input
              type="checkbox"
              checked={enableCrops}
              onChange={(e) => setEnableCrops(e.target.checked)}
            />{" "}
            Crops module
          </label>
          <button type="submit" className={styles.primaryBtn}>
            Add Business Unit
          </button>
        </form>

        <div className={styles.tableWrap} style={{ marginTop: "1rem" }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Online Store</th>
                <th>Poultry</th>
                <th>Crops</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.receipt_prefix}</td>
                  <td>{u.sells_online ? "Yes" : "No"}</td>
                  <td>{u.enable_poultry ? "Enabled" : "Off"}</td>
                  <td>{u.enable_crops ? "Enabled" : "Off"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {setting && (
        <section className={styles.panel}>
          <h2>Enterprise, Tax, WhatsApp &amp; Daily Report Settings</h2>
          <form className={styles.formRow} onSubmit={handleSaveSettings}>
            <div className={styles.field}>
              <label htmlFor="set-name">Business Name</label>
              <input
                id="set-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-wa">WhatsApp Order Phone (+234...)</label>
              <input
                id="set-wa"
                type="text"
                placeholder="+234803..."
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-phone">Contact Phone</label>
              <input
                id="set-phone"
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-addr">Shop Address</label>
              <input
                id="set-addr"
                type="text"
                value={physicalAddress}
                onChange={(e) => setPhysicalAddress(e.target.value)}
              />
            </div>
            <label>
              <input
                type="checkbox"
                checked={taxEnabled}
                onChange={(e) => setTaxEnabled(e.target.checked)}
              />{" "}
              Enable Tax (off by default)
            </label>
            <div className={styles.field}>
              <label htmlFor="set-tax-rate">Tax Rate (%)</label>
              <input
                id="set-tax-rate"
                type="number"
                min="0"
                max="100"
                step="0.25"
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-tax-label">Tax Label</label>
              <input
                id="set-tax-label"
                type="text"
                value={taxLabel}
                onChange={(e) => setTaxLabel(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-exp">Reservation Expiry (hours)</label>
              <input
                id="set-exp"
                type="number"
                min="1"
                max="168"
                value={resExpiryHours}
                onChange={(e) => setResExpiryHours(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-rt">Daily Report Cut-off (WAT, HH:MM:SS)</label>
              <input
                id="set-rt"
                type="text"
                value={reportTime}
                onChange={(e) => setReportTime(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="set-rec">Daily Report Emails (comma-separated)</label>
              <input
                id="set-rec"
                type="text"
                placeholder="owner@kwargana.com"
                value={reportRecipients}
                onChange={(e) => setReportRecipients(e.target.value)}
              />
            </div>
            <button type="submit" className={styles.primaryBtn}>
              Save Settings
            </button>
          </form>
        </section>
      )}

      <section className={styles.panel}>
        <h2>Delivery Areas &amp; Fees</h2>
        <form className={styles.formRow} onSubmit={handleAddZone}>
          <div className={styles.field}>
            <label htmlFor="dz-state">State</label>
            <input
              id="dz-state"
              type="text"
              required
              placeholder="e.g. Kaduna"
              value={zoneState}
              onChange={(e) => setZoneState(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="dz-area">Area / Landmark</label>
            <input
              id="dz-area"
              type="text"
              required
              placeholder="e.g. Barnawa"
              value={zoneArea}
              onChange={(e) => setZoneArea(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="dz-fee">Fee (₦)</label>
            <input
              id="dz-fee"
              type="text"
              required
              placeholder="2500"
              value={zoneFeeNaira}
              onChange={(e) => setZoneFeeNaira(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="dz-eta">Estimated Time</label>
            <input
              id="dz-eta"
              type="text"
              value={zoneEta}
              onChange={(e) => setZoneEta(e.target.value)}
            />
          </div>
          <button type="submit" className={styles.primaryBtn}>
            Add Delivery Zone
          </button>
        </form>

        <div className={styles.tableWrap} style={{ marginTop: "1rem" }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>State</th>
                <th>Area</th>
                <th>Fee</th>
                <th>Estimate</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id}>
                  <td>{z.state}</td>
                  <td>{z.area_name}</td>
                  <td>{formatNairaFromKobo(z.fee_kobo)}</td>
                  <td>{z.estimated_delivery}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Owner Two-Factor Authentication (TOTP 2FA)</h2>
        <p className={styles.muted}>
          Status: <strong>{user?.is_2fa_enabled ? "Enabled" : "Not enabled"}</strong>
        </p>

        {!user?.is_2fa_enabled && !twoFaSetup && (
          <button type="button" className={styles.primaryBtn} onClick={() => void handleSetup2FA()}>
            Set Up Authenticator App (2FA)
          </button>
        )}

        {twoFaSetup && (
          <div style={{ marginTop: "1rem" }}>
            <p>Scan this QR code with Google Authenticator or Authy, then enter the 6-digit code:</p>
            <img
              src={twoFaSetup.qr_code_data_uri}
              alt="TOTP 2FA QR Code"
              style={{ width: 180, height: 180, display: "block", margin: "0.5rem 0" }}
            />
            <p className={styles.muted}>Manual secret: <code>{twoFaSetup.secret}</code></p>
            <form className={styles.formRow} onSubmit={handleEnable2FA}>
              <div className={styles.field}>
                <label htmlFor="tfa-code">Verification Code</label>
                <input
                  id="tfa-code"
                  type="text"
                  required
                  placeholder="123456"
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                />
              </div>
              <button type="submit" className={styles.primaryBtn}>
                Verify &amp; Enable 2FA
              </button>
            </form>
          </div>
        )}

        {recoveryCodes.length > 0 && (
          <div style={{ marginTop: "1rem" }}>
            <strong>Save these single-use recovery codes securely (shown once):</strong>
            <pre>{recoveryCodes.join("\n")}</pre>
          </div>
        )}

        {user?.is_2fa_enabled && (
          <form className={styles.formRow} style={{ marginTop: "1rem" }} onSubmit={handleDisable2FA}>
            <div className={styles.field}>
              <label htmlFor="dis-pass">Current Password</label>
              <input
                id="dis-pass"
                type="password"
                required
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="dis-code">2FA or Recovery Code</label>
              <input
                id="dis-code"
                type="text"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
              />
            </div>
            <button type="submit" className={styles.secondaryBtn}>
              Disable 2FA
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
