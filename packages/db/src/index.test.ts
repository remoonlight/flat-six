import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { GarageDb } from "./index.js";

const tempDbs: string[] = [];

function openTempDb(): GarageDb {
  const dbPath = path.join(
    os.tmpdir(),
    `porsche981-db-test-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`,
  );
  tempDbs.push(dbPath);
  return new GarageDb(dbPath);
}

afterEach(() => {
  while (tempDbs.length) {
    const p = tempDbs.pop()!;
    try {
      fs.unlinkSync(p);
    } catch {
      /* */
    }
  }
});

describe("setVehicleSettings", () => {
  it("persists paint/interior/top and round-trips via getVehicle", () => {
    const db = openTempDb();
    const v = db.setVehicleSettings({
      paint_name: "Guards Red",
      paint_code: "L84A",
      interior: "A11",
      top: "A27",
    });
    expect(v.paint_name).toBe("Guards Red");
    expect(v.paint_code).toBe("L84A");
    expect(v.interior).toBe("A11");
    expect(v.top).toBe("A27");
    const again = db.getVehicle();
    expect(again.paint_name).toBe("Guards Red");
    db.close();
  });

  it("migrates legacy vehicle table without paint columns", () => {
    const dbPath = path.join(
      os.tmpdir(),
      `porsche981-db-legacy-${process.pid}-${Date.now()}.db`,
    );
    tempDbs.push(dbPath);
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE vehicle (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        year INTEGER NOT NULL,
        model TEXT NOT NULL,
        trim TEXT NOT NULL,
        chassis TEXT NOT NULL,
        vin TEXT,
        current_km INTEGER NOT NULL DEFAULT 0,
        avg_km_per_day REAL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO vehicle (id, year, model, trim, chassis, vin, current_km, updated_at)
      VALUES (1, 2014, 'Boxster', 'S', '981', NULL, 0, '2026-01-01T00:00:00.000Z');
    `);
    legacy.close();
    const db = new GarageDb(dbPath);
    db.setVehicleSettings({
      paint_name: "Mahogany Metallic",
      paint_code: null,
      interior: "7J0",
      top: "A27",
    });
    expect(db.getVehicle().paint_name).toBe("Mahogany Metallic");
    db.close();
  });
});

describe("setVehicleProfile", () => {
  it("switches between 981 and 991.1 while preserving mileage, vin, and paint", () => {
    const db = openTempDb();
    db.setMileage(62_000);
    db.setVin("WP0AB2A99DS123456");
    db.setVehicleSettings({
      paint_name: "GT Silver Metallic",
      paint_code: "LM7Z",
      interior: "A11",
      top: "A27",
    });

    const p991 = db.setVehicleProfile({
      profile_id: "991.1-carrera-s",
      options_note: "PASM, Sport Chrono",
    });
    expect(p991.profile_id).toBe("991.1-carrera-s");
    expect(p991.year).toBe(2012);
    expect(p991.model).toBe("911");
    expect(p991.trim).toBe("Carrera S");
    expect(p991.chassis).toBe("991.1");
    expect(p991.body_style).toBe("coupe");
    expect(p991.transmission).toBe("pdk");
    expect(p991.brakes).toBe("iron");
    expect(p991.options_note).toBe("PASM, Sport Chrono");
    expect(p991.top).toBe("651");
    expect(p991.current_km).toBe(62_000);
    expect(p991.vin).toBe("WP0AB2A99DS123456");
    expect(p991.paint_name).toBe("GT Silver Metallic");

    const back = db.setVehicleProfile({ profile_id: "981-boxster-s" });
    expect(back.profile_id).toBe("981-boxster-s");
    expect(back.chassis).toBe("981");
    expect(back.top).toBe("A27");
    expect(back.options_note).toBe("PASM, Sport Chrono");
    db.close();
  });

  it("scopes getMaintenance() to active 981 vs 991.1 profile", () => {
    const db = openTempDb();
    const ins = db.db.prepare(
      `INSERT INTO parts (sku, name_zh, oem_number, system, generation, interval_km, interval_months, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("oil-filter", "机油滤清器", "9A1.107.224.00", "发动机", "981", 10000, 12, null);
    ins.run("air-filter", "空气滤清器", "981.110.130.00", "发动机", "981", 30000, 24, null);
    ins.run("991-air-filter", "空气滤清器", "991.110.130.00", "发动机", "991", 30000, 24, null);
    ins.run("991-front-brake-pads", "前刹车片", "991.351.939.03", "制动", "991", 30000, null, "interval_kind=soft; 铸铁");
    ins.run("991-tpms-sensor", "胎压传感器(TPM 433MHz)", "997.606.021.20", "底盘", "991", null, 72, "interval_kind=soft");

    const m981 = db.getMaintenance();
    expect(m981.parts.map((p) => p.name_zh)).toEqual(["机油滤清器", "空气滤清器"]);

    db.setVehicleProfile({ profile_id: "991.1-carrera-s" });
    const m991 = db.getMaintenance();
    expect(m991.parts.map((p) => p.name_zh)).toEqual([
      "前刹车片",
      "空气滤清器",
      "胎压传感器(TPM 433MHz)",
    ]);
    expect(m991.parts.find((p) => p.name_zh === "前刹车片")?.soft).toBe(true);
    db.close();
  });

  it("rejects unknown profile_id and migrates legacy vehicle rows", () => {
    const dbPath = path.join(
      os.tmpdir(),
      `porsche981-db-profile-legacy-${process.pid}-${Date.now()}.db`,
    );
    tempDbs.push(dbPath);
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE vehicle (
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
        updated_at TEXT NOT NULL
      );
      INSERT INTO vehicle (id, year, model, trim, chassis, vin, current_km, updated_at)
      VALUES (1, 2014, 'Boxster', 'S', '981', NULL, 1000, '2026-01-01T00:00:00.000Z');
    `);
    legacy.close();
    const db = new GarageDb(dbPath);
    expect(() => db.setVehicleProfile({ profile_id: "997.2" })).toThrow(
      "vehicle_profile_unknown:997.2",
    );
    const updated = db.setVehicleProfile({ profile_id: "991.1-carrera-s" });
    expect(updated.chassis).toBe("991.1");
    expect(updated.current_km).toBe(1000);
    db.close();
  });

  it("preserves user records, coding, fault logs, custom prices, and tracks 991.1 service intervals", () => {
    const db = openTempDb();
    const ins = db.db.prepare(
      `INSERT INTO parts (sku, name_zh, oem_number, system, generation, interval_km, interval_months, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("oil-filter", "机油滤清器", "9A1.107.224.00", "发动机", "981", 10000, 12, null);
    ins.run("991-air-filter", "空气滤清器", "991.110.130.00", "发动机", "991", 30000, 24, null);
    const air991 = db.getPartBySku("991-air-filter")!;
    db.updatePartPrices(air991.id, 666, null, "currency=CNY; petka_verified=0", "2026-12-01");
    db.setMileage(50_000);
    db.addServiceRecord({
      part_id: air991.id,
      title: "991 空滤更换",
      replaced_at: "2026-10-01",
      odometer_km: 45_000,
      brand: "Mahle",
      cost: 700,
    });
    db.addCodingSnapshot({
      system: "cluster",
      function_name: "显示真实水温",
      before_value: "off",
      after_value: "on",
      odometer_km: 50_000,
      recorded_at: "2026-10-01",
    });
    db.addFaultLog({
      logged_at: "2026-10-01",
      odometer_km: 50_000,
      symptom: "测试故障日志保留",
    });

    const p2013 = db.setVehicleProfile({
      profile_id: "991.1-carrera-s",
      year: 2013,
      options_note: "640 Sport Chrono",
    });
    expect(p2013.year).toBe(2013);
    expect(p2013.options_note).toBe("640 Sport Chrono");

    const invalidYear = db.setVehicleProfile({
      profile_id: "991.1-carrera-s",
      year: 1800,
    });
    expect(invalidYear.year).toBe(2012);
    expect(invalidYear.options_note).toBe("640 Sport Chrono");

    const clearedNote = db.setVehicleProfile({
      profile_id: "991.1-carrera-s",
      options_note: "",
    });
    expect(clearedNote.options_note).toBeNull();

    let maint = db.getMaintenance();
    expect(maint.parts).toHaveLength(1);
    expect(maint.parts[0]?.interval.status).toBe("ok");
    expect(maint.parts[0]?.interval.remainingKm).toBe(25_000);

    db.setMileage(80_000);
    maint = db.getMaintenance();
    expect(maint.parts[0]?.interval.status).toBe("overdue");

    db.setVehicleProfile({ profile_id: "981-boxster-s" });
    expect(db.getPartBySku("991-air-filter")?.oem_price).toBe(666);
    expect(db.listServiceRecords()).toHaveLength(1);
    expect(db.listCodingSnapshots()).toHaveLength(1);
    expect(db.listFaultLogs()).toHaveLength(1);
    expect(db.getVehicle().current_km).toBe(80_000);
    db.close();
  });
});

describe("setMileage", () => {
  it("allows increase, same km, and decrease", () => {
    const db = openTempDb();
    expect(db.setMileage(45_000).current_km).toBe(45_000);
    expect(db.setMileage(45_000).current_km).toBe(45_000);
    expect(db.setMileage(50_000).current_km).toBe(50_000);
    expect(db.setMileage(40_000).current_km).toBe(40_000);
    db.close();
  });
});

describe("addFaultLog", () => {
  it("rejects invalid coding_snapshot_id", () => {
    const db = openTempDb();
    const base = {
      logged_at: "2026-07-31",
      odometer_km: 50_000,
      symptom: "test",
    };
    expect(() =>
      db.addFaultLog({ ...base, coding_snapshot_id: 0 }),
    ).toThrow(/coding_snapshot_invalid/);
    expect(() =>
      db.addFaultLog({ ...base, coding_snapshot_id: -1 }),
    ).toThrow(/coding_snapshot_invalid/);
    expect(() =>
      db.addFaultLog({ ...base, coding_snapshot_id: 999 }),
    ).toThrow(/coding_snapshot_not_found/);
    db.close();
  });

  it("accepts null coding_snapshot_id", () => {
    const db = openTempDb();
    const row = db.addFaultLog({
      logged_at: "2026-07-31",
      odometer_km: 50_000,
      symptom: "noise",
      coding_snapshot_id: null,
    });
    expect(row.coding_snapshot_id).toBeNull();
    db.close();
  });
});

describe("partIntervalStatus no_baseline", () => {
  it("returns no_baseline when part has no service_record", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "engine-oil",
          name_zh: "机油",
          oem_number: null,
          system: "engine",
          interval_km: 15_000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: null,
          price_as_of: null,
          locator_hotspot: null,
          notes: null,
          generation: null,
        },
      ],
      faults: [],
    });
    db.setMileage(45_000);
    const oil = db.listParts().find((p) => p.sku === "engine-oil");
    expect(oil).toBeTruthy();
    const status = db.partIntervalStatus(oil!.id);
    expect(status?.status).toBe("no_baseline");
    expect(status?.remainingKm).toBeNull();
    expect(status?.remainingDays).toBeNull();
    expect(status?.nextDueKm).toBeNull();
    expect(status?.nextDueDate).toBeNull();
    db.close();
  });
});

it("keeps maintenance choices and latest intervals separate from complete service history", () => {
  const db = openTempDb();
  try {
    expect(db.getMaintenance()).toEqual({ vehicle: db.getVehicle(), parts: [], records: [] });
    db.db.exec(`
      INSERT INTO parts (sku, name_zh, system, interval_km, interval_months, notes) VALUES
      ('km', 'A', 'z', 10000, NULL, 'interval_kind=soft'),
      ('date', 'B', 'a', NULL, 12, NULL),
      ('both', 'A', 'a', 20000, 12, NULL),
      ('none', 'C', 'a', NULL, NULL, NULL),
      ('tire-fl', 'D', 'a', 2000, NULL, NULL),
      ('fuel-filter', 'E', 'a', NULL, 24, NULL),
      ('cabin-filter', 'F', 'a', 1000, 6, NULL)
    `);
    const partId = (sku: string) => db.getPartBySku(sku)!.id;
    const add = (sku: string | null, km: number, date = "2025-02-01") => db.addServiceRecord({
      part_id: sku ? partId(sku) : null, title: "old", replaced_at: date, odometer_km: km,
    });
    db.setMileage(35000);
    db.setAvgKmPerDay(20);
    add("km", 20000);
    const newer = add("km", 30000);
    add("km", 10000, "2024-01-01");
    add("both", 12500);
    add("none", 1000);
    add("fuel-filter", 5000);
    add(null, 7000);
    const { vehicle, parts, records } = db.getMaintenance();
    expect(vehicle).toEqual(db.getVehicle());
    expect(parts.map(p => p.id)).toEqual(["both", "date", "km"].map(partId));
    for (const p of parts) expect(p.interval).toEqual(db.partIntervalStatus(p.id));
    expect(parts[1].interval.status).toBe("no_baseline");
    expect(parts[2]).toMatchObject({ soft: true, interval: { nextDueKm: 40000 } });
    expect(records.map(r => r.part_name)).toEqual([null, "E", "C", "A", "A", "A", "A"]);
    expect(records.map(({ part_name, ...record }) => record)).toEqual(db.listServiceRecords());
    db.deleteServiceRecord(newer.id);
    expect(db.getMaintenance().parts[2].interval.nextDueKm).toBe(30000);
    db.db.exec("UPDATE parts SET interval_km = NULL WHERE sku = 'km'");
    const updated = db.getMaintenance();
    expect(updated.parts.map(p => p.id)).toEqual(["both", "date"].map(partId));
    expect(updated.records.some(r => r.part_id === partId("km") && r.part_name === "A")).toBe(true);
  } finally {
    db.close();
  }
});

describe("deleteServiceRecord", () => {
  it("removes only the given row", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "engine-oil",
          name_zh: "机油",
          oem_number: null,
          system: "engine",
          interval_km: 15_000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: null,
          price_as_of: null,
          locator_hotspot: null,
          notes: null,
          generation: null,
        },
      ],
      faults: [],
    });
    const oil = db.listParts().find((p) => p.sku === "engine-oil")!;
    const a = db.addServiceRecord({
      part_id: oil.id,
      title: "机油",
      replaced_at: "2026-01-01",
      odometer_km: 10_000,
    });
    const b = db.addServiceRecord({
      part_id: oil.id,
      title: "机油",
      replaced_at: "2026-06-01",
      odometer_km: 20_000,
    });
    expect(db.deleteServiceRecord(a.id)).toEqual({ ok: true });
    expect(db.listServiceRecords().map((r) => r.id)).toEqual([b.id]);
    expect(() => db.deleteServiceRecord(a.id)).toThrow(/service_record_not_found/);
    db.close();
  });
});

describe("aftermarket_quotes", () => {
  it("migrates legacy aftermarket_price into Design911 quote", () => {
    const dbPath = path.join(
      os.tmpdir(),
      `porsche981-db-am-migrate-${process.pid}-${Date.now()}.db`,
    );
    tempDbs.push(dbPath);
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE parts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sku TEXT NOT NULL UNIQUE,
        name_zh TEXT NOT NULL,
        oem_number TEXT,
        system TEXT NOT NULL,
        interval_km INTEGER,
        interval_months INTEGER,
        oem_price REAL,
        aftermarket_price REAL,
        price_note TEXT,
        price_as_of TEXT,
        locator_hotspot TEXT,
        notes TEXT
      );
      INSERT INTO parts (sku, name_zh, system, aftermarket_price)
      VALUES ('brake-pad', '刹车片', 'brakes', 45.5);
    `);
    legacy.close();
    const db = new GarageDb(dbPath);
    const part = db.getPartBySku("brake-pad");
    expect(part?.aftermarket_quotes).toEqual([
      { brand: "Design911", price: 45.5 },
    ]);
    expect(part?.aftermarket_price).toBe(45.5);
    db.close();
  });

  it("round-trips quotes and syncs aftermarket_price from min quote", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "机滤",
          oem_number: null,
          system: "engine",
          interval_km: null,
          interval_months: null,
          oem_price: 10,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: "currency=GBP",
          price_as_of: "2026-01-01",
          locator_hotspot: null,
          notes: null,
        },
      ],
      faults: [],
    });
    const part = db.getPartBySku("oil-filter")!;
    const updated = db.updatePartPrices(
      part.id,
      10,
      null,
      "currency=GBP",
      "2026-01-01",
      [
        { brand: "Design911", price: 12.3 },
        { brand: "Uro", price: 8.5 },
      ],
    );
    expect(updated.aftermarket_quotes).toEqual([
      { brand: "Design911", price: 12.3 },
      { brand: "Uro", price: 8.5 },
    ]);
    expect(updated.aftermarket_price).toBe(8.5);
    const again = db.getPart(part.id)!;
    expect(again.aftermarket_quotes).toHaveLength(2);
    db.close();
  });

  it("upsertPart writes aftermarket_quotes from CSV draft", () => {
    const db = openTempDb();
    const { inserted } = db.upsertPart({
      sku: "front-pad",
      name_zh: "前刹车片",
      oem_number: null,
      system: "brakes",
      interval_km: null,
      interval_months: null,
      oem_price: 200,
      aftermarket_price: 99,
      aftermarket_quotes: [
        { brand: "Design911", price: 99 },
        { brand: "Brembo", price: 88 },
      ],
      price_note: "currency=GBP",
      price_as_of: "2026-08-02",
      locator_hotspot: "brakes",
      notes: null,
    });
    expect(inserted).toBe(true);
    const part = db.getPartBySku("front-pad")!;
    expect(part.aftermarket_quotes).toEqual([
      { brand: "Design911", price: 99 },
      { brand: "Brembo", price: 88 },
    ]);
    expect(part.aftermarket_price).toBe(88);
    db.upsertPart({
      sku: "front-pad",
      name_zh: "前刹车片",
      oem_number: null,
      system: "brakes",
      interval_km: null,
      interval_months: null,
      oem_price: 210,
      aftermarket_price: 12,
      price_note: "currency=GBP",
      price_as_of: "2026-08-02",
      locator_hotspot: "brakes",
      notes: null,
    });
    const kept = db.getPartBySku("front-pad")!;
    expect(kept.aftermarket_quotes).toHaveLength(2);
    expect(kept.oem_price).toBe(210);
    db.close();
  });

  it("updatePartNames can set oem_number without touching prices", () => {
    const db = openTempDb();
    db.upsertPart({
      sku: "oil-filter",
      name_zh: "机油滤芯",
      oem_number: "9A110722400",
      system: "engine",
      interval_km: null,
      interval_months: null,
      oem_price: 28.61,
      aftermarket_price: null,
      price_note: "currency=EUR",
      price_as_of: "2026-08-02",
      locator_hotspot: null,
      notes: null,
    });
    const updated = db.updatePartNames("oil-filter", {
      name_zh: "机油滤芯 滤芯",
      name_en: "Oil filter insert",
      oem_number: "9A1.107.224.00",
    });
    expect(updated?.oem_number).toBe("9A1.107.224.00");
    expect(updated?.name_zh).toBe("机油滤芯 滤芯");
    expect(updated?.name_en).toBe("Oil filter insert");
    expect(updated?.oem_price).toBe(28.61);
    db.close();
  });

  it("updatePartNames can set petka_note and pr_label", () => {
    const db = openTempDb();
    db.upsertPart({
      sku: "hose",
      name_zh: "冷却水管",
      oem_number: "991.106.131.03",
      system: "engine",
      interval_km: null,
      interval_months: null,
      oem_price: null,
      aftermarket_price: null,
      price_note: null,
      price_as_of: null,
      locator_hotspot: null,
      notes: null,
    });
    const updated = db.updatePartNames("hose", {
      petka_note: "左侧",
      pr_label: "447 紧急备用轮胎",
    });
    expect(updated?.petka_note).toBe("左侧");
    expect(updated?.pr_label).toBe("447 紧急备用轮胎");
    expect(updated?.name_zh).toBe("冷却水管");
    db.close();
  });

  it("upsertPart persists generation without touching quotes", () => {
    const db = openTempDb();
    db.upsertPart({
      sku: "981-9A110722400",
      name_zh: "Oil filter",
      oem_number: "9A1.107.224.00",
      system: "bulk",
      generation: "981",
      interval_km: null,
      interval_months: null,
      oem_price: 28.61,
      aftermarket_price: null,
      aftermarket_quotes: [{ brand: "Design911", price: 14 }],
      price_note: "currency=GBP",
      price_as_of: "2026-08-02",
      locator_hotspot: "bulk",
      notes: "PETKA bulk",
    });
    const part = db.getPartBySku("981-9A110722400")!;
    expect(part.generation).toBe("981");
    expect(part.aftermarket_quotes).toHaveLength(1);
    db.upsertPart({
      sku: "981-9A110722400",
      name_zh: "Oil filter",
      oem_number: "9A1.107.224.00",
      system: "bulk",
      generation: "981",
      interval_km: null,
      interval_months: null,
      oem_price: 29,
      aftermarket_price: null,
      price_note: "currency=GBP",
      price_as_of: "2026-08-02",
      locator_hotspot: "bulk",
      notes: "PETKA bulk",
    });
    const kept = db.getPartBySku("981-9A110722400")!;
    expect(kept.generation).toBe("981");
    expect(kept.oem_price).toBe(29);
    expect(kept.aftermarket_quotes).toHaveLength(1);
    db.close();
  });
});

describe("OBD session DTCs", () => {
  const sampleDtcs = [
    {
      code: "P0300",
      title_zh: "失火",
      likely_causes: "a",
      checks: "b",
      related_part_sku: null,
    },
    {
      code: "P0562",
      title_zh: "电压低",
      likely_causes: "c",
      checks: "d",
      related_part_sku: "battery",
    },
  ];

  it("listObdDtcs returns codes for session", () => {
    const db = openTempDb();
    db.seedIfEmpty({ parts: [], faults: [], dtcs: sampleDtcs });
    const session = db.createObdSession({ odometer_km: 10_000 });
    db.addObdDtc({ session_id: session.id, code: "P0300" });
    db.addObdDtc({ session_id: session.id, code: "P0562" });
    const rows = db.listObdDtcs(session.id);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.code)).toEqual(["P0300", "P0562"]);
    db.close();
  });

  it("seedDtcMissing inserts only new codes", () => {
    const db = openTempDb();
    db.seedIfEmpty({ parts: [], faults: [], dtcs: [sampleDtcs[0]] });
    expect(db.listDtcs()).toHaveLength(1);
    const res = db.seedDtcMissing(sampleDtcs);
    expect(res.inserted).toBe(1);
    expect(db.listDtcs()).toHaveLength(2);
    expect(db.seedDtcMissing(sampleDtcs).inserted).toBe(0);
    db.close();
  });
});

describe("mergeBundledCatalog", () => {
  const oilBundled = {
    sku: "oil-filter",
    name_zh: "机油滤芯",
    name_en: "Oil filter insert",
    oem_number: "9A1.107.224.00",
    system: "发动机",
    generation: "981",
    interval_km: 10000,
    interval_months: 12,
    oem_price: 28.61,
    aftermarket_price: 17.41,
    aftermarket_quotes: [{ brand: "Design911", price: 17.41 }],
    price_note:
      "currency=EUR; petka_verified=0; source=teile/Design911; aftermarket_orig=14.95 GBP",
    price_as_of: "2026-07-31",
    locator_hotspot: "engine-bay",
    notes: "teile",
    petka_note: null,
    pr_label: null,
    seedNameZh: "机油滤清器",
  };

  it("fills bootstrap-only names and prices; second pass is stable", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "机油滤清器",
          oem_number: "9A1.107.224.00",
          system: "发动机",
          interval_km: 10000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: null,
          price_as_of: null,
          locator_hotspot: "engine-bay",
          notes: "随机油更换",
          generation: null,
        },
      ],
      faults: [],
    });
    db.setMileage(12_345);
    const first = db.mergeBundledCatalog([oilBundled], "hash-1");
    expect(first.updated).toBe(1);
    expect(db.getMeta("bundled_catalog_hash")).toBe("hash-1");
    const oil = db.getPartBySku("oil-filter")!;
    expect(oil.name_zh).toBe("机油滤芯");
    expect(oil.name_en).toBe("Oil filter insert");
    expect(oil.oem_price).toBe(28.61);
    expect(oil.aftermarket_price).toBe(17.41);
    expect(oil.interval_km).toBe(10000);
    expect(oil.locator_hotspot).toBe("engine-bay");
    expect(oil.generation).toBe("981");
    expect(db.getVehicle().current_km).toBe(12_345);
    const second = db.mergeBundledCatalog([oilBundled], "hash-1");
    expect(second.updated).toBe(0);
    expect(db.getPartBySku("oil-filter")!.oem_price).toBe(28.61);
    db.close();
  });

  it("preserves custom prices, names, currency notes, and extra rows", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "金装机滤",
          oem_number: "9A1.107.224.00",
          system: "发动机",
          interval_km: 8000,
          interval_months: 6,
          oem_price: 99,
          aftermarket_price: 50,
          aftermarket_quotes: [{ brand: "Shop", price: 50 }],
          price_note: "currency=CNY; shop",
          price_as_of: "2020-01-01",
          locator_hotspot: "custom-spot",
          notes: "mine",
          generation: null,
        },
        {
          sku: "my-custom",
          name_zh: "自制件",
          oem_number: null,
          system: "custom",
          interval_km: null,
          interval_months: null,
          oem_price: 1,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: "currency=CNY",
          price_as_of: null,
          locator_hotspot: null,
          notes: null,
          generation: null,
        },
      ],
      faults: [],
    });
    db.addServiceRecord({
      title: "换油",
      replaced_at: "2026-01-01",
      odometer_km: 1000,
    });
    db.mergeBundledCatalog(
      [
        oilBundled,
        {
          ...oilBundled,
          sku: "gbp-empty",
          name_zh: "垫片",
          seedNameZh: "垫片",
          oem_price: 3,
          aftermarket_price: null,
          price_note: "currency=EUR; petka_verified=0; source=teile",
        },
      ],
      "hash-2",
    );
    const oil = db.getPartBySku("oil-filter")!;
    expect(oil.name_zh).toBe("金装机滤");
    expect(oil.oem_price).toBe(99);
    expect(oil.price_note).toMatch(/CNY/);
    expect(oil.interval_km).toBe(8000);
    expect(oil.locator_hotspot).toBe("custom-spot");
    expect(db.getPartBySku("my-custom")?.name_zh).toBe("自制件");
    expect(db.listServiceRecords()).toHaveLength(1);
    db.close();
  });

  it("does not attach EUR amounts to an existing GBP price_note", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "机油滤清器",
          oem_number: "9A1.107.224.00",
          system: "发动机",
          interval_km: 10000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: "currency=GBP; leftover",
          price_as_of: null,
          locator_hotspot: "engine-bay",
          notes: null,
          generation: null,
        },
      ],
      faults: [],
    });
    db.mergeBundledCatalog([oilBundled], "hash-gbp");
    const oil = db.getPartBySku("oil-filter")!;
    expect(oil.oem_price).toBeNull();
    expect(oil.price_note).toMatch(/currency=GBP/);
    db.close();
  });

  it("rolls back and does not store hash when merge fails", () => {
    const db = openTempDb();
    const good = {
      ...oilBundled,
      sku: "ok-part",
      seedNameZh: "ok",
    };
    const bad = {
      ...oilBundled,
      sku: "bad-part",
      name_zh: null as unknown as string,
    };
    expect(() => db.mergeBundledCatalog([good, bad], "hash-fail")).toThrow();
    expect(db.getMeta("bundled_catalog_hash")).toBeNull();
    expect(db.getPartBySku("ok-part")).toBeUndefined();
    db.close();
  });

  it("preserves custom price_note metadata when amounts are empty", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "机油滤清器",
          oem_number: "9A1.107.224.00",
          system: "发动机",
          interval_km: 10000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: "currency=EUR; shop=local-stash",
          price_as_of: "2020-01-01",
          locator_hotspot: "engine-bay",
          notes: null,
          generation: null,
        },
      ],
      faults: [],
    });
    db.mergeBundledCatalog([oilBundled], "hash-custom-note");
    const oil = db.getPartBySku("oil-filter")!;
    expect(oil.oem_price).toBeNull();
    expect(oil.price_note).toBe("currency=EUR; shop=local-stash");
    expect(oil.price_as_of).toBe("2020-01-01");
    db.close();
  });

  it("skips bundled enrichment when user changed OEM identity", () => {
    const db = openTempDb();
    db.seedIfEmpty({
      parts: [
        {
          sku: "oil-filter",
          name_zh: "机油滤清器",
          oem_number: "999.000.000.00",
          system: "发动机",
          interval_km: 10000,
          interval_months: 12,
          oem_price: null,
          aftermarket_price: null,
          aftermarket_quotes: null,
          price_note: null,
          price_as_of: null,
          locator_hotspot: "engine-bay",
          notes: "mine",
          generation: null,
        },
      ],
      faults: [],
    });
    db.mergeBundledCatalog([oilBundled], "hash-oem-mismatch");
    const oil = db.getPartBySku("oil-filter")!;
    expect(oil.name_zh).toBe("机油滤清器");
    expect(oil.oem_number).toBe("999.000.000.00");
    expect(oil.oem_price).toBeNull();
    db.close();
  });

  it("same-hash apply leaves cleared prices and deleted rows alone", () => {
    const db = openTempDb();
    const extra = {
      ...oilBundled,
      sku: "981-EXTRA00001",
      name_zh: "多余件",
      seedNameZh: "多余件",
      oem_number: "EXTRA.000.01",
    };
    db.mergeBundledCatalog([oilBundled, extra], "hash-stable");
    const oil = db.getPartBySku("oil-filter")!;
    db.updatePartPrices(oil.id, null, null, oil.price_note, oil.price_as_of, []);
    db.db.prepare("DELETE FROM parts WHERE sku = ?").run("981-EXTRA00001");
    const again = db.applyLoadedCatalog({
      rows: [oilBundled, extra],
      sourceHash: "hash-stable",
    });
    expect(again.skipped).toBe(true);
    expect(db.getPartBySku("oil-filter")!.oem_price).toBeNull();
    expect(db.getPartBySku("981-EXTRA00001")).toBeUndefined();
    const changed = db.applyLoadedCatalog({
      rows: [oilBundled, extra],
      sourceHash: "hash-next",
    });
    expect(changed.skipped).toBe(false);
    expect(db.getPartBySku("981-EXTRA00001")).toBeTruthy();
    db.close();
  });
});

describe("parts catalog", () => {
  it("invalidates after local mutations and external imports", () => {
    const db = openTempDb();
    try {
      const empty = db.catalogSnapshot()!;
      expect(db.catalogSnapshot(empty.version)).toBeNull();
      db.db.exec("INSERT INTO parts(sku,name_zh,system) VALUES('a','灯','body')");
      const added = db.catalogSnapshot(empty.version)!;
      expect(added.parts[0].name_zh).toBe("灯");
      const other = new DatabaseSync(tempDbs[tempDbs.length - 1]);
      try {
        other.exec("UPDATE parts SET oem_price=321.5 WHERE sku='a'");
      } finally {
        other.close();
      }
      const changed = db.catalogSnapshot(added.version)!;
      expect(changed.parts[0].oem_price).toBe(321.5);
      expect(db.catalogSnapshot(changed.version)).toBeNull();
    } finally {
      db.close();
    }
  });

  it("preserves omitted fields, clears explicit nulls and rolls back the whole batch", () => {
    const db = openTempDb();
    try {
      db.db.exec("INSERT INTO parts(sku,name_zh,system) VALUES('a','灯','body')");
      const { id, generation, aftermarket_quotes, ...draft } = db.listParts()[0];
      const quotes = [{ brand: "A", price: 52.2 }];
      const row = { ...draft, sku: "b", generation: " 981 ", aftermarket_quotes: quotes };
      expect(db.upsertParts([row, { ...draft, sku: "b" }])).toEqual({ inserted: 1, updated: 1 });
      expect(db.getPartBySku("b")).toMatchObject({ generation: "981", aftermarket_quotes: quotes });
      db.upsertPart({ ...draft, sku: "b", generation: null, aftermarket_quotes: null });
      expect(db.getPartBySku("b")).toMatchObject({ generation: null, aftermarket_quotes: null });
      const before = db.listParts();
      db.db.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON parts WHEN NEW.sku='a' BEGIN SELECT RAISE(ABORT,'stop'); END");
      expect(() => db.upsertParts([row, draft])).toThrow("stop");
      expect(db.listParts()).toEqual(before);
    } finally {
      db.close();
    }
  });
});
