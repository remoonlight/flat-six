import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GarageDb } from "./index.js";

const entropy = vi.hoisted(() => ({ fail: false, calls: 0 }));
vi.mock("node:crypto", async (original) => {
  const crypto = await original<typeof import("node:crypto")>();
  return { ...crypto, randomBytes: (size: number) => {
    entropy.calls++;
    if (entropy.fail) throw new Error("test-entropy-unavailable");
    return crypto.randomBytes(size);
  } };
});
const folders: string[] = [], databases: GarageDb[] = [];
function location() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "flat-six-tester-id-"));
  folders.push(folder);return path.join(folder,"garage.db");
}
function open(file = location()) {
  const db = new GarageDb(file);databases.push(db);return db;
}
afterEach(() => {
  entropy.fail = false;entropy.calls = 0;
  for (const db of databases.splice(0)) { try { db.close(); } catch {} }
  for (const folder of folders.splice(0)) fs.rmSync(folder,{recursive:true,force:true});
});

describe("project diagnostic tester identity", () => {
  it("issues only on demand, persists six bytes and never grants vehicle authority", () => {
    const db = open();
    expect(db.db.prepare("SELECT * FROM diagnostic_tester_identity").all()).toEqual([]);
    const identity = db.codingTesterIdentity.getOrCreate();
    expect(identity.identifierHex).toMatch(/^[0-9A-F]{12}$/);
    expect(identity.provenance).toBe("project-generated");expect(identity.issuer).toBe("flat-six");
    expect(identity.factoryAssigned).toBe(false);expect(identity.vehicleWriteQualified).toBe(false);
    expect(new Date(identity.createdUtc).toISOString()).toBe(identity.createdUtc);
    expect(entropy.calls).toBe(1);
    expect(db.codingTesterIdentity.getOrCreate()).toEqual(identity);expect(entropy.calls).toBe(1);
  });

  it("retains the first identity across reopen and another DB connection", () => {
    const file = location(),first = open(file),identity = first.codingTesterIdentity.getOrCreate();
    const second = open(file);expect(second.codingTesterIdentity.getOrCreate()).toEqual(identity);
    first.close();second.close();
    const reopened = open(file);expect(reopened.codingTesterIdentity.getOrCreate()).toEqual(identity);
    expect(entropy.calls).toBe(1);
  });

  it("preserves the identity when a closed project database is moved or copied", () => {
    const file = location(),db = open(file),identity = db.codingTesterIdentity.getOrCreate();db.close();
    const moved = location();fs.copyFileSync(file,moved);
    expect(open(moved).codingTesterIdentity.getOrCreate()).toEqual(identity);
    expect(entropy.calls).toBe(1);
  });

  it("does not expose a mutable stored identity object", () => {
    const db = open(),first = db.codingTesterIdentity.getOrCreate(),saved = structuredClone(first);
    first.identifierHex = "FFFFFFFFFFFF";
    expect(db.codingTesterIdentity.getOrCreate()).toEqual(saved);
  });

  it("rejects updates and deletes and ignores replacements of the first row", () => {
    const db = open(),identity = db.codingTesterIdentity.getOrCreate();
    expect(() => db.db.exec("UPDATE diagnostic_tester_identity SET identifier_hex='FFFFFFFFFFFF'"))
      .toThrow("coding-tester-identity-immutable");
    expect(() => db.db.exec("DELETE FROM diagnostic_tester_identity")).toThrow("coding-tester-identity-immutable");
    db.db.prepare(`INSERT OR REPLACE INTO diagnostic_tester_identity
      VALUES (1,1,'flat-six','FFFFFFFFFFFF',?)`).run(identity.createdUtc);
    expect(db.codingTesterIdentity.getOrCreate()).toEqual(identity);
    expect(db.db.prepare("SELECT COUNT(*) AS n FROM diagnostic_tester_identity").get()?.n).toBe(1);
  });

  it("fails without inserting or falling back when secure entropy is unavailable", () => {
    const db = open();entropy.fail = true;
    expect(() => db.codingTesterIdentity.getOrCreate()).toThrow("test-entropy-unavailable");
    expect(db.db.prepare("SELECT * FROM diagnostic_tester_identity").all()).toEqual([]);
    entropy.fail = false;expect(db.codingTesterIdentity.getOrCreate().identifierHex).toMatch(/^[0-9A-F]{12}$/);
  });

  it("does not require fresh entropy to read an existing identity", () => {
    const db = open(),identity = db.codingTesterIdentity.getOrCreate();entropy.fail = true;
    expect(db.codingTesterIdentity.getOrCreate()).toEqual(identity);expect(entropy.calls).toBe(1);
  });

  it.each([
    [1,1,"foreign","ABCDEF012345","2026-10-30T00:00:00.000Z"],
    [1,2,"flat-six","ABCDEF012345","2026-10-30T00:00:00.000Z"],
    [1,1,"flat-six","abcdef012345","2026-10-30T00:00:00.000Z"],
    [1,1,"flat-six","ABCDEF","2026-10-30T00:00:00.000Z"],
    [1,1,"flat-six","ABCDEF012345","not-a-calendar-timestamp"],
    [2,1,"flat-six","ABCDEF012345","2026-10-30T00:00:00.000Z"],
  ])("does not replace malformed imported metadata %#", (...values) => {
    const file = location(),legacy = new DatabaseSync(file);
    legacy.exec(`CREATE TABLE diagnostic_tester_identity
      (id INTEGER,schema_version INTEGER,issuer TEXT,identifier_hex TEXT,created_utc TEXT)`);
    legacy.prepare("INSERT INTO diagnostic_tester_identity VALUES (?,?,?,?,?)").run(...values);legacy.close();
    const db = open(file),before = db.db.prepare("SELECT * FROM diagnostic_tester_identity").all();
    expect(() => db.codingTesterIdentity.getOrCreate()).toThrow("coding-tester-identity-corrupt");
    expect(db.db.prepare("SELECT * FROM diagnostic_tester_identity").all()).toEqual(before);expect(entropy.calls).toBe(0);
  });
});
