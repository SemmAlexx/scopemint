import { z } from "zod";
export const LIMITS = {
  records: 50,
  lines: 20,
  versions: 10,
  bytes: 4 * 1024 * 1024,
};
export class Refusal extends Error {}
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Remove control characters.",
    );
const single = (max: number) =>
  text(max).refine((v) => !/[\r\n\t]/.test(v), "Use a single line.");
const id = z.uuid();
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + "T00:00:00Z");
    return !isNaN(+d) && d.toISOString().slice(0, 10) === s;
  }, "Use a real calendar date.");
const instant = z.iso.datetime();
export const ProfileSchema = z
  .object({
    name: single(70),
    email: single(150).refine(
      (v) => v === "" || z.email().safeParse(v).success,
      "Use a valid business email.",
    ),
    address: text(300),
    website: single(150),
  })
  .strict();
export const LineSchema = z
  .object({
    id,
    description: single(160),
    quantity: single(24),
    unit: single(20),
    price: single(24),
  })
  .strict();
export const DraftSchema = z
  .object({
    title: single(100),
    client: single(70),
    email: single(150),
    address: text(300),
    currency: z.enum(["USD", "EUR", "GBP", "UAH"]),
    validUntil: day,
    items: z.array(LineSchema).min(1).max(LIMITS.lines),
    discount: single(20),
    tax: single(20),
    notes: text(1500),
  })
  .strict();
export type Profile = z.infer<typeof ProfileSchema>;
export type Draft = z.infer<typeof DraftSchema>;
export type Line = z.infer<typeof LineSchema>;
export type Totals = {
  lines: number[];
  subtotal: number;
  discount: number;
  net: number;
  tax: number;
  total: number;
};
const TotalsSchema = z
  .object({
    lines: z.array(z.number().int().nonnegative()).max(LIMITS.lines),
    subtotal: z.number().int().nonnegative(),
    discount: z.number().int().nonnegative(),
    net: z.number().int().nonnegative(),
    tax: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  })
  .strict();
export const FinalSchema = z
  .object({
    id,
    version: z.number().int().min(1).max(LIMITS.versions),
    issuedAt: instant,
    profile: ProfileSchema,
    draft: DraftSchema,
    totals: TotalsSchema,
  })
  .strict();
export type Final = z.infer<typeof FinalSchema>;
export const RecordSchema = z
  .object({
    id,
    number: z.string().regex(/^SM-\d{4,7}$/),
    sample: z.boolean(),
    createdAt: instant,
    updatedAt: instant,
    archived: z.boolean(),
    draft: DraftSchema.nullable(),
    finals: z.array(FinalSchema).max(LIMITS.versions),
  })
  .strict();
export type Estimate = z.infer<typeof RecordSchema>;
export const WorkspaceSchema = z
  .object({
    schema: z.literal(1),
    rev: z.number().int().min(0),
    nextSequence: z.number().int().min(1).max(9999999),
    profile: ProfileSchema,
    records: z.array(RecordSchema).max(LIMITS.records),
  })
  .strict();
export type Workspace = z.infer<typeof WorkspaceSchema>;
export const emptyProfile: Profile = {
  name: "",
  email: "",
  address: "",
  website: "",
};
export const sampleProfile: Profile = {
  name: "Northline Design · Sample",
  email: "studio@example.invalid",
  address: "42 Sample Lane\nKyiv, Ukraine",
  website: "example.invalid",
};
export const today = (date = new Date()) => date.toISOString().slice(0, 10);
export function newWorkspace(): Workspace {
  return {
    schema: 1,
    rev: 0,
    nextSequence: 1,
    profile: { ...emptyProfile },
    records: [],
  };
}
export function newDraft(date = new Date()): Draft {
  return {
    title: "",
    client: "",
    email: "",
    address: "",
    currency: "USD",
    validUntil: today(new Date(+date + 30 * 86400000)),
    items: [
      {
        id: crypto.randomUUID(),
        description: "",
        quantity: "1",
        unit: "item",
        price: "0.00",
      },
    ],
    discount: "0",
    tax: "0",
    notes: "",
  };
}
export function sampleDraft(date = new Date()): Draft {
  return {
    ...newDraft(date),
    title: "Brand website design",
    client: "Juniper Studio · Sample",
    email: "avery@example.invalid",
    address: "Sample client\nKyiv, Ukraine",
    items: [
      {
        id: crypto.randomUUID(),
        description: "Discovery and content planning",
        quantity: "2",
        unit: "hours",
        price: "120.00",
      },
      {
        id: crypto.randomUUID(),
        description: "Website implementation and handover",
        quantity: "8",
        unit: "hours",
        price: "85.00",
      },
    ],
    discount: "10",
    tax: "20",
    notes:
      "Synthetic example. Rates are entered by the author; no tax or legal advice is implied.\nDelivery includes source files and a handover session.",
  };
}
function scaled(
  raw: string,
  places: number,
  maxDigits: number,
  name: string,
): bigint {
  if (
    !new RegExp("^\\d{1," + maxDigits + "}(?:\\.\\d{1," + places + "})?$").test(
      raw,
    )
  )
    throw new Refusal(
      name +
        " must be a non-negative decimal with up to " +
        places +
        " decimal places.",
    );
  const [a, b = ""] = raw.split(".");
  return BigInt(a) * 10n ** BigInt(places) + BigInt(b.padEnd(places, "0"));
}
const halfUp = (n: bigint, d: bigint) => (n + d / 2n) / d;
export function calculate(d: Draft): Totals {
  const lines = d.items.map((r, i) => {
    const q = scaled(r.quantity, 3, 5, "Quantity on line " + (i + 1)),
      p = scaled(r.price, 2, 6, "Unit price on line " + (i + 1));
    if (q === 0n)
      throw new Refusal(
        "Quantity on line " + (i + 1) + " must be greater than zero.",
      );
    return halfUp(q * p, 1000n);
  });
  const subtotal = lines.reduce((a, b) => a + b, 0n),
    discountRate = scaled(d.discount, 2, 3, "Discount"),
    taxRate = scaled(d.tax, 2, 3, "Tax");
  if (discountRate > 10000n || taxRate > 10000n)
    throw new Refusal("Discount and tax must be between 0 and 100 percent.");
  const discount = halfUp(subtotal * discountRate, 10000n),
    net = subtotal - discount,
    tax = halfUp(net * taxRate, 10000n),
    total = net + tax;
  if (total > 10000000000n || subtotal > 10000000000n)
    throw new Refusal(
      "Subtotal or total exceeds the 100,000,000.00 product limit.",
    );
  return {
    lines: lines.map(Number),
    subtotal: Number(subtotal),
    discount: Number(discount),
    net: Number(net),
    tax: Number(tax),
    total: Number(total),
  };
}
export function money(cents: number, currency: string) {
  return (
    currency +
    " " +
    Math.floor(cents / 100).toLocaleString("en-GB") +
    "." +
    String(cents % 100).padStart(2, "0")
  );
}
export function issueErrors(d: Draft, p: Profile, now?: Date): string[] {
  const errors: string[] = [];
  if (p.name.trim().length < 2)
    errors.push("Add your business name in Business details.");
  if (!z.email().safeParse(p.email).success)
    errors.push("Add a valid business contact email.");
  if (d.title.trim().length < 5)
    errors.push("Use a title of at least 5 characters.");
  if (d.client.trim().length < 2) errors.push("Add the client name.");
  if (d.email && !z.email().safeParse(d.email).success)
    errors.push("Use a valid client email or leave it blank.");
  if (now && d.validUntil < today(now))
    errors.push("The valid-until date must be today or later.");
  d.items.forEach((r, i) => {
    if (!r.description.trim())
      errors.push("Add a description to line " + (i + 1) + ".");
  });
  try {
    calculate(d);
  } catch (e) {
    errors.push((e as Error).message);
  }
  return errors;
}
export function validateWorkspace(value: unknown): Workspace {
  const w = WorkspaceSchema.parse(value);
  const ids = new Set<string>(),
    numbers = new Set<string>();
  for (const r of w.records) {
    if (ids.has(r.id) || numbers.has(r.number))
      throw new Refusal("Backup contains repeated estimate IDs or numbers.");
    ids.add(r.id);
    numbers.add(r.number);
    if (Number(r.number.slice(3)) >= w.nextSequence)
      throw new Refusal("Backup sequence is inconsistent.");
    if (!r.draft && !r.finals.length)
      throw new Refusal("An estimate must retain a draft or a final version.");
    if (
      r.draft &&
      new Set(r.draft.items.map((x) => x.id)).size !== r.draft.items.length
    )
      throw new Refusal("Repeated draft line identifiers.");
    const finalIds = new Set<string>();
    r.finals.forEach((f, i) => {
      if (f.version !== i + 1 || finalIds.has(f.id))
        throw new Refusal("Final version history is inconsistent.");
      finalIds.add(f.id);
      if (new Set(f.draft.items.map((x) => x.id)).size !== f.draft.items.length)
        throw new Refusal("Repeated final line identifiers.");
      if (issueErrors(f.draft, f.profile).length)
        throw new Refusal("A final version is incomplete.");
      if (JSON.stringify(calculate(f.draft)) !== JSON.stringify(f.totals))
        throw new Refusal("A final version has inconsistent totals.");
    });
  }
  if (
    new TextEncoder().encode(
      JSON.stringify(
        {
          format: "scopemint.workspace",
          schema: 1,
          exportedAt: "2000-01-01T00:00:00.000Z",
          data: w,
        },
        null,
        2,
      ),
    ).length > LIMITS.bytes
  )
    throw new Refusal("Workspace exceeds the 4 MiB portable-data limit.");
  return w;
}
export function createEstimate(
  w: Workspace,
  sample = false,
  now = new Date(),
): string {
  if (w.records.length >= LIMITS.records)
    throw new Refusal(
      "Keep at most 50 estimates. Archive and permanently delete unused records after making a backup.",
    );
  const id = crypto.randomUUID(),
    stamp = now.toISOString();
  w.records.unshift({
    id,
    number: "SM-" + String(w.nextSequence++).padStart(4, "0"),
    sample,
    createdAt: stamp,
    updatedAt: stamp,
    archived: false,
    draft: sample ? sampleDraft(now) : newDraft(now),
    finals: [],
  });
  return id;
}
export function finalize(w: Workspace, id: string, now = new Date()): Final {
  const r = w.records.find((x) => x.id === id);
  if (!r || !r.draft || r.archived)
    throw new Refusal("Choose an active saved draft.");
  if (r.finals.length >= LIMITS.versions)
    throw new Refusal("An estimate supports at most 10 final versions.");
  const p = r.sample ? sampleProfile : w.profile,
    errors = issueErrors(r.draft, p, now);
  if (errors.length) throw new Refusal(errors.join(" "));
  const f: Final = {
    id: crypto.randomUUID(),
    version: r.finals.length + 1,
    issuedAt: now.toISOString(),
    profile: structuredClone(p),
    draft: structuredClone(r.draft),
    totals: calculate(r.draft),
  };
  r.finals.push(f);
  r.draft = null;
  r.updatedAt = now.toISOString();
  return f;
}
export function revise(w: Workspace, id: string, now = new Date()) {
  const r = w.records.find((x) => x.id === id);
  if (!r || r.archived || r.draft || !r.finals.length)
    throw new Refusal("Choose an active final estimate without a draft.");
  if (r.finals.length >= LIMITS.versions)
    throw new Refusal("The 10-version history limit is reached.");
  r.draft = structuredClone(r.finals.at(-1)!.draft);
  r.draft.validUntil = today(new Date(+now + 30 * 86400000));
  r.updatedAt = now.toISOString();
}
export function backupText(w: Workspace, now = new Date()) {
  return JSON.stringify(
    {
      format: "scopemint.workspace",
      schema: 1,
      exportedAt: now.toISOString(),
      data: validateWorkspace(w),
    },
    null,
    2,
  );
}
export function parseBackup(bytes: Uint8Array): Workspace {
  if (bytes.length > LIMITS.bytes) throw new Refusal("Backup exceeds 4 MiB.");
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Refusal("Use a valid UTF-8 ScopeMint JSON backup.");
  }
  const envelope = z
    .object({
      format: z.literal("scopemint.workspace"),
      schema: z.literal(1),
      exportedAt: instant,
      data: z.unknown(),
    })
    .strict()
    .parse(value);
  return validateWorkspace(envelope.data);
}
