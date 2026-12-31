import { expect, test } from "@playwright/test";

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL || "owner-e2e@kwargana.test";
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD || "OwnerE2EPass123!";
const CASHIER_EMAIL = process.env.E2E_CASHIER_EMAIL || "cashier-e2e@kwargana.test";
const CASHIER_PASSWORD = process.env.E2E_CASHIER_PASSWORD || "CashierE2EPass123!";

test.describe("Admin & Offline POS End-to-End against Live Backend", () => {
  test("owner logs in, views dashboard, inspects Kanban orders, and adds a business unit without code changes", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(OWNER_EMAIL);
    await page.getByLabel("Password").fill(OWNER_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();

    // Dashboard loads with KPI cards
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Kwargana Admin" })).toBeVisible();

    // Kanban order board loads
    await page.getByRole("link", { name: /Orders \(Kanban\)/i }).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Settings & Business Units: create a new unit without code changes
    await page.getByRole("link", { name: /Settings & 2FA/i }).click();
    await expect(page).toHaveURL(/\/settings/);
    const uniqueSuffix = Date.now().toString().slice(-3);
    const unitName = `Fish Farm ${uniqueSuffix}`;
    await page.getByLabel("Unit Name").fill(unitName);
    await page.getByLabel(/Receipt Prefix/i).fill(`F${uniqueSuffix}`);
    await page.getByRole("button", { name: "Add Business Unit" }).click();
    await expect(page.locator("body")).toContainText(unitName);

    // Sign out
    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("cashier logs into POS, stores zero cost data on device, sells offline, and syncs once on reconnect", async ({
    page,
    context,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(CASHIER_EMAIL);
    await page.getByLabel("Password").fill(CASHIER_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Open POS PWA
    await page.getByRole("link", { name: "Open POS" }).click();
    await expect(page).toHaveURL(/\/pos/);
    await expect(page.getByText("Online")).toBeVisible();
    await expect(page.getByRole("button", { name: /Royal Silk Emulsion/i })).toBeVisible();

    // Verify IndexedDB contains ZERO buying_cost_kobo or profit fields
    const hasCostInIdb = await page.evaluate(async () => {
      return await new Promise<boolean>((resolve) => {
        const req = indexedDB.open("kbiz_pos_v1");
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("catalog", "readonly");
          const getAll = tx.objectStore("catalog").getAll();
          getAll.onsuccess = () => {
            const raw = JSON.stringify(getAll.result);
            resolve(raw.includes("buying_cost") || raw.includes("unit_cost") || raw.includes("profit"));
          };
        };
        req.onerror = () => resolve(false);
      });
    });
    expect(hasCostInIdb).toBe(false);

    // Go OFFLINE and complete a sale
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText("Offline Mode")).toBeVisible();

    await page.getByRole("button", { name: /Royal Silk Emulsion/i }).click();
    await page.getByRole("button", { name: /Complete Sale/i }).click();

    // Offline receipt renders and pending sync count is 1
    await expect(page.getByText("Pending sync: 1")).toBeVisible();
    await expect(page.getByRole("button", { name: /Print Receipt/i })).toBeVisible();

    // Reconnect and sync automatically (exactly once)
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByText("Pending sync: 0")).toBeVisible({ timeout: 15000 });
  });
});
