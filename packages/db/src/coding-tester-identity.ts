import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

/** Project-issued identity for future qualified diagnostic jobs. Its byte
 * format does not establish factory assignment or vehicle write permission. */
export type CodingTesterIdentity = {
  schemaVersion: 1;
  kind: "project-diagnostic-tester-identity";
  issuer: "flat-six";
  identifierHex: string;
  createdUtc: string;
  provenance: "project-generated";
  factoryAssigned: false;
  vehicleWriteQualified: false;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS diagnostic_tester_identity (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  issuer TEXT NOT NULL CHECK (issuer = 'flat-six'),
  identifier_hex TEXT NOT NULL CHECK (
    typeof(identifier_hex) = 'text' AND length(identifier_hex) = 12
    AND identifier_hex NOT GLOB '*[^0-9A-F]*'
  ),
  created_utc TEXT NOT NULL CHECK (length(created_utc) = 24)
);
CREATE TRIGGER IF NOT EXISTS diagnostic_tester_identity_keep_first
BEFORE INSERT ON diagnostic_tester_identity
WHEN EXISTS (SELECT 1 FROM diagnostic_tester_identity)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS diagnostic_tester_identity_no_update
BEFORE UPDATE ON diagnostic_tester_identity
BEGIN SELECT RAISE(ABORT, 'coding-tester-identity-immutable'); END;
CREATE TRIGGER IF NOT EXISTS diagnostic_tester_identity_no_delete
BEFORE DELETE ON diagnostic_tester_identity
BEGIN SELECT RAISE(ABORT, 'coding-tester-identity-immutable'); END;
`;

/** Main-process storage only: no caller-selected identifier, replacement or
 * renderer API. SQLite arbitrates concurrent first inserts; an existing
 * malformed row is an error, never permission to issue another identity. */
export class CodingTesterIdentityStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(SCHEMA);
  }

  private stored(): CodingTesterIdentity | null {
    const rows = this.db.prepare(`SELECT id, schema_version, issuer, identifier_hex, created_utc
      FROM diagnostic_tester_identity LIMIT 2`).all();
    if (!rows.length) return null;
    const row = rows[0];
    if (rows.length !== 1 || row.id !== 1 || row.schema_version !== 1 || row.issuer !== "flat-six"
      || typeof row.identifier_hex !== "string" || !/^[0-9A-F]{12}$/.test(row.identifier_hex)
      || typeof row.created_utc !== "string" || row.created_utc.length !== 24 || !Number.isFinite(Date.parse(row.created_utc))
      || new Date(row.created_utc).toISOString() !== row.created_utc) {
      throw new Error("coding-tester-identity-corrupt");
    }
    return {
      schemaVersion: 1, kind: "project-diagnostic-tester-identity", issuer: "flat-six",
      identifierHex: row.identifier_hex, createdUtc: row.created_utc, provenance: "project-generated",
      factoryAssigned: false, vehicleWriteQualified: false,
    };
  }

  getOrCreate(): CodingTesterIdentity {
    const existing = this.stored();
    if (existing) return existing;
    const identifier = randomBytes(6).toString("hex").toUpperCase();
    const created = new Date().toISOString();
    this.db.prepare(`INSERT OR IGNORE INTO diagnostic_tester_identity
      (id, schema_version, issuer, identifier_hex, created_utc) VALUES (1, 1, 'flat-six', ?, ?)`)
      .run(identifier, created);
    const persisted = this.stored();
    if (!persisted) throw new Error("coding-tester-identity-not-persisted");
    return persisted;
  }
}
