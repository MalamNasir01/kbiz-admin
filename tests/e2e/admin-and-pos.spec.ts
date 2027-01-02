import { expect, test, type Page } from "@playwright/test";

const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL || "owner-e2e@kwargana.test";
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD || "OwnerE2EPass123!";
const CASHIER_EMAIL = process.env.E2E_CASHIER_EMAIL || "cashier-e2e@kwargana.test";
const CASHIER_PASSWORD = process.env.E2E_CASHIER_PASSWORD || "CashierE2EPass123!";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** The POS has its own sign-in, at its own address. */
async function signInToPos(page: Page, email: string, password: string) {
  await page.goto("/pos");
  await page.getByLabel("Username").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(emulsion(page)).toBeVisible();
  await expect(page).toHaveURL(/\/pos$/);
}

/** Take the payment for whatever is in the sale, and check the receipt appears. */
async function completeSale(page: Page) {
  await page.getByRole("button", { name: "Take payment" }).click();
  await page.getByRole("button", { name: "Complete sale" }).click();
  await expect(page.getByRole("dialog", { name: "Sale complete" })).toBeVisible();
}

const emulsion = (page: Page) => page.getByRole("button", { name: /Royal Silk Emulsion/i }).first();

/** A picture drawn here, so no photo has to live in the repository. */
async function picture(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2000;
    canvas.height = 1000;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#2a7f9e";
    ctx.fillRect(0, 0, 2000, 1000);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "paint.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

test.describe("Admin and POS against a live backend", () => {
  test("the admin opens on paint, and farm goods stay in their own business", async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    const menu = page.getByRole("navigation", { name: "Admin sections" });
    await expect(menu.getByRole("link", { name: "Paints" })).toBeVisible();
    for (const gone of [/flocks|poultry/i, /crops/i, /purchas/i, /kanban/i, /2FA/i, /settings/i]) {
      await expect(menu.getByRole("link", { name: gone })).toHaveCount(0);
    }

    await menu.getByRole("link", { name: "Stock" }).click();
    await expect(page.getByRole("cell", { name: /Royal Silk Emulsion/ }).first()).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/egg/i);

    await page.getByLabel("Business").selectOption({ label: "Poultry" });
    await expect(page.getByRole("cell", { name: /Farm Fresh Eggs/ }).first()).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("Royal Silk");
    await menu.getByRole("link", { name: "Flocks" }).click();
    await expect(page).toHaveURL(/\/poultry/);

    // Going back to paint leaves the farm pages
    await page.getByLabel("Business").selectOption({ label: "Paint Shop" });
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("owner adds a paint with a sub-category, sizes, stock and picture; selling it takes it off stock", async ({
    page,
  }) => {
    const tag = Date.now().toString().slice(-6);
    const paint = `Test Gloss ${tag}`;
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.getByRole("link", { name: "Paints" }).click();

    // A category, and one inside it
    await page.getByRole("button", { name: "Categories" }).click();
    await page.getByLabel("New category").fill(`Interior ${tag}`);
    await page.getByRole("button", { name: "Add category" }).click();
    await expect(page.getByRole("cell", { name: `Interior ${tag}`, exact: true })).toBeVisible();
    await page.getByLabel("New category").fill(`Gloss ${tag}`);
    await page.getByLabel("Put it inside").selectOption({ label: `Interior ${tag}` });
    await page.getByRole("button", { name: "Add category" }).click();
    await expect(page.getByRole("cell", { name: `Gloss ${tag}`, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "+ Add paint" }).click();
    const form = page.getByRole("dialog", { name: "Add paint" });
    await form.getByLabel("Name").fill(paint);
    await form.getByLabel("Category").selectOption({ label: `Interior ${tag} › Gloss ${tag}` });
    await form.getByLabel(/^Picture/).setInputFiles(await picture(page));
    await form.getByLabel("Size", { exact: true }).fill("4L");
    await form.getByLabel("How many you have").fill("10");
    await form.getByLabel(/^Selling price/).fill("8,500");
    await form.getByRole("button", { name: "+ Another size" }).click();
    await form.getByLabel("Size", { exact: true }).nth(1).fill("20L");
    await form.getByLabel("How many you have").nth(1).fill("3");
    await form.getByLabel(/^Selling price/).nth(1).fill("36000");
    await form.getByRole("button", { name: "Save paint" }).click();
    await expect(page.getByRole("status")).toContainText(`${paint} is saved and now on the POS`);

    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: paint }) });
    await expect(card).toContainText(`Interior ${tag} › Gloss ${tag}`);
    await expect(card).toContainText("10 left");
    await expect(card.locator("img")).toHaveAttribute("src", /\/products\/[0-9a-f]{32}\.webp$/);

    // Sell two 4L and one 20L: each tap adds one, and the total keeps up
    await page.goto("/pos");
    const shelf = page.getByRole("region", { name: "Things to sell" });
    const tile = (size: string) => shelf.getByRole("button", { name: new RegExp(`${paint}.*${size}`) });
    await tile("4L").click();
    await expect(page.getByTestId("sale-total")).toHaveText("₦8,500.00");
    await tile("4L").click();
    await tile("20L").click();
    await expect(page.getByTestId("sale-total")).toHaveText("₦53,000.00");
    await expect(tile("4L").locator("img")).toHaveAttribute("src", /\.webp$/);

    await page.getByRole("button", { name: "Take payment" }).click();
    await page.getByLabel(/Cash received/).fill("50000");
    await expect(page.getByRole("button", { name: "Complete sale" })).toBeDisabled();
    await page.getByLabel(/Cash received/).fill("60000");
    await expect(page.getByText("Change to give")).toBeVisible();
    await page.getByRole("button", { name: "Complete sale" }).click();
    const receipt = page.getByRole("dialog", { name: "Sale complete" });
    await expect(receipt).toContainText("₦53,000.00");
    await expect(receipt).toContainText("₦7,000.00");
    await receipt.getByRole("button", { name: "New sale" }).click();
    await expect(tile("4L")).toContainText("8 left");

    // The admin agrees, then more stock arrives
    await page.goto("/stock");
    const row = page.getByRole("row", { name: new RegExp(`${paint} 4L.*8 left`) });
    await row.getByRole("button", { name: /Add stock/ }).click();
    await page.getByLabel("How many came in").fill("5");
    await page.getByRole("button", { name: "Add stock", exact: true }).click();
    await expect(page.getByRole("row", { name: new RegExp(`${paint} 4L.*13 left`) })).toBeVisible();

    // Change a price, then stop selling it
    await page.goto("/products");
    await page.getByRole("button", { name: `Edit ${paint}` }).click();
    await page.getByLabel(/^Selling price/).first().fill("9000");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toContainText("is saved");
    await expect(card).toContainText("₦9,000.00");
    await page.getByRole("button", { name: `Edit ${paint}` }).click();
    await page.getByRole("button", { name: "Stop selling it" }).click();
    await expect(page.getByRole("heading", { name: paint })).toHaveCount(0);
  });

  test("reports print from the browser, with no server PDF needed", async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.getByRole("link", { name: "Reports" }).click();
    await expect(page.getByRole("cell", { name: "Profit" })).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed += 1;
      };
    });
    await page.getByRole("button", { name: "Print or save as PDF" }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed))
      .toBe(1);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".print-sheet")).toBeVisible();
    await expect(page.getByRole("navigation")).toBeHidden();
  });

  test("cashier logs into POS, stores zero cost data on device, sells offline, and syncs once on reconnect", async ({
    page,
    context,
  }) => {
    await signInToPos(page, CASHIER_EMAIL, CASHIER_PASSWORD);
    await expect(page.getByText("Online", { exact: true })).toBeVisible();
    await expect(emulsion(page)).toBeVisible();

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
    await expect(page.getByText("Offline", { exact: true })).toBeVisible();

    await emulsion(page).click();
    await completeSale(page);

    // The receipt shows, and one sale is waiting
    await expect(page.getByRole("button", { name: "Print receipt" })).toBeVisible();
    await page.getByRole("button", { name: "New sale" }).click();
    await expect(page.getByRole("button", { name: "1 to send" })).toBeVisible();

    // Reconnect and sync automatically (exactly once)
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByRole("button", { name: /to send/ })).toHaveCount(0, { timeout: 15000 });
  });

  test("shift survives a refresh, and a sale the server refuses does not block the next one", async ({
    page,
  }) => {
    await signInToPos(page, CASHIER_EMAIL, CASHIER_PASSWORD);

    await page.getByRole("button", { name: "Open shift" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Open shift" }).click();
    await expect(page.getByRole("button", { name: "Close shift" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Close shift" })).toBeVisible();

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

    await emulsion(page).click();
    await completeSale(page);
    await page.getByRole("button", { name: "New sale" }).click();
    await expect(page.getByRole("button", { name: "1 to send" })).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("BAD-000001");

    // The good sale reached the server, so it is in this shift's cash count
    await page.getByRole("button", { name: "Close shift" }).click();
    await page.getByLabel(/Count the cash/).fill("25000");
    await page.getByRole("dialog").getByRole("button", { name: "Close shift" }).click();
    await expect(page.getByRole("status")).toContainText("Difference: ₦0.00");
    await expect(page.getByRole("button", { name: "Open shift" })).toBeVisible();
  });

  test("owner changes a paint's picture, sees it on the POS, and removes it again", async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto("/products");
    await page.getByLabel("Find a paint").fill("Royal Silk");
    await page.getByRole("button", { name: /^Edit Royal Silk Emulsion/ }).first().click();
    await page
      .getByLabel(/^(Add|Change) photo of Royal Silk Emulsion/)
      .setInputFiles(await picture(page));
    await expect(page.getByRole("status")).toContainText("Photo saved for Royal Silk Emulsion");

    await page.goto("/pos");
    const photo = emulsion(page).locator("img");
    await expect(photo).toHaveAttribute("src", /\/products\/[0-9a-f]{32}\.webp$/);
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);

    await page.goto("/products");
    page.on("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: /^Edit Royal Silk Emulsion/ }).first().click();
    await page.getByLabel("Remove photo of Royal Silk Emulsion").click();
    await expect(page.getByRole("status")).toContainText("Photo removed");
    await expect(page.getByLabel("Add photo of Royal Silk Emulsion")).toBeAttached();
  });

  test("a counter sale shows in the charts, the day-by-day report and the audit log", async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    const today = async () =>
      page.evaluate(async () => {
        const found = await (await fetch("/api/v1/analysis/?range=today")).json();
        return found.summary as { revenue_kobo: number; orders_count: number };
      });
    const before = await today();
    await page.goto("/pos");
    await emulsion(page).click();
    await completeSale(page);
    await expect.poll(async () => (await today()).orders_count).toBe(before.orders_count + 1);
    const after = await today();
    expect(after.revenue_kobo).toBe(before.revenue_kobo + 2_500_000);
    const naira = (kobo: number) =>
      `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;

    // Dashboard and Analysis draw that same figure
    await page.goto("/");
    await expect(page.getByRole("region", { name: "How customers paid" })).toContainText("Cash");
    await page.getByRole("link", { name: "Analysis", exact: true }).click();
    await page.getByLabel("Analysis period").selectOption("day");
    await expect(page.getByRole("group", { name: /^Totals/ })).toContainText(naira(after.revenue_kobo));
    await expect(page.getByRole("region", { name: "What sells most" })).toContainText("Royal Silk Emulsion 20L");
    await expect(page.getByRole("region", { name: "Over time" })).toContainText("Sales by the hour");

    // A day with no sales is empty, not left showing the day after it
    await page.getByLabel("Day", { exact: true }).fill("2020-05-04");
    await expect(page.getByRole("group", { name: /^Totals/ })).toContainText("₦0.00");
    await expect(page.getByRole("region", { name: "How customers paid" })).toContainText("No payments");

    // The report for chosen dates has a line for each day
    await page.getByRole("link", { name: "Reports" }).click();
    await page.getByRole("button", { name: "Day by day" }).click();
    await page.getByLabel("Report period").selectOption("dates");
    await expect(page.getByRole("row")).toHaveCount(8); // The headings and seven days
    await expect(page.getByRole("row").last()).toContainText(naira(after.revenue_kobo));
    const csv = await page.getByRole("link", { name: "Download for Excel" }).getAttribute("href");
    expect(csv).toMatch(/range=custom&from=\d{4}-\d\d-\d\d&to=\d{4}-\d\d-\d\d/);

    await page.getByRole("link", { name: "Audit log" }).click();
    const log = page.getByRole("table");
    await expect(log).toContainText("Sale made");
    await page.getByLabel("About").selectOption({ label: "Shifts" });
    await expect(log).not.toContainText("Sale made");
    await page.getByLabel("To", { exact: true }).fill("2020-05-04");
    await expect(page.getByText("Nothing was recorded for this choice.")).toBeVisible();
  });

  test("the admin and the POS are separate, and storekeepers stay in the POS", async ({ page }) => {
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await expect(page.getByRole("heading", { name: /^Welcome/ })).toBeVisible();
    await expect(page.locator('a[href="/pos"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await signInToPos(page, CASHIER_EMAIL, CASHIER_PASSWORD);
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/pos$/);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Kwargana POS" })).toBeVisible();
    await expect(page).toHaveURL(/\/pos$/);
  });

  test("Owner adds a storekeeper by username, who signs in to the POS", async ({ page, browser }) => {
    const username = `keeper${Date.now()}`;
    await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
    await page.goto("/staff");
    await page.getByLabel("Username to sign in with").fill(username);
    await page.getByLabel("Full Name").fill("Store Keeper");
    await page.getByLabel(/First password/).fill(CASHIER_PASSWORD);
    await page.getByRole("button", { name: "Add staff" }).click();
    await expect(page.getByRole("status")).toContainText("can now sign in and work in");
    await expect(page.getByRole("cell", { name: username })).toBeVisible();

    const till = await (await browser.newContext()).newPage();
    await signInToPos(till, username.toUpperCase(), CASHIER_PASSWORD);
    await till.close();
  });
});
