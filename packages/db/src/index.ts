import { randomUUID } from "node:crypto";
import type {
  Vehicle, VehicleSettings, VehicleProfilePatch, ServiceRecord, FaultEntry, FaultLog,
  DtcEntry, ObdSession, ObdDtc, CodingSnapshot,
  ServiceRecordInput, FaultLogInput, ObdSessionInput, ObdDtcInput, CodingSnapshotInput, PartNamePatch,
} from "@porsche981/domain";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { ObdStore } from "./obd-store.js";
import { CodingTesterIdentityStore } from "./coding-tester-identity.js";
export type {
  Vehicle, VehicleSettings, VehicleProfilePatch, ServiceRecord, FaultEntry, FaultLog,
  DtcEntry, ObdSession, ObdDtc, CodingSnapshot,
  AftermarketQuote,
} from "@porsche981/domain";
export type { CodingTesterIdentity } from "./coding-tester-identity.js";
import {
  applyMileageSet,
  catalogPriceNoteLooksSafe,
  compactOem,
  computeInterval,
  getVehicleProfile,
  isVehicleProfileId,
  parseIntervalKind,
  resolveRoofCode,
  resolveVehicleProfile,
  type MaintenanceSnapshot,
  isOemPlaceholderName,
  type AftermarketQuote,
  type BundledPart,
  type IntervalResult,
} from "@porsche981/domain";
import {
  BUNDLED_CATALOG_HASH_KEY,
  loadBundledCatalog,
} from "./bundled-catalog.js";

export type Part = { id: number } & Omit<BundledPart, "seedNameZh">;

type IntervalPart = Pick<Part, "id" | "name_zh" | "notes" | "interval_km" | "interval_months">;

function intervalFor(v: Vehicle, part: IntervalPart, last?: ServiceRecord): IntervalResult {
  return computeInterval({
    nowKm: v.current_km,
    replacedAtKm: last?.odometer_km ?? null,
    replacedAtDate: last?.replaced_at ?? null,
    intervalKm: part.interval_km,
    intervalMonths: part.interval_months,
    avgKmPerDay: v.avg_km_per_day,
  });
}

function normalizeAftermarketQuotes(parsed: unknown): AftermarketQuote[] | null {
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const out: AftermarketQuote[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const brand = String((item as { brand?: unknown }).brand ?? "").trim();
    const price = Number((item as { price?: unknown }).price);
    if (!brand || !Number.isFinite(price)) continue;
    out.push({ brand, price });
  }
  return out.length ? out : null;
}

export function parseAftermarketQuotes(raw: unknown): AftermarketQuote[] | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string") return null;
  try {
    return normalizeAftermarketQuotes(JSON.parse(raw));
  } catch {
    return null;
  }
}

function serializeAftermarketQuotes(
  quotes: AftermarketQuote[] | null | undefined,
): string | null {
  if (!quotes?.length) return null;
  return JSON.stringify(quotes);
}

function currencyOfNote(note: string | null | undefined): string | null {
  const m = /(?:^|;\s*)currency=([A-Za-z]{3})\b/i.exec(note || "");
  return m ? m[1]!.toUpperCase() : null;
}

function hasPriceAmounts(p: {
  oem_price: number | null;
  aftermarket_price: number | null;
  aftermarket_quotes: AftermarketQuote[] | null;
}): boolean {
  return (
    p.oem_price != null ||
    p.aftermarket_price != null ||
    Boolean(p.aftermarket_quotes?.length)
  );
}

function oemIdentityMismatch(existing: Part, bundled: BundledPart): boolean {
  const a = compactOem(existing.oem_number);
  const b = compactOem(bundled.oem_number);
  return Boolean(a && b && a !== b);
}

function canApplyPriceGroup(existing: Part, bundled: BundledPart): boolean {
  if (hasPriceAmounts(existing)) return false;
  const eCur = currencyOfNote(existing.price_note);
  const bCur = currencyOfNote(bundled.price_note);
  if (eCur && bCur && eCur !== bCur) return false;
  if (
    existing.price_note?.trim() &&
    !catalogPriceNoteLooksSafe(existing.price_note)
  ) {
    return false;
  }
  return true;
}

function canUpgradeNameZh(existing: Part, bundled: BundledPart): boolean {
  const next = bundled.name_zh?.trim();
  if (!next) return false;
  if (existing.name_zh === next) return false;
  if (isOemPlaceholderName(existing.name_zh, existing.oem_number)) return true;
  if (bundled.seedNameZh && existing.name_zh === bundled.seedNameZh) return true;
  return false;
}

function canUpgradeNameEn(existing: Part, bundled: BundledPart): boolean {
  const next = bundled.name_en?.trim();
  if (!next) return false;
  if ((existing.name_en || "") === next) return false;
  if (!existing.name_en?.trim()) return true;
  return isOemPlaceholderName(existing.name_en, existing.oem_number);
}

/** Cheapest alternate quote — mirrors legacy single `aftermarket_price`. */
export function deriveAftermarketPrice(
  quotes: AftermarketQuote[] | null | undefined,
): number | null {
  if (!quotes?.length) return null;
  let min = quotes[0]!.price;
  for (const q of quotes) {
    if (q.price < min) min = q.price;
  }
  return min;
}

function mapPartRow(row: Record<string, unknown>): Part {
  return {
    ...(row as Omit<
      Part,
      "aftermarket_quotes" | "generation" | "name_en" | "petka_note" | "pr_label"
    >),
    name_en:
      row.name_en == null || row.name_en === ""
        ? null
        : String(row.name_en),
    petka_note:
      row.petka_note == null || row.petka_note === ""
        ? null
        : String(row.petka_note),
    pr_label:
      row.pr_label == null || row.pr_label === ""
        ? null
        : String(row.pr_label),
    generation:
      row.generation == null || row.generation === ""
        ? null
        : String(row.generation),
    aftermarket_quotes: parseAftermarketQuotes(row.aftermarket_quotes),
  };
}

/** Mileage change audit — setMileage records every write (up or down). */
export type MileageAudit = {
  id: number;
  previous_km: number;
  new_km: number;
  reason: string;
  created_at: string;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS vehicle (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  year INTEGER NOT NULL,
  model TEXT NOT NULL,
  trim TEXT NOT NULL,
  chassis TEXT NOT NULL,
  vin TEXT,
  current_km INTEGER NOT NULL DEFAULT 0,
  avg_km_per_day REAL,
  paint_name TEXT,
  paint_code TEXT,
  interior TEXT,
  top TEXT,
  profile_id TEXT,
  body_style TEXT,
  transmission TEXT,
  brakes TEXT,
  options_note TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mileage_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  previous_km INTEGER NOT NULL,
  new_km INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name_zh TEXT NOT NULL,
  oem_number TEXT,
  system TEXT NOT NULL,
  generation TEXT,
  interval_km INTEGER,
  interval_months INTEGER,
  oem_price REAL,
  aftermarket_price REAL,
  price_note TEXT,
  price_as_of TEXT,
  locator_hotspot TEXT,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS parts_maintenance ON parts(system, name_zh)
  WHERE interval_km IS NOT NULL OR interval_months IS NOT NULL;

CREATE TABLE IF NOT EXISTS service_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  part_id INTEGER REFERENCES parts(id),
  title TEXT NOT NULL,
  replaced_at TEXT NOT NULL,
  odometer_km INTEGER NOT NULL,
  brand TEXT,
  cost REAL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS coding_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  system TEXT NOT NULL,
  function_name TEXT NOT NULL,
  sub_function TEXT,
  before_value TEXT NOT NULL,
  after_value TEXT NOT NULL,
  note TEXT,
  odometer_km INTEGER NOT NULL,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fault_kb (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symptom TEXT NOT NULL,
  likely_causes TEXT NOT NULL,
  checks TEXT NOT NULL,
  related_part_sku TEXT
);

CREATE TABLE IF NOT EXISTS fault_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  logged_at TEXT NOT NULL,
  odometer_km INTEGER NOT NULL,
  symptom TEXT NOT NULL,
  area_hypothesis TEXT,
  action TEXT,
  result TEXT,
  closed INTEGER NOT NULL DEFAULT 0,
  related_part_sku TEXT,
  coding_snapshot_id INTEGER REFERENCES coding_snapshots(id)
);

CREATE TABLE IF NOT EXISTS dtc_kb (
  code TEXT PRIMARY KEY,
  title_zh TEXT NOT NULL,
  likely_causes TEXT NOT NULL,
  checks TEXT NOT NULL,
  related_part_sku TEXT
);

CREATE TABLE IF NOT EXISTS obd_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  odometer_km INTEGER,
  adapter TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS obd_dtcs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES obd_sessions(id),
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'manual',
  raw_json TEXT
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

type OptionalPartFields = "generation" | "aftermarket_quotes" | "name_en" | "petka_note" | "pr_label";
type PartDraft = Omit<Part, "id" | OptionalPartFields> & Partial<Pick<Part, OptionalPartFields>>;

export type SeedPayload = {
  parts: PartDraft[];
  faults: Array<Omit<FaultEntry, "id">>;
  dtcs?: DtcEntry[];
};

export class GarageDb {
  private readonly catalogSession = randomUUID();
  readonly db: DatabaseSync;
  readonly obd: ObdStore;
  readonly codingTesterIdentity: CodingTesterIdentityStore;

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(SCHEMA);
    this.ensureVehicleColumns();
    this.ensurePartsColumns();
    this.migrateAftermarketQuotes();
    this.ensureVehicle();
    this.obd = new ObdStore(this.db);
    this.codingTesterIdentity = new CodingTesterIdentityStore(this.db);
  }

  private ensurePartsColumns() {
    const cols = this.db.prepare("PRAGMA table_info(parts)").all() as Array<{
      name: string;
    }>;
    const names = new Set(cols.map((c) => c.name));
    if (!names.has("aftermarket_quotes")) {
      this.db.exec(`ALTER TABLE parts ADD COLUMN aftermarket_quotes TEXT`);
    }
    if (!names.has("generation")) {
      this.db.exec(`ALTER TABLE parts ADD COLUMN generation TEXT`);
    }
    if (!names.has("name_en")) {
      this.db.exec(`ALTER TABLE parts ADD COLUMN name_en TEXT`);
    }
    if (!names.has("petka_note")) {
      this.db.exec(`ALTER TABLE parts ADD COLUMN petka_note TEXT`);
    }
    if (!names.has("pr_label")) {
      this.db.exec(`ALTER TABLE parts ADD COLUMN pr_label TEXT`);
    }
  }

  /** Seed quotes from legacy `aftermarket_price` (Design911). */
  private migrateAftermarketQuotes() {
    const rows = this.db
      .prepare(
        `SELECT id, aftermarket_price, aftermarket_quotes FROM parts WHERE aftermarket_price IS NOT NULL`,
      )
      .all() as Array<{
      id: number;
      aftermarket_price: number;
      aftermarket_quotes: string | null;
    }>;
    const update = this.db.prepare(
      `UPDATE parts SET aftermarket_quotes = ? WHERE id = ?`,
    );
    for (const row of rows) {
      if (parseAftermarketQuotes(row.aftermarket_quotes)?.length) continue;
      update.run(
        JSON.stringify([{ brand: "Design911", price: row.aftermarket_price }]),
        row.id,
      );
    }
  }

  /** ALTER existing DBs that predate paint/interior/top/profile columns. */
  private ensureVehicleColumns() {
    const cols = this.db.prepare("PRAGMA table_info(vehicle)").all() as Array<{
      name: string;
    }>;
    const names = new Set(cols.map((c) => c.name));
    for (const col of [
      "paint_name",
      "paint_code",
      "interior",
      "top",
      "profile_id",
      "body_style",
      "transmission",
      "brakes",
      "options_note",
    ] as const) {
      if (!names.has(col)) {
        this.db.exec(`ALTER TABLE vehicle ADD COLUMN ${col} TEXT`);
      }
    }
  }

  close() {
    this.db.close();
  }

  private ensureVehicle() {
    const row = this.db.prepare("SELECT id FROM vehicle WHERE id = 1").get();
    if (!row) {
      this.db
        .prepare(
          `INSERT INTO vehicle (id, year, model, trim, chassis, vin, current_km, avg_km_per_day, profile_id, body_style, transmission, brakes, updated_at)
           VALUES (1, 2014, 'Boxster', 'S', '981', NULL, 0, NULL, '981-boxster-s', 'roadster', 'pdk', 'iron', ?)`,
        )
        .run(new Date().toISOString());
    }
  }

  getVehicle(): Vehicle {
    return this.db.prepare("SELECT * FROM vehicle WHERE id = 1").get() as Vehicle;
  }

  setMileage(nextKm: number, reason = "user_update"): Vehicle {
    const v = this.getVehicle();
    const applied = applyMileageSet(nextKm);
    if (!applied.ok) {
      throw new Error(`mileage_invalid:${nextKm}`);
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO mileage_audit (previous_km, new_km, reason, created_at) VALUES (?, ?, ?, ?)`,
      )
      .run(v.current_km, nextKm, reason, now);
    this.db
      .prepare(`UPDATE vehicle SET current_km = ?, updated_at = ? WHERE id = 1`)
      .run(nextKm, now);
    return this.getVehicle();
  }

  setAvgKmPerDay(avg: number | null): Vehicle {
    this.db
      .prepare(`UPDATE vehicle SET avg_km_per_day = ?, updated_at = ? WHERE id = 1`)
      .run(avg, new Date().toISOString());
    return this.getVehicle();
  }

  setVin(vin: string | null): Vehicle {
    this.db
      .prepare(`UPDATE vehicle SET vin = ?, updated_at = ? WHERE id = 1`)
      .run(vin, new Date().toISOString());
    return this.getVehicle();
  }

  setVehicleSettings(settings: VehicleSettings): Vehicle {
    const paint_name = settings.paint_name?.trim() || null;
    const paint_code = settings.paint_code?.trim() || null;
    const interior = settings.interior?.trim() || null;
    const top = settings.top?.trim() || null;
    this.db
      .prepare(
        `UPDATE vehicle SET paint_name = ?, paint_code = ?, interior = ?, top = ?, updated_at = ? WHERE id = 1`,
      )
      .run(paint_name, paint_code, interior, top, new Date().toISOString());
    return this.getVehicle();
  }

  setVehicleProfile(input: VehicleProfilePatch): Vehicle {
    if (!isVehicleProfileId(input?.profile_id)) {
      throw new Error(`vehicle_profile_unknown:${input?.profile_id}`);
    }
    const current = this.getVehicle();
    const prevProfile = resolveVehicleProfile(current);
    const nextProfile = getVehicleProfile(input.profile_id);
    const nextTop =
      prevProfile.roofKind !== nextProfile.roofKind
        ? nextProfile.defaultTop
        : current.top
          ? resolveRoofCode(nextProfile.id, current.top)
          : null;
    const nextYear =
      Number.isInteger(input.year) &&
      (input.year as number) >= 1960 &&
      (input.year as number) <= 2100
        ? (input.year as number)
        : nextProfile.year;
    const bodyStyle = input.body_style?.trim() || nextProfile.bodyStyle;
    const transmission = input.transmission?.trim() || nextProfile.transmission;
    const brakes = input.brakes?.trim() || nextProfile.brakes;
    const optionsNote =
      input.options_note === undefined
        ? (current.options_note ?? null)
        : input.options_note?.trim() || null;
    this.db
      .prepare(
        `UPDATE vehicle
         SET profile_id = ?, year = ?, model = ?, trim = ?, chassis = ?,
             body_style = ?, transmission = ?, brakes = ?, options_note = ?, top = ?, updated_at = ?
         WHERE id = 1`,
      )
      .run(
        nextProfile.id,
        nextYear,
        nextProfile.model,
        nextProfile.trim,
        nextProfile.chassis,
        bodyStyle,
        transmission,
        brakes,
        optionsNote,
        nextTop,
        new Date().toISOString(),
      );
    return this.getVehicle();
  }

  catalogSnapshot(knownVersion?: string) {
    const { local, external } = this.db.prepare(
      "SELECT total_changes() AS local, data_version AS external FROM pragma_data_version",
    ).get()!;
    const version = `${this.catalogSession}:${local}:${external}`;
    return version === knownVersion ? null : { version, parts: this.listParts() };
  }

  listParts(): Part[] {
    return (
      this.db.prepare("SELECT * FROM parts ORDER BY system, name_zh").all() as Array<
        Record<string, unknown>
      >
    ).map(mapPartRow);
  }

  getPart(id: number): Part | undefined {
    const row = this.db
      .prepare("SELECT * FROM parts WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapPartRow(row) : undefined;
  }

  getPartBySku(sku: string): Part | undefined {
    const row = this.db
      .prepare("SELECT * FROM parts WHERE sku = ?")
      .get(sku) as Record<string, unknown> | undefined;
    return row ? mapPartRow(row) : undefined;
  }

  /** 更新名称/OEM 列；undefined 表示不改该列。 */
  updatePartNames(sku: string, patch: PartNamePatch): Part | undefined {
    const existing = this.getPartBySku(sku);
    if (!existing) return undefined;
    const name_en =
      patch.name_en !== undefined
        ? patch.name_en?.trim() || null
        : existing.name_en;
    const name_zh =
      patch.name_zh !== undefined
        ? (patch.name_zh?.trim() || existing.name_zh)
        : existing.name_zh;
    const oem_number =
      patch.oem_number !== undefined
        ? patch.oem_number?.trim() || null
        : existing.oem_number;
    const petka_note =
      patch.petka_note !== undefined
        ? patch.petka_note?.trim() || null
        : existing.petka_note;
    const pr_label =
      patch.pr_label !== undefined
        ? patch.pr_label?.trim() || null
        : existing.pr_label;
    this.db
      .prepare(
        `UPDATE parts SET name_en = ?, name_zh = ?, oem_number = ?, petka_note = ?, pr_label = ? WHERE sku = ?`,
      )
      .run(name_en, name_zh, oem_number, petka_note, pr_label, sku);
    return this.getPartBySku(sku);
  }

  private partWriter() {
    const lookup = this.db.prepare("SELECT generation FROM parts WHERE sku = ?");
    const write = this.db.prepare(
      `INSERT INTO parts (
        sku, name_zh, oem_number, system, generation, interval_km, interval_months,
        oem_price, aftermarket_price, aftermarket_quotes, price_note, price_as_of, locator_hotspot, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sku) DO UPDATE SET
        name_zh = excluded.name_zh,
        oem_number = excluded.oem_number,
        system = excluded.system,
        generation = excluded.generation,
        interval_km = excluded.interval_km,
        interval_months = excluded.interval_months,
        oem_price = excluded.oem_price,
        aftermarket_price = excluded.aftermarket_price,
        aftermarket_quotes = CASE WHEN ? THEN excluded.aftermarket_quotes ELSE parts.aftermarket_quotes END,
        price_note = excluded.price_note,
        price_as_of = excluded.price_as_of,
        locator_hotspot = excluded.locator_hotspot,
        notes = excluded.notes`,
    );
    return (draft: PartDraft) => {
      const existing = lookup.get(draft.sku);
      const generation = draft.generation === undefined
        ? existing?.generation || null
        : draft.generation?.trim() || null;
      const quotes = normalizeAftermarketQuotes(draft.aftermarket_quotes);
      write.run(
        draft.sku, draft.name_zh, draft.oem_number, draft.system, generation,
        draft.interval_km, draft.interval_months, draft.oem_price,
        deriveAftermarketPrice(quotes) ?? draft.aftermarket_price,
        serializeAftermarketQuotes(quotes), draft.price_note, draft.price_as_of,
        draft.locator_hotspot, draft.notes, Number(draft.aftermarket_quotes !== undefined),
      );
      return { sku: draft.sku, inserted: !existing };
    };
  }

  upsertPart(draft: PartDraft) {
    return this.partWriter()(draft);
  }

  upsertParts(drafts: PartDraft[]) {
    const write = this.partWriter();
    let inserted = 0;
    let updated = 0;
    this.db.exec("BEGIN");
    try {
      for (const d of drafts) {
        const r = write(d);
        if (r.inserted) inserted++;
        else updated++;
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return { inserted, updated };
  }

  updatePartPrices(
    id: number,
    oem_price: number | null,
    aftermarket_price: number | null,
    price_note: string | null,
    price_as_of: string | null,
    aftermarket_quotes?: AftermarketQuote[] | null,
  ): Part {
    if (aftermarket_quotes !== undefined) {
      const normalized = normalizeAftermarketQuotes(aftermarket_quotes);
      const amPrice = deriveAftermarketPrice(normalized);
      this.db
        .prepare(
          `UPDATE parts SET oem_price = ?, aftermarket_price = ?, aftermarket_quotes = ?, price_note = ?, price_as_of = ? WHERE id = ?`,
        )
        .run(
          oem_price,
          amPrice,
          serializeAftermarketQuotes(normalized),
          price_note,
          price_as_of,
          id,
        );
    } else {
      this.db
        .prepare(
          `UPDATE parts SET oem_price = ?, aftermarket_price = ?, price_note = ?, price_as_of = ? WHERE id = ?`,
        )
        .run(oem_price, aftermarket_price, price_note, price_as_of, id);
    }
    return this.getPart(id)!;
  }

  addServiceRecord(input: ServiceRecordInput): ServiceRecord {
    const info = this.db
      .prepare(
        `INSERT INTO service_records (part_id, title, replaced_at, odometer_km, brand, cost, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.part_id ?? null,
        input.title,
        input.replaced_at,
        input.odometer_km,
        input.brand ?? null,
        input.cost ?? null,
        input.notes ?? null,
      );
    return this.db
      .prepare("SELECT * FROM service_records WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as ServiceRecord;
  }

  listServiceRecords(): ServiceRecord[] {
    return this.db
      .prepare("SELECT * FROM service_records ORDER BY replaced_at DESC, id DESC")
      .all() as ServiceRecord[];
  }

  deleteServiceRecord(id: number): { ok: true } {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) {
      throw new Error(`service_record_invalid:${id}`);
    }
    const info = this.db
      .prepare("DELETE FROM service_records WHERE id = ?")
      .run(n);
    if (!info.changes) throw new Error(`service_record_not_found:${n}`);
    return { ok: true };
  }

  latestServiceForPart(partId: number): ServiceRecord | undefined {
    return this.db
      .prepare(
        `SELECT * FROM service_records WHERE part_id = ? ORDER BY replaced_at DESC, id DESC LIMIT 1`,
      )
      .get(partId) as ServiceRecord | undefined;
  }

  partIntervalStatus(partId: number): IntervalResult | null {
    const part = this.getPart(partId);
    return part ? intervalFor(this.getVehicle(), part, this.latestServiceForPart(partId)) : null;
  }

  getMaintenance(): MaintenanceSnapshot {
    const vehicle = this.getVehicle();
    const records = this.db.prepare(`
      SELECT r.*, p.name_zh AS part_name FROM service_records r
      LEFT JOIN parts p ON p.id = r.part_id
      ORDER BY r.replaced_at DESC, r.id DESC
    `).all() as MaintenanceSnapshot["records"];
    const latest = new Map<number, ServiceRecord>();
    for (const r of records) {
      if (r.part_id != null && !latest.has(r.part_id)) latest.set(r.part_id, r);
    }
    const profile = resolveVehicleProfile(vehicle);
    const rows = (
      profile.generation === "991"
        ? this.db.prepare(`
      SELECT id, name_zh, notes, interval_km, interval_months FROM parts
      WHERE (interval_km IS NOT NULL OR interval_months IS NOT NULL)
        AND (generation = '991' OR sku LIKE '991-%')
      ORDER BY system, name_zh
    `)
        : this.db.prepare(`
      SELECT id, name_zh, notes, interval_km, interval_months FROM parts
      WHERE (interval_km IS NOT NULL OR interval_months IS NOT NULL)
        AND (generation IS NULL OR generation = '981')
        AND sku NOT LIKE '991-%'
        AND sku NOT IN ('tire-fl', 'fuel-filter', 'cabin-filter')
      ORDER BY system, name_zh
    `)
    ).all() as IntervalPart[];
    const parts = rows.map(p => ({
      id: p.id, name_zh: p.name_zh, soft: parseIntervalKind(p.notes) === "soft",
      interval: intervalFor(vehicle, p, latest.get(p.id)),
    }));
    return { vehicle, parts, records };
  }

  seedIfEmpty(payload: SeedPayload) {
    const count = this.db.prepare("SELECT COUNT(*) AS c FROM parts").get() as {
      c: number;
    };
    if (count.c > 0) return { seeded: false };

    const insertPart = this.db.prepare(
      `INSERT INTO parts (sku, name_zh, oem_number, system, interval_km, interval_months,
        oem_price, aftermarket_price, price_note, price_as_of, locator_hotspot, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertFault = this.db.prepare(
      `INSERT INTO fault_kb (symptom, likely_causes, checks, related_part_sku)
       VALUES (?, ?, ?, ?)`,
    );

    this.db.exec("BEGIN");
    try {
      for (const p of payload.parts) {
        insertPart.run(
          p.sku,
          p.name_zh,
          p.oem_number,
          p.system,
          p.interval_km,
          p.interval_months,
          p.oem_price,
          p.aftermarket_price,
          p.price_note,
          p.price_as_of,
          p.locator_hotspot,
          p.notes,
        );
      }
      for (const f of payload.faults) {
        insertFault.run(
          f.symptom,
          f.likely_causes,
          f.checks,
          f.related_part_sku,
        );
      }
      if (payload.dtcs?.length) {
        this.insertDtcs(payload.dtcs);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return { seeded: true, parts: payload.parts.length, faults: payload.faults.length };
  }

  private insertDtcs(dtcs: DtcEntry[]) {
    const insert = this.db.prepare(
      `INSERT INTO dtc_kb (code, title_zh, likely_causes, checks, related_part_sku)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const d of dtcs) {
      insert.run(
        d.code.toUpperCase(),
        d.title_zh,
        d.likely_causes,
        d.checks,
        d.related_part_sku,
      );
    }
  }

  /** Seed dtc_kb when empty (existing DBs that already have parts). */
  seedDtcIfEmpty(dtcs: DtcEntry[]) {
    const count = this.db.prepare("SELECT COUNT(*) AS c FROM dtc_kb").get() as {
      c: number;
    };
    if (count.c > 0) return { seeded: false };
    this.db.exec("BEGIN");
    try {
      this.insertDtcs(dtcs);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return { seeded: true, dtcs: dtcs.length };
  }

  /** Insert bootstrap codes missing from dtc_kb (existing DBs after seed grow). */
  seedDtcMissing(dtcs: DtcEntry[]) {
    const existing = new Set(
      (
        this.db.prepare("SELECT code FROM dtc_kb").all() as { code: string }[]
      ).map((r) => r.code.toUpperCase()),
    );
    const missing = dtcs.filter((d) => !existing.has(d.code.toUpperCase()));
    if (!missing.length) return { inserted: 0 };
    this.db.exec("BEGIN");
    try {
      this.insertDtcs(missing);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return { inserted: missing.length };
  }

  searchDtc(prefix: string): DtcEntry[] {
    const p = String(prefix ?? "").trim().toUpperCase();
    if (!p) return this.listDtcs();
    return this.db
      .prepare(
        `SELECT code, title_zh, likely_causes, checks, related_part_sku
         FROM dtc_kb WHERE code LIKE ? || '%' ORDER BY code`,
      )
      .all(p) as DtcEntry[];
  }

  getDtcByCode(code: string): DtcEntry | undefined {
    const c = String(code ?? "").trim().toUpperCase();
    if (!c) return undefined;
    return this.db
      .prepare(
        `SELECT code, title_zh, likely_causes, checks, related_part_sku
         FROM dtc_kb WHERE code = ?`,
      )
      .get(c) as DtcEntry | undefined;
  }

  listDtcs(): DtcEntry[] {
    return this.db
      .prepare(
        `SELECT code, title_zh, likely_causes, checks, related_part_sku
         FROM dtc_kb ORDER BY code`,
      )
      .all() as DtcEntry[];
  }

  createObdSession(input: ObdSessionInput): ObdSession {
    const info = this.db
      .prepare(
        `INSERT INTO obd_sessions (started_at, odometer_km, adapter, note)
         VALUES (?, ?, ?, ?)`,
      )
      .run(
        input.started_at ?? new Date().toISOString(),
        input.odometer_km ?? null,
        input.adapter ?? null,
        input.note ?? null,
      );
    return this.db
      .prepare("SELECT * FROM obd_sessions WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as ObdSession;
  }

  addObdDtc(input: ObdDtcInput): ObdDtc {
    const sessionId = Number(input.session_id);
    const session = this.db
      .prepare("SELECT id FROM obd_sessions WHERE id = ?")
      .get(sessionId) as { id: number } | undefined;
    if (!session) throw new Error(`obd_session_not_found:${sessionId}`);
    const code = String(input.code ?? "").trim().toUpperCase();
    if (!code) throw new Error("obd_dtc_code_required");
    const info = this.db
      .prepare(
        `INSERT INTO obd_dtcs (session_id, code, status, raw_json)
         VALUES (?, ?, ?, ?)`,
      )
      .run(
        sessionId,
        code,
        input.status ?? "manual",
        input.raw_json ?? null,
      );
    return this.db
      .prepare("SELECT * FROM obd_dtcs WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as ObdDtc;
  }

  listObdSessions(): ObdSession[] {
    return this.db
      .prepare("SELECT * FROM obd_sessions WHERE id NOT IN (SELECT session_id FROM obd_acquisitions) ORDER BY started_at DESC, id DESC")
      .all() as ObdSession[];
  }

  listObdDtcs(sessionId: number): ObdDtc[] {
    const sid = Number(sessionId);
    return this.db
      .prepare(
        "SELECT * FROM obd_dtcs WHERE session_id = ? ORDER BY id ASC",
      )
      .all(sid) as ObdDtc[];
  }

  listFaults(): FaultEntry[] {
    return this.db.prepare("SELECT * FROM fault_kb ORDER BY id").all() as FaultEntry[];
  }

  addFaultLog(input: FaultLogInput): FaultLog {
    const closed = input.closed ? 1 : 0;
    let codingId: number | null = null;
    if (input.coding_snapshot_id != null) {
      const n = Number(input.coding_snapshot_id);
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error(`coding_snapshot_invalid:${input.coding_snapshot_id}`);
      }
      const snap = this.db
        .prepare("SELECT id FROM coding_snapshots WHERE id = ?")
        .get(n) as { id: number } | undefined;
      if (!snap) throw new Error(`coding_snapshot_not_found:${n}`);
      codingId = n;
    }
    const info = this.db
      .prepare(
        `INSERT INTO fault_logs
          (logged_at, odometer_km, symptom, area_hypothesis, action, result,
           closed, related_part_sku, coding_snapshot_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.logged_at,
        input.odometer_km,
        input.symptom,
        input.area_hypothesis ?? null,
        input.action ?? null,
        input.result ?? null,
        closed,
        input.related_part_sku ?? null,
        codingId,
      );
    return this.db
      .prepare("SELECT * FROM fault_logs WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as FaultLog;
  }

  listFaultLogs(): FaultLog[] {
    return this.db
      .prepare(
        `SELECT * FROM fault_logs
         ORDER BY closed ASC, logged_at DESC, id DESC`,
      )
      .all() as FaultLog[];
  }

  closeFaultLog(id: number): FaultLog {
    const row = this.db
      .prepare("SELECT * FROM fault_logs WHERE id = ?")
      .get(id) as FaultLog | undefined;
    if (!row) throw new Error(`fault_log_not_found:${id}`);
    this.db.prepare("UPDATE fault_logs SET closed = 1 WHERE id = ?").run(id);
    return this.db
      .prepare("SELECT * FROM fault_logs WHERE id = ?")
      .get(id) as FaultLog;
  }

  addCodingSnapshot(input: CodingSnapshotInput): CodingSnapshot {
    const info = this.db
      .prepare(
        `INSERT INTO coding_snapshots
          (system, function_name, sub_function, before_value, after_value, note, odometer_km, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.system,
        input.function_name,
        input.sub_function ?? null,
        input.before_value,
        input.after_value,
        input.note ?? null,
        input.odometer_km,
        input.recorded_at,
      );
    return this.db
      .prepare("SELECT * FROM coding_snapshots WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as CodingSnapshot;
  }

  listCodingSnapshots(): CodingSnapshot[] {
    return this.db
      .prepare("SELECT * FROM coding_snapshots ORDER BY recorded_at DESC, id DESC")
      .all() as CodingSnapshot[];
  }

  getMeta(key: string): string | null {
    const row = this.db
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, value);
  }

  /**
   * Safe catalog merge: insert missing SKUs; fill empty prices/names;
   * never overwrite custom prices, mixed currency notes, intervals, locator,
   * vehicle, or service rows. Does not delete.
   */
  mergeBundledCatalog(
    rows: BundledPart[],
    sourceHash: string,
  ): {
    inserted: number;
    updated: number;
    unchanged: number;
    hash: string;
  } {
    let inserted = 0;
    let updated = 0;
    let unchanged = 0;
    this.db.exec("BEGIN");
    try {
      const insert = this.db.prepare(
        `INSERT INTO parts (
          sku, name_zh, name_en, oem_number, system, generation,
          interval_km, interval_months, oem_price, aftermarket_price,
          aftermarket_quotes, price_note, price_as_of, locator_hotspot, notes,
          petka_note, pr_label
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const updateSql = this.db.prepare(
        `UPDATE parts SET
          name_zh = ?, name_en = ?, oem_number = ?, generation = ?,
          oem_price = ?, aftermarket_price = ?, aftermarket_quotes = ?,
          price_note = ?, price_as_of = ?, notes = ?,
          petka_note = ?, pr_label = ?
         WHERE sku = ?`,
      );
      const lookup = this.db.prepare("SELECT * FROM parts WHERE sku = ?");
      for (const b of rows) {
        const row = lookup.get(b.sku);
        const existing = row && mapPartRow(row);
        if (!existing) {
          insert.run(
            b.sku,
            b.name_zh,
            b.name_en,
            b.oem_number,
            b.system,
            b.generation,
            b.interval_km,
            b.interval_months,
            b.oem_price,
            b.aftermarket_price,
            serializeAftermarketQuotes(b.aftermarket_quotes),
            b.price_note,
            b.price_as_of,
            b.locator_hotspot,
            b.notes,
            b.petka_note,
            b.pr_label,
          );
          inserted++;
          continue;
        }
        if (oemIdentityMismatch(existing, b)) {
          unchanged++;
          continue;
        }
        let name_zh = existing.name_zh;
        let name_en = existing.name_en;
        let oem_number = existing.oem_number;
        let generation = existing.generation;
        let oem_price = existing.oem_price;
        let aftermarket_price = existing.aftermarket_price;
        let quotes = existing.aftermarket_quotes;
        let price_note = existing.price_note;
        let price_as_of = existing.price_as_of;
        let notes = existing.notes;
        let petka_note = existing.petka_note;
        let pr_label = existing.pr_label;
        let dirty = false;

        if (canUpgradeNameZh(existing, b)) {
          name_zh = b.name_zh;
          dirty = true;
        }
        if (canUpgradeNameEn(existing, b)) {
          name_en = b.name_en;
          dirty = true;
        }
        const bundledOem = b.oem_number?.trim() || null;
        if (bundledOem) {
          if (!existing.oem_number) {
            oem_number = bundledOem;
            dirty = true;
          } else if (
            compactOem(existing.oem_number) === compactOem(bundledOem) &&
            existing.oem_number !== bundledOem
          ) {
            oem_number = bundledOem;
            dirty = true;
          }
        }
        if (!existing.generation && b.generation) {
          generation = b.generation;
          dirty = true;
        }
        if (canApplyPriceGroup(existing, b)) {
          oem_price = b.oem_price;
          aftermarket_price = b.aftermarket_price;
          quotes = b.aftermarket_quotes;
          price_note = b.price_note;
          price_as_of = b.price_as_of;
          dirty = true;
        }
        if (!existing.notes && b.notes) {
          notes = b.notes;
          dirty = true;
        }
        if (!existing.petka_note && b.petka_note) {
          petka_note = b.petka_note;
          dirty = true;
        }
        if (!existing.pr_label && b.pr_label) {
          pr_label = b.pr_label;
          dirty = true;
        }

        if (!dirty) {
          unchanged++;
          continue;
        }
        updateSql.run(
          name_zh,
          name_en,
          oem_number,
          generation,
          oem_price,
          aftermarket_price,
          serializeAftermarketQuotes(quotes),
          price_note,
          price_as_of,
          notes,
          petka_note,
          pr_label,
          b.sku,
        );
        updated++;
      }
      this.setMeta(BUNDLED_CATALOG_HASH_KEY, sourceHash);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return { inserted, updated, unchanged, hash: sourceHash };
  }

  applyLoadedCatalog(loaded: {
    rows: BundledPart[];
    sourceHash: string;
    zoneDrafts?: number;
    bulkDrafts?: number;
    epcUnique?: number;
  }): {
    skipped: boolean;
    inserted: number;
    updated: number;
    unchanged: number;
    hash: string;
    zoneDrafts?: number;
    bulkDrafts?: number;
    epcUnique?: number;
    rowCount: number;
  } {
    const skipped = this.getMeta(BUNDLED_CATALOG_HASH_KEY) === loaded.sourceHash;
    const stats = skipped
      ? { inserted: 0, updated: 0, unchanged: 0, hash: loaded.sourceHash }
      : this.mergeBundledCatalog(loaded.rows, loaded.sourceHash);
    return {
      skipped,
      ...stats,
      zoneDrafts: loaded.zoneDrafts,
      bulkDrafts: loaded.bulkDrafts,
      epcUnique: loaded.epcUnique,
      rowCount: loaded.rows.length,
    };
  }

  applyBundledCatalog(repoRoot: string) {
    return this.applyLoadedCatalog(loadBundledCatalog(repoRoot));
  }
}

export { loadBundledCatalog, BUNDLED_CATALOG_HASH_KEY } from "./bundled-catalog.js";

export function defaultDbPath(): string {
  const appData =
    process.env.APPDATA ||
    process.env.HOME ||
    process.env.USERPROFILE ||
    ".";
  return path.join(appData, "porsche981", "garage.db");
}
