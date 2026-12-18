import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  assembleBundledCatalog,
  BUNDLED_CATALOG_ALGO,
  type BundledPart,
} from "@porsche981/domain";

const ZONES = ["engine-bay", "brakes", "chassis"] as const;
const GENS = ["981", "982", "991"] as const;

export const BUNDLED_CATALOG_HASH_KEY = "bundled_catalog_hash";

export type LoadedBundledCatalog = {
  rows: BundledPart[];
  sourceHash: string;
  zoneDrafts: number;
  bulkDrafts: number;
  epcUnique: number;
};

function readTracked(repoRoot: string, rel: string): string {
  const abs = path.join(repoRoot, rel);
  if (!fs.existsSync(abs)) throw new Error(`bundled_catalog_missing:${rel}`);
  return fs.readFileSync(abs, "utf8");
}

export function loadBundledCatalog(repoRoot: string): LoadedBundledCatalog;
export function loadBundledCatalog(repoRoot: string, currentHash: string | null): LoadedBundledCatalog | null;
export function loadBundledCatalog(repoRoot: string, currentHash: string | null = null) {
  const read = (...segments: string[]) => readTracked(repoRoot, path.join("data", ...segments));
  const bootstrapJson = read("seed", "parts", "bootstrap.json");
  const fxJson = read("seed", "fx.json");
  const epcCsv = read("seed", "petka", "plaintext-archive", "PETKA_Porsche_981_EPC.csv");
  const zoneCsvs = ZONES.map(z => read("petka", z, "parts.csv"));
  const bulkCsvs = GENS.map(g => read("seed", "parts", "catalog", `${g}.csv`));
  const exactOemJson = read("seed", "parts", "catalog", "teile-oem-exact.json");

  const hash = createHash("sha256");
  hash.update(BUNDLED_CATALOG_ALGO);
  for (const chunk of [
    bootstrapJson,
    fxJson,
    epcCsv,
    exactOemJson,
    ...zoneCsvs,
    ...bulkCsvs,
  ]) {
    hash.update("\0");
    hash.update(chunk);
  }

  const sourceHash = hash.digest("hex");
  if (sourceHash === currentHash) return null;
  const assembled = assembleBundledCatalog({
    bootstrapJson,
    zoneCsvs,
    bulkCsvs,
    epcCsv,
    fxJson,
    exactOemJson,
  });

  return {
    rows: assembled.rows,
    sourceHash,
    zoneDrafts: assembled.zoneDrafts,
    bulkDrafts: assembled.bulkDrafts,
    epcUnique: assembled.epcUnique,
  };
}
