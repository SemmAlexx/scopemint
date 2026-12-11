import { PDFDocument, rgb, PDFFont, PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { Estimate, Final, money, Refusal } from "./domain";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export async function makePDF(
  record: Pick<Estimate, "number" | "sample">,
  final: Final,
  provided?: { regular: Uint8Array; bold: Uint8Array },
): Promise<Uint8Array> {
  const fonts = provided ?? {
    regular: new Uint8Array(
      await (await fetch(base + "/fonts/NotoSans-Regular.ttf")).arrayBuffer(),
    ),
    bold: new Uint8Array(
      await (await fetch(base + "/fonts/NotoSans-Bold.ttf")).arrayBuffer(),
    ),
  };
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fonts.regular, { subset: true }),
    bold = await doc.embedFont(fonts.bold, { subset: true });
  const supported = new Set(regular.getCharacterSet());
  const all = [
    record.number,
    final.profile.name,
    final.profile.email,
    final.profile.address,
    final.profile.website,
    final.draft.title,
    final.draft.client,
    final.draft.email,
    final.draft.address,
    final.draft.notes,
    ...final.draft.items.flatMap((r) => [r.description, r.unit]),
  ].join("");
  const missing = [
    ...new Set(
      [...all].filter(
        (ch) =>
          !["\n", "\r", "\t"].includes(ch) &&
          !supported.has(ch.codePointAt(0)!),
      ),
    ),
  ];
  if (missing.length)
    throw new Refusal(
      "The PDF font cannot render " +
        missing
          .slice(0, 6)
          .map((c) => "U+" + c.codePointAt(0)!.toString(16).toUpperCase())
          .join(", ") +
        ". Replace unsupported characters before finalizing.",
    );
  doc.setTitle(final.draft.title);
  doc.setAuthor(final.profile.name);
  doc.setCreator("ScopeMint 1.0.0");
  doc.setCreationDate(new Date(final.issuedAt));
  doc.setModificationDate(new Date(final.issuedAt));
  const ink = rgb(0.12, 0.19, 0.26),
    muted = rgb(0.38, 0.45, 0.5),
    line = rgb(0.84, 0.89, 0.9),
    pale = rgb(0.95, 0.97, 0.97),
    accent = rgb(0.12, 0.43, 0.39);
  const W = 595.28,
    H = 841.89,
    L = 46,
    R = W - L,
    C = R - L;
  let page!: PDFPage,
    y = 0;
  const clean = (s: string) =>
    s
      .replace(/\r\n?/g, "\n")
      .replaceAll("\t", "    ")
      .replace(/\n{3,}/g, "\n\n");
  function wrap(text: string, width: number, size: number, font = regular) {
    const output: string[] = [];
    for (const paragraph of clean(text).split("\n")) {
      if (!paragraph) {
        output.push("");
        continue;
      }
      let current = "";
      for (const ch of paragraph) {
        if (font.widthOfTextAtSize(current + ch, size) > width && current) {
          const split = current.lastIndexOf(" ");
          if (split > 0) {
            output.push(current.slice(0, split).trimEnd());
            current = current.slice(split + 1) + ch;
          } else {
            output.push(current.trimEnd());
            current = ch === " " ? "" : ch;
          }
        } else current += ch;
      }
      output.push(current.trimEnd());
    }
    return output;
  }
  function newPage() {
    if (doc.getPageCount() >= 20)
      throw new Refusal(
        "This PDF would exceed 20 pages. Shorten the descriptions or notes.",
      );
    page = doc.addPage([W, H]);
    y = H - 48;
    if (doc.getPageCount() > 1) {
      page.drawText(final.profile.name, {
        x: L,
        y,
        size: 9,
        font: bold,
        color: ink,
      });
      const ref = record.number + " · v" + final.version;
      page.drawText(ref, {
        x: R - regular.widthOfTextAtSize(ref, 9),
        y,
        size: 9,
        font: regular,
        color: muted,
      });
      y -= 28;
    }
  }
  function room(height: number) {
    if (y - height < 72) newPage();
  }
  function block(
    text: string,
    size: number,
    font: PDFFont,
    width = C,
    color = ink,
    leading = size * 1.5,
  ) {
    for (const row of wrap(text, width, size, font)) {
      room(leading);
      if (row) page.drawText(row, { x: L, y: y - size, size, font, color });
      y -= leading;
    }
  }
  function right(
    text: string,
    x: number,
    at: number,
    size = 10,
    font = regular,
    color = ink,
  ) {
    page.drawText(text, {
      x: x - font.widthOfTextAtSize(text, size),
      y: at,
      size,
      font,
      color,
    });
  }
  newPage();
  const top = y;
  block(final.profile.name, 18, bold, 305, ink, 24);
  for (const value of [
    final.profile.email,
    final.profile.address,
    final.profile.website,
  ])
    if (value.trim()) block(value, 9, regular, 305, muted, 13);
  page.drawRectangle({
    x: R - 148,
    y: top - 100,
    width: 148,
    height: 105,
    color: pale,
  });
  page.drawText(record.sample ? "SAMPLE ESTIMATE" : "ESTIMATE", {
    x: R - 136,
    y: top - 17,
    size: 9,
    font: bold,
    color: accent,
  });
  page.drawText(record.number, {
    x: R - 136,
    y: top - 39,
    size: 15,
    font: bold,
    color: ink,
  });
  page.drawText(
    "Version " + final.version + " · " + final.issuedAt.slice(0, 10),
    { x: R - 136, y: top - 59, size: 9, font: regular, color: muted },
  );
  page.drawText("Valid until " + final.draft.validUntil, {
    x: R - 136,
    y: top - 81,
    size: 9,
    font: regular,
    color: muted,
  });
  y = Math.min(y, top - 120);
  page.drawLine({
    start: { x: L, y },
    end: { x: R, y },
    thickness: 1,
    color: line,
  });
  y -= 22;
  block(final.draft.title, 22, bold, C, ink, 29);
  y -= 12;
  block("PREPARED FOR", 8, bold, C, accent, 14);
  block(final.draft.client, 13, bold, C, ink, 19);
  for (const value of [final.draft.email, final.draft.address])
    if (value.trim()) block(value, 10, regular, C, muted, 14);
  y -= 24;
  function tableHeader() {
    room(40);
    page.drawRectangle({ x: L, y: y - 26, width: C, height: 26, color: pale });
    for (const [t, x] of [
      ["DESCRIPTION", L + 8],
      ["QUANTITY", L + 237],
      ["UNIT PRICE", R - 181],
    ] as const)
      page.drawText(t, { x, y: y - 17, size: 8, font: bold, color: muted });
    right("AMOUNT", R - 8, y - 17, 8, bold, muted);
    y -= 36;
  }
  tableHeader();
  final.draft.items.forEach((item, i) => {
    const descriptions = wrap(item.description, 224, 10),
      quantities = wrap(item.quantity + " " + item.unit, 57, 9),
      height =
        Math.max(descriptions.length * 14, quantities.length * 13, 22) + 16;
    if (y - height < 78) {
      newPage();
      tableHeader();
    }
    descriptions.forEach((text, n) => {
      if (text)
        page.drawText(text, {
          x: L + 8,
          y: y - 12 - n * 14,
          size: 10,
          font: regular,
          color: ink,
        });
    });
    quantities.forEach((text, n) => {
      if (text)
        page.drawText(text, {
          x: L + 237,
          y: y - 12 - n * 13,
          size: 9,
          font: regular,
          color: muted,
        });
    });
    const [whole, fraction = ""] = item.price.split(".");
    const unitCents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    right(
      money(unitCents, final.draft.currency),
      R - 113,
      y - 12,
      8,
      regular,
      muted,
    );
    right(
      money(final.totals.lines[i], final.draft.currency),
      R - 8,
      y - 12,
      9,
      bold,
    );
    y -= height;
    page.drawLine({
      start: { x: L, y: y + 5 },
      end: { x: R, y: y + 5 },
      thickness: 0.5,
      color: line,
    });
  });
  y -= 16;
  room(125);
  const totals = [
    ["Subtotal", final.totals.subtotal],
    ["Discount (" + final.draft.discount + "%)", -final.totals.discount],
    ["Tax (" + final.draft.tax + "%)", final.totals.tax],
  ] as const;
  for (const [label, value] of totals) {
    page.drawText(label, {
      x: R - 246,
      y: y - 10,
      size: 10,
      font: regular,
      color: muted,
    });
    right(
      (value < 0 ? "-" : "") + money(Math.abs(value), final.draft.currency),
      R - 8,
      y - 10,
      10,
    );
    y -= 24;
  }
  page.drawRectangle({
    x: R - 258,
    y: y - 36,
    width: 258,
    height: 36,
    color: ink,
  });
  page.drawText("TOTAL", {
    x: R - 246,
    y: y - 23,
    size: 11,
    font: bold,
    color: rgb(1, 1, 1),
  });
  right(
    money(final.totals.total, final.draft.currency),
    R - 10,
    y - 23,
    13,
    bold,
    rgb(1, 1, 1),
  );
  y -= 62;
  if (final.draft.notes.trim()) {
    room(65);
    block("NOTES & SCOPE", 9, bold, C, accent, 18);
    block(final.draft.notes, 10, regular, C, muted, 15);
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: L, y: 49 },
      end: { x: R, y: 49 },
      thickness: 0.6,
      color: line,
    });
    const foot =
      (record.sample ? "Synthetic sample · " : "") + "Prepared with ScopeMint";
    p.drawText(foot, { x: L, y: 33, size: 8, font: regular, color: muted });
    const number = String(i + 1) + " / " + pages.length;
    p.drawText(number, {
      x: R - regular.widthOfTextAtSize(number, 8),
      y: 33,
      size: 8,
      font: regular,
      color: muted,
    });
  });
  return doc.save();
}
