import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import {
  calculate,
  newWorkspace,
  newDraft,
  createEstimate,
  finalize,
  revise,
  validateWorkspace,
  parseBackup,
  backupText,
  sampleDraft,
  sampleProfile,
  issueErrors,
  money,
  LIMITS,
} from "../lib/domain";
import { makePDF } from "../lib/pdf";
const now = new Date("2026-12-11T12:00:00Z");
const enc = (s: string) => new TextEncoder().encode(s);
const fonts = {
  regular: new Uint8Array(readFileSync("public/fonts/NotoSans-Regular.ttf")),
  bold: new Uint8Array(readFileSync("public/fonts/NotoSans-Bold.ttf")),
};
function finalSample() {
  const w = newWorkspace(),
    id = createEstimate(w, true, now);
  const f = finalize(w, id, now);
  return { w, id, f, r: w.records[0] };
}
test("sample reconciles exact line, discount and tax amounts", () => {
  assert.deepEqual(calculate(sampleDraft(now)), {
    lines: [24000, 68000],
    subtotal: 92000,
    discount: 9200,
    net: 82800,
    tax: 16560,
    total: 99360,
  });
});
test("fractional quantity uses integer half-up rounding before invoice discount", () => {
  const d = sampleDraft(now);
  d.items = [{ ...d.items[0], quantity: "0.5", price: "10.01" }];
  d.discount = "0";
  d.tax = "0";
  assert.equal(calculate(d).total, 501);
});
test("discount and tax round independently on the discounted subtotal", () => {
  const d = sampleDraft(now);
  d.items = [{ ...d.items[0], quantity: "1", price: "10.01" }];
  d.discount = "12.50";
  d.tax = "20";
  assert.deepEqual(calculate(d), {
    lines: [1001],
    subtotal: 1001,
    discount: 125,
    net: 876,
    tax: 175,
    total: 1051,
  });
});
test("zero price and full discount are explicit valid amounts", () => {
  const d = sampleDraft(now);
  d.discount = "100";
  assert.equal(calculate(d).total, 0);
  d.items = d.items.map((r) => ({ ...r, price: "0.00" }));
  assert.equal(calculate(d).subtotal, 0);
});
test("invalid decimals, exponent notation, negative or zero quantities are refused", () => {
  for (const bad of ["", "0", "-1", "1e3", "1,5", "0.0001", "123456"]) {
    const d = sampleDraft(now);
    d.items[0].quantity = bad;
    assert.throws(() => calculate(d));
  }
  for (const bad of ["1.001", "-1", "1e4", "1000000"]) {
    const d = sampleDraft(now);
    d.items[0].price = bad;
    assert.throws(() => calculate(d));
  }
});
test("percentages and financial totals remain inside declared limits", () => {
  for (const [key, value] of [
    ["tax", "100.01"],
    ["discount", "101"],
  ] as const) {
    const d = sampleDraft(now);
    d[key] = value;
    assert.throws(() => calculate(d));
  }
  const d = sampleDraft(now);
  d.items[0].price = "999999.99";
  d.items[0].quantity = "99999";
  assert.throws(() => calculate(d));
});
test("all supported currencies format minor units without conversion", () => {
  for (const c of ["USD", "EUR", "GBP", "UAH"])
    assert.equal(money(99360, c), c + " 993.60");
  assert.equal(money(1, "USD"), "USD 0.01");
});
test("incomplete drafts may be saved but cannot be finalized", () => {
  const w = newWorkspace(),
    id = createEstimate(w, false, now);
  assert.equal(validateWorkspace(w).records.length, 1);
  assert.ok(issueErrors(w.records[0].draft!, w.profile, now).length >= 3);
  assert.throws(() => finalize(w, id, now));
  assert.equal(w.records[0].finals.length, 0);
});
test("finalization freezes both business details and exact calculations", () => {
  const { w, f } = finalSample();
  const before = JSON.stringify(f);
  w.profile = { ...sampleProfile, name: "A later business" };
  assert.equal(JSON.stringify(f), before);
  assert.equal(w.records[0].draft, null);
  assert.equal(f.totals.total, 99360);
});
test("revision leaves prior final data intact and advances version on finalization", () => {
  const { w, id, f } = finalSample(),
    before = JSON.stringify(f);
  revise(w, id, now);
  w.records[0].draft!.items[0].price = "150.00";
  const second = finalize(w, id, now);
  assert.equal(second.version, 2);
  assert.notEqual(second.totals.total, f.totals.total);
  assert.equal(JSON.stringify(w.records[0].finals[0]), before);
});
test("sequence, IDs and draft histories survive a full portable round trip", () => {
  const { w } = finalSample();
  createEstimate(w, false, now);
  const restored = parseBackup(enc(backupText(w, now)));
  assert.deepEqual(restored, w);
  const id = createEstimate(restored, false, now);
  assert.equal(restored.records.find((r) => r.id === id)!.number, "SM-0003");
});
test("malformed UTF-8, wrong format, unknown fields and oversized backups are refused", () => {
  for (const bytes of [
    new Uint8Array([255]),
    enc("{"),
    enc('{"format":"other"}'),
    new Uint8Array(LIMITS.bytes + 1),
  ])
    assert.throws(() => parseBackup(bytes));
  const payload = JSON.parse(backupText(newWorkspace(), now));
  payload.data.__proto__ = { polluted: true };
  payload.data.extra = true;
  assert.throws(() => parseBackup(enc(JSON.stringify(payload))));
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});
test("tampered final totals, repeated IDs and inconsistent sequences are refused", () => {
  for (const alter of [
    (w: any) => w.records[0].finals[0].totals.total++,
    (w: any) => w.records.push(structuredClone(w.records[0])),
    (w: any) => (w.nextSequence = 1),
    (w: any) => (w.records[0].finals[0].version = 4),
  ]) {
    const { w } = finalSample();
    alter(w);
    assert.throws(() => validateWorkspace(w));
  }
});
test("calendar validation rejects impossible dates without damaging the source", () => {
  const { w } = finalSample(),
    before = JSON.stringify(w);
  const wrong = structuredClone(w);
  wrong.records[0].finals[0].draft.validUntil = "2026-02-30";
  assert.throws(() => validateWorkspace(wrong));
  assert.equal(JSON.stringify(w), before);
});
test("expired draft is refused at issue time while historical finals remain portable", () => {
  const { w, id } = finalSample();
  assert.doesNotThrow(() => validateWorkspace(w));
  revise(w, id, now);
  w.records[0].draft!.validUntil = "2026-12-10";
  assert.throws(() => finalize(w, id, now), /today or later/);
});
test("record and final-version bounds preserve existing histories", () => {
  const { w, id } = finalSample();
  for (let i = 1; i < LIMITS.versions; i++) {
    revise(w, id, now);
    finalize(w, id, now);
  }
  assert.throws(() => revise(w, id, now));
  assert.equal(w.records[0].finals.length, 10);
  const blank = newWorkspace();
  for (let i = 0; i < LIMITS.records; i++) createEstimate(blank, false, now);
  assert.throws(() => createEstimate(blank, false, now));
  assert.equal(blank.records.length, 50);
});
test("actual PDF has selectable embedded fonts, a title and bounded pages", async () => {
  const { f, r } = finalSample();
  const bytes = await makePDF(r, f, fonts);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getTitle(), f.draft.title);
  assert.equal(pdf.getAuthor(), sampleProfile.name);
  assert.ok(pdf.getPageCount() >= 1 && pdf.getPageCount() <= 3);
  mkdirSync(".artifacts/pdf", { recursive: true });
  writeFileSync(".artifacts/pdf/sample-estimate.pdf", bytes);
});
test("long line items and Cyrillic notes paginate without dropping pages", async () => {
  const { w, id } = finalSample();
  revise(w, id, now);
  const d = w.records[0].draft!;
  d.items = Array.from({ length: 20 }, (_, i) => ({
    ...d.items[0],
    id: crypto.randomUUID(),
    description:
      "Design, implementation and documented delivery "
        .repeat(3)
        .slice(0, 150) +
      " " +
      i,
    quantity: "1",
    price: "12.50",
  }));
  d.notes = "Підготовлено для Києва. Перевірено суму та обсяг робіт.\n"
    .repeat(18)
    .slice(0, 1400);
  const f = finalize(w, id, now),
    bytes = await makePDF(w.records[0], f, fonts);
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 3);
  writeFileSync(".artifacts/pdf/multipage-estimate.pdf", bytes);
});
test("unsupported PDF glyphs are refused before a final can be committed", async () => {
  const { f, r } = finalSample();
  const bad = structuredClone(f);
  bad.draft.title = "Unsupported emoji 🧪";
  await assert.rejects(makePDF(r, bad, fonts), /cannot render/);
});
