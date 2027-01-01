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

  test("shift survives a refresh, and a sale the server refuses does not block the next one", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(CASHIER_EMAIL);
    await page.getByLabel("Password").fill(CASHIER_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/pos");
    await page.getByRole("button", { name: /Royal Silk Emulsion/i }).waitFor();

    await page.getByRole("button", { name: "Open Shift" }).click();
    await expect(page.getByText("Shift Open", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Shift Open", { exact: true })).toBeVisible();

    // Queue a sale the server will refuse, ahead of a good one
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const req = indexedDB.open("kbiz_pos_v1");
        req.onsuccess = () => resolve(req.result);
      });
      const unit = await new Promise<string>((resolve) => {
        const req = db.transaction("meta").objectStore("meta").get("bootstrap");
        req.onsuccess = () => resolve(req.result.units[0].id);
      });
      const tx = db.transaction("pending_sales", "readwrite");
      tx.objectStore("pending_sales").put({
        client_uuid: crypto.randomUUID(),
        business_unit: unit,
        order_number: "BAD-000001",
        device_code: "BAD",
        shift_id: null,
        payment_method: "cash",
        discount_kobo: 0,
        subtotal_kobo: 100,
        tax_kobo: 0,
        total_kobo: 100,
        customer_name: "",
        items: [{ variant_id: crypto.randomUUID(), qty: 1, force_wholesale: false }],
        offline_occurred_at: new Date().toISOString(),
        synced: false,
        conflict_count: 0,
        print_count: 0,
      });
      await new Promise((resolve) => (tx.oncomplete = resolve));
    });

    await page.getByRole("button", { name: /Royal Silk Emulsion/i }).click();
    await page.getByRole("button", { name: /Complete Sale/i }).click();
    await expect(page.getByText("Pending sync: 1")).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("BAD-000001");

    // The good sale reached the server, so it is in this shift's cash count
    await page.getByLabel(/Counted Cash/).fill("25000");
    await page.getByRole("button", { name: "Close Shift" }).click();
    await expect(page.getByRole("status")).toContainText("Difference: ₦0.00");
    await expect(page.getByRole("button", { name: "Open Shift" })).toBeVisible();
  });

  test("owner adds a product photo, sees it on the POS, and removes it again", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(OWNER_EMAIL);
    await page.getByLabel("Password").fill(OWNER_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/catalog");
    await page.getByLabel("Find a product").fill("Royal Silk");
    await page.getByRole("button", { name: "Search" }).click();

    // A 2000 x 1000 picture, drawn here so no photo has to live in the repository
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 2000;
      canvas.height = 1000;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#2a7f9e";
      ctx.fillRect(0, 0, 2000, 1000);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.getByLabel(/^(Add|Change) photo of Royal Silk Emulsion/).first().setInputFiles({
      name: "paint.png",
      mimeType: "image/png",
      buffer: Buffer.from(base64, "base64"),
    });
    await expect(page.getByRole("status")).toContainText("Photo saved for Royal Silk Emulsion");

    // The same photo shows on the POS tile
    await page.goto("/pos");
    await page.getByLabel("POS Business Unit").selectOption({ label: "Paint Shop" });
    const picture = page.getByRole("button", { name: /Royal Silk Emulsion/i }).locator("img");
    await expect(picture).toHaveAttribute("src", /\/products\/[0-9a-f]{32}\.webp$/);
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);

    await page.goto("/catalog");
    page.on("dialog", (dialog) => void dialog.accept());
    await page.getByLabel("Remove photo of Royal Silk Emulsion").first().click();
    await expect(page.getByRole("status")).toContainText("Photo removed");
    await expect(page.getByLabel("Add photo of Royal Silk Emulsion").first()).toBeAttached();
  });
});
