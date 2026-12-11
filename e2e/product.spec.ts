import { test, expect, Page } from "@playwright/test";
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const origin = "http://127.0.0.1:8831" + base + "/";
async function ready(p: Page) {
  await p.goto(origin);
  await expect(
    p.getByRole("heading", { name: "Good work starts with a clear scope." }),
  ).toBeVisible();
}
async function nav(p: Page, name: string) {
  await p
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name, exact: true })
    .click();
}
async function sample(p: Page) {
  await ready(p);
  await p
    .getByRole("button", { name: "Explore a sample", exact: true })
    .click();
  await expect(p.getByLabel("Estimate title", { exact: true })).toHaveValue(
    "Brand website design",
  );
}
async function finish(p: Page) {
  await p
    .getByRole("button", { name: "Finalize estimate", exact: true })
    .click();
  const pending = p.waitForEvent("download");
  await p
    .getByRole("dialog", { name: "Finalize this estimate?" })
    .getByRole("button", { name: "Finalize & download PDF", exact: true })
    .click();
  const download = await pending;
  await expect(p.getByText(/Final version \d saved/)).toBeVisible();
  return download;
}
async function backup(p: Page, name: string) {
  await nav(p, "Backup & privacy");
  const pending = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download backup", exact: true }).click();
  const d = await pending;
  const path = ".artifacts/" + name + ".json";
  await d.saveAs(path);
  return { path, data: JSON.parse(readFileSync(path, "utf8")) };
}
function upload(p: Page, value: unknown) {
  return p.getByLabel("Restore backup file").setInputFiles({
    name: "restore.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(value)),
  });
}
test("complete product flow: own business, exact estimate, PDF, read-only history and a revision", async ({
  browser,
}) => {
  mkdirSync("docs", { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    recordVideo: {
      dir: ".artifacts/videos",
      size: { width: 1440, height: 1000 },
    },
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await ready(p);
  await p.waitForTimeout(2300);
  await nav(p, "Business details");
  await p.getByLabel("Business name", { exact: true }).fill("Northline Studio");
  await p
    .getByLabel("Business email", { exact: true })
    .fill("studio@example.invalid");
  await p.getByLabel("Business address").fill("Kyiv, Ukraine");
  await p
    .getByRole("button", { name: "Save business details", exact: true })
    .click();
  await nav(p, "Estimates");
  await p.getByRole("button", { name: "Create estimate", exact: true }).click();
  await p
    .getByLabel("Estimate title", { exact: true })
    .fill("Website design & launch");
  await p.getByLabel("Client name", { exact: true }).fill("Juniper Studio");
  await p
    .getByLabel("Client email", { exact: true })
    .fill("client@example.invalid");
  await p
    .getByLabel("Line 1 description")
    .fill("Discovery and content planning");
  await p.getByLabel("Line 1 quantity").fill("2");
  await p.getByLabel("Line 1 unit", { exact: true }).fill("hours");
  await p.getByLabel("Line 1 price").fill("120.00");
  await p.getByRole("button", { name: "Add line item", exact: true }).click();
  await p
    .getByLabel("Line 2 description")
    .fill("Website implementation and handover");
  await p.getByLabel("Line 2 quantity").fill("8");
  await p.getByLabel("Line 2 unit", { exact: true }).fill("hours");
  await p.getByLabel("Line 2 price").fill("85.00");
  await p.getByLabel("Discount percent").fill("10");
  await p.getByLabel("Tax percent").fill("20");
  await p
    .getByLabel("Notes", { exact: true })
    .fill(
      "Synthetic portfolio example. Delivery includes source files and a handover session.",
    );
  await expect(p.getByTestId("estimate-total")).toHaveText("USD 993.60");
  await p.getByRole("button", { name: "Save draft", exact: true }).click();
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(2300);
  await p.screenshot({ path: "docs/editor.png", fullPage: true });
  await p.screenshot({ path: "docs/preview.png" });
  await p.setViewportSize({ width: 390, height: 1000 });
  await p.screenshot({ path: "docs/mobile.png", fullPage: true });
  await p.setViewportSize({ width: 1440, height: 1000 });
  const d = await finish(p);
  await d.saveAs(".artifacts/browser-estimate-v1.pdf");
  expect(d.suggestedFilename()).toBe("SM-0001-v1.pdf");
  await expect(p.getByLabel("Estimate title", { exact: true })).toHaveCount(0);
  await p.waitForTimeout(2300);
  await p.evaluate(() => scrollTo(0, 0));
  await p.screenshot({ path: "docs/finalized.png", fullPage: true });
  const first = await PDFDocument.load(
    readFileSync(".artifacts/browser-estimate-v1.pdf"),
  );
  expect(first.getAuthor()).toBe("Northline Studio");
  await nav(p, "Business details");
  await p
    .getByLabel("Business name", { exact: true })
    .fill("A later studio name");
  await p
    .getByRole("button", { name: "Save business details", exact: true })
    .click();
  await nav(p, "Estimates");
  await p.getByRole("button", { name: /Website design & launch/ }).click();
  const old = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download PDF v1", exact: true }).click();
  await (await old).saveAs(".artifacts/browser-estimate-v1-again.pdf");
  expect(
    (
      await PDFDocument.load(
        readFileSync(".artifacts/browser-estimate-v1-again.pdf"),
      )
    ).getAuthor(),
  ).toBe("Northline Studio");
  await p.getByRole("button", { name: "Create revision", exact: true }).click();
  await p.getByLabel("Line 1 price").fill("150.00");
  await expect(p.getByTestId("estimate-total")).toHaveText("USD 1,058.40");
  await p.getByRole("button", { name: "Save draft", exact: true }).click();
  await p.waitForTimeout(2000);
  const second = await finish(p);
  await second.saveAs(".artifacts/browser-estimate-v2.pdf");
  expect(second.suggestedFilename()).toBe("SM-0001-v2.pdf");
  await expect(
    p.getByRole("button", { name: "Download PDF v1", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Download PDF v2", exact: true }),
  ).toBeVisible();
  await p.waitForTimeout(2300);
  expect(errors).toEqual([]);
  const video = p.video();
  await context.close();
  copyFileSync(await video!.path(), "docs/walkthrough.webm");
  writeFileSync(
    "docs/workflow-evidence.json",
    JSON.stringify(
      {
        scope:
          "Actual Chromium with IndexedDB and downloaded PDF documents; synthetic business and client",
        firstFinalMinorUnits: 99360,
        secondFinalMinorUnits: 105840,
        previousPdfRetainedOriginalBusiness: true,
        readOnlyFinals: true,
        finalVersionCount: 2,
        pageAndConsoleErrors: errors,
      },
      null,
      2,
    ) + "\n",
  );
});
test("offline reload can read a saved estimate and generate its PDF with no network", async ({
  page,
  context,
}) => {
  await sample(page);
  await expect(page.locator(".device-state")).toContainText("Offline ready");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Brand website design/ }).click();
  const d = await finish(page);
  await d.saveAs(".artifacts/offline-estimate.pdf");
  expect(
    readFileSync(".artifacts/offline-estimate.pdf").subarray(0, 5).toString(),
  ).toBe("%PDF-");
  await expect(page.locator(".device-state")).toContainText("Working offline");
  writeFileSync(
    "docs/offline-evidence.json",
    JSON.stringify(
      {
        serviceWorkerControlled: true,
        networkOfflineDuringReloadAndPdf: true,
        persistedEstimateRecovered: true,
        pdfDownloaded: true,
      },
      null,
      2,
    ) + "\n",
  );
});
test("backup restores a permanently deleted estimate with its final history and number sequence", async ({
  page,
}) => {
  await sample(page);
  await finish(page);
  const b = await backup(page, "roundtrip-backup");
  await nav(page, "Estimates");
  await page
    .getByRole("table")
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Archive estimate", exact: true })
    .click();
  await page
    .getByRole("group", { name: "Filter estimates" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await nav(page, "Backup & privacy");
  await page.getByLabel("Restore backup file").setInputFiles(b.path);
  const modal = page.getByRole("dialog", { name: "Review workspace restore" });
  await expect(modal).toContainText("1 estimates");
  await expect(
    modal.getByRole("button", { name: "Replace workspace" }),
  ).toBeDisabled();
  await page.getByLabel("I saved a backup").check();
  await modal.getByRole("button", { name: "Replace workspace" }).click();
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Brand website design/ }).click();
  await expect(
    page.getByRole("button", { name: "Download PDF v1", exact: true }),
  ).toBeVisible();
  await nav(page, "Estimates");
  await page
    .getByRole("button", { name: "Create estimate", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "SM-0002" })).toBeVisible();
});
test("malformed backup leaves the current workspace intact", async ({
  page,
}) => {
  await sample(page);
  await nav(page, "Backup & privacy");
  await page.getByLabel("Restore backup file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{bad"),
  });
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "valid UTF-8 ScopeMint JSON",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await nav(page, "Estimates");
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toBeVisible();
});
test("backup with altered totals is rejected before replacement", async ({
  page,
}) => {
  await sample(page);
  await finish(page);
  const b = await backup(page, "tamper-backup");
  b.data.data.records[0].finals[0].totals.total++;
  await upload(page, b.data);
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "inconsistent totals",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await nav(page, "Estimates");
  await expect(page.locator(".badge.final")).toHaveText("Finalized");
});
test("two tabs refuse a stale save while retaining the second draft", async ({
  page,
  context,
}) => {
  await sample(page);
  const second = await context.newPage();
  await ready(second);
  await second.getByRole("button", { name: /Brand website design/ }).click();
  await page
    .getByLabel("Estimate title", { exact: true })
    .fill("A newer saved scope");
  await second
    .getByLabel("Estimate title", { exact: true })
    .fill("My unsaved competing scope");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    second.getByRole("button", { name: "Reload workspace" }),
  ).toBeVisible();
  await second.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    second.getByRole("alert", { name: "Action error" }),
  ).toContainText("changed in another tab");
  await expect(
    second.getByLabel("Estimate title", { exact: true }),
  ).toHaveValue("My unsaved competing scope");
});
test("a storage write failure preserves the saved data and current unsaved fields", async ({
  page,
}) => {
  await sample(page);
  await page
    .getByLabel("Estimate title", { exact: true })
    .fill("Keep this unsaved title");
  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const original = proto.put;
    Object.defineProperty(window, "restorePut", {
      value: () => {
        proto.put = original;
      },
    });
    proto.put = function () {
      throw new DOMException("Simulated storage full", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "Simulated storage full",
  );
  await expect(page.getByLabel("Estimate title", { exact: true })).toHaveValue(
    "Keep this unsaved title",
  );
  await page.evaluate(() => {
    (window as unknown as { restorePut: () => void }).restorePut();
  });
  page.on("dialog", (d) => d.accept());
  await page.reload();
  await page.getByRole("button", { name: /Brand website design/ }).click();
  await expect(page.getByLabel("Estimate title", { exact: true })).toHaveValue(
    "Brand website design",
  );
});
test("unavailable IndexedDB is a blocking state rather than a fake empty workspace", async ({
  page,
}) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = function () {
      throw new DOMException("Storage blocked for test", "SecurityError");
    };
  });
  await page.goto(origin);
  await expect(
    page.getByRole("heading", { name: "Local storage is unavailable." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create estimate", exact: true }),
  ).toHaveCount(0);
});
test("unsupported PDF text cannot finalize a saved draft", async ({ page }) => {
  await sample(page);
  await page
    .getByLabel("Estimate title", { exact: true })
    .fill("Unsupported emoji 🧪");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page
    .getByRole("button", { name: "Finalize estimate", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Finalize & download PDF" })
    .click();
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "cannot render",
  );
  await expect(
    page.getByRole("button", { name: "Finalize estimate", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".badge.draft")).toHaveText("Draft");
});
test("archive and restore preserve a draft without permanent deletion", async ({
  page,
}) => {
  await sample(page);
  await nav(page, "Estimates");
  await page
    .getByRole("table")
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Archive estimate" })
    .click();
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toHaveCount(0);
  await page
    .getByRole("group", { name: "Filter estimates" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Restore estimate", exact: true })
    .click();
  await page.getByRole("button", { name: "All active", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Brand website design/ }),
  ).toBeVisible();
});
test("navigation prompts before discarding unsaved changes", async ({
  page,
}) => {
  await sample(page);
  await page
    .getByLabel("Estimate title", { exact: true })
    .fill("Unsent browser draft");
  await nav(page, "Help");
  const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Estimate title", { exact: true })).toHaveValue(
    "Unsent browser draft",
  );
  await nav(page, "Help");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard changes" })
    .click();
  await expect(
    page.getByRole("heading", { name: "A complete path from scope to PDF." }),
  ).toBeVisible();
});
test("finalization validates business and scope rather than producing an empty PDF", async ({
  page,
}) => {
  await ready(page);
  await page
    .getByRole("button", { name: "Create estimate", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Finalize estimate", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Finalize & download PDF" })
    .click();
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "business name",
  );
  await expect(page.getByRole("alert", { name: "Action error" })).toContainText(
    "client name",
  );
  await expect(
    page.getByRole("button", { name: "Finalize estimate", exact: true }),
  ).toBeVisible();
});
test("currency and fractional quantity use the displayed minor-unit result", async ({
  page,
}) => {
  await sample(page);
  await page.getByRole("button", { name: "Remove line 2" }).click();
  await page.getByLabel("Currency", { exact: true }).selectOption("UAH");
  await page.getByLabel("Line 1 quantity").fill("0.5");
  await page.getByLabel("Line 1 price").fill("10.01");
  await page.getByLabel("Discount percent").fill("0");
  await page.getByLabel("Tax percent").fill("0");
  await expect(page.getByTestId("estimate-total")).toHaveText("UAH 5.01");
});
test("keyboard dialog cancellation keeps focus and saved state usable", async ({
  page,
}) => {
  await sample(page);
  await page
    .getByRole("button", { name: "Finalize estimate", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Finalize estimate", exact: true }),
  ).toBeFocused();
});
test("entered client data never leaves in requests and all runtime assets stay same-origin", async ({
  page,
}) => {
  const requests: { method: string; url: string; body: string | null }[] = [];
  page.on("request", (r) =>
    requests.push({ method: r.method(), url: r.url(), body: r.postData() }),
  );
  await sample(page);
  await page
    .getByLabel("Client name", { exact: true })
    .fill("Private synthetic client marker");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await finish(page);
  expect(
    requests.every(
      (r) =>
        r.method === "GET" && new URL(r.url).origin === new URL(origin).origin,
    ),
  ).toBeTruthy();
  expect(JSON.stringify(requests)).not.toContain(
    "Private synthetic client marker",
  );
});
test("manifest, icons and service worker cache correspond to this deployed base path", async ({
  page,
  request,
}) => {
  await ready(page);
  await expect(page.locator(".device-state")).toContainText("Offline ready");
  const m = await (await request.get(origin + "manifest.webmanifest")).json();
  expect(m.start_url).toBe(base + "/");
  expect(m.scope).toBe(base + "/");
  for (const i of m.icons)
    expect((await request.get("http://127.0.0.1:8831" + i.src)).status()).toBe(
      200,
    );
  const keys = await page.evaluate(() => caches.keys());
  expect(
    keys.some((k) => k.startsWith("scopemint:" + base + ":")),
  ).toBeTruthy();
});
for (const width of [1440, 768, 390, 320])
  test(
    "product screens fit " + width + "px with real styles applied",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await sample(page);
      await expect(page.locator(".editor-grid")).toHaveCSS("display", "grid");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBeTruthy();
      for (const name of [
        "Estimates",
        "Business details",
        "Backup & privacy",
        "Help",
      ]) {
        await nav(page, name);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBeTruthy();
      }
    },
  );

test("a browser without service workers keeps the online editor usable with an honest status", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
  });
  await ready(page);
  await expect(page.locator(".device-state")).toContainText("Online mode");
  await page
    .getByRole("button", { name: "Explore a sample", exact: true })
    .click();
  await expect(page.getByLabel("Estimate title", { exact: true })).toHaveValue(
    "Brand website design",
  );
  await expect(page.getByTestId("estimate-total")).toHaveText("USD 993.60");
});
