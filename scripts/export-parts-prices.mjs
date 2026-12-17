/** Public, source-only SQLite snapshot. Never reads the private garage database. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { loadBundledCatalog } from '../packages/db/dist/bundled-catalog.js';
import { parsePetkaPartsCsv } from '../packages/domain/dist/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.argv[2] || path.join(root, 'data/seed/parts/catalog/parts-prices.sqlite'));
if (!output.endsWith('.sqlite')) throw new Error('output must end with .sqlite');
const sources = [
  'data/seed/parts/bootstrap.json', 'data/seed/fx.json',
  'data/seed/petka/plaintext-archive/PETKA_Porsche_981_EPC.csv',
  'data/seed/parts/catalog/teile-oem-exact.json',
  ...['engine-bay', 'brakes', 'chassis'].map(z => `data/petka/${z}/parts.csv`),
  ...['981', '982'].map(g => `data/seed/parts/catalog/${g}.csv`),
  'data/seed/xray/model-oem-links.seed.json',
];
const catalog = loadBundledCatalog(root);
const currency = note => /(?:^|;\s*)currency=([A-Za-z]{3})\b/i.exec(note || '')?.[1]?.toUpperCase() ?? null;
const compact = number => (number || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const sha = data => createHash('sha256').update(data).digest('hex');
fs.mkdirSync(path.dirname(output), { recursive: true });
const temporary = `${output}.${process.pid}.tmp`;
const db = new DatabaseSync(temporary);
try {
  db.exec(`PRAGMA user_version=1;
    CREATE TABLE parts (sku TEXT PRIMARY KEY, generation TEXT, name_zh TEXT NOT NULL,
      name_en TEXT, oem_number TEXT, oem_normalized TEXT, system TEXT,
      oem_price REAL, aftermarket_price REAL, currency TEXT, price_note TEXT,
      price_as_of TEXT, aftermarket_quotes TEXT, details_json TEXT NOT NULL);
    CREATE INDEX parts_oem ON parts(generation, oem_normalized);
    CREATE TABLE source_quotes (source_path TEXT, row_number INTEGER, sku TEXT,
      oem_number TEXT, oem_price REAL, aftermarket_price REAL, currency TEXT,
      price_as_of TEXT, price_note TEXT, details_json TEXT,
      PRIMARY KEY(source_path, row_number));
    CREATE TABLE source_files (path TEXT PRIMARY KEY, sha256 TEXT NOT NULL, content TEXT NOT NULL);
    CREATE TABLE fx_rates (currency TEXT PRIMARY KEY, to_cny REAL NOT NULL, as_of TEXT);
    CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    BEGIN;`);
  const insert = db.prepare('INSERT INTO parts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for (const p of catalog.rows) insert.run(p.sku, p.generation, p.name_zh, p.name_en,
    p.oem_number, compact(p.oem_number), p.system, p.oem_price, p.aftermarket_price,
    currency(p.price_note), p.price_note, p.price_as_of,
    JSON.stringify(p.aftermarket_quotes), JSON.stringify(p));
  const source = db.prepare('INSERT INTO source_files VALUES (?,?,?)');
  const quote = db.prepare('INSERT INTO source_quotes VALUES (?,?,?,?,?,?,?,?,?,?)');
  for (const rel of sources) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    source.run(rel, sha(text), text);
    if (rel.startsWith('data/petka/') || /catalog\/(981|982)\.csv$/.test(rel)) {
      const parsed = parsePetkaPartsCsv(text);
      if (parsed.errors.length) throw new Error(`invalid source ${rel}: ${JSON.stringify(parsed.errors)}`);
      parsed.drafts.forEach((p, i) => quote.run(rel, i + 1, p.sku, p.oem_number,
        p.oem_price, p.aftermarket_price, currency(p.price_note), p.price_as_of,
        p.price_note, JSON.stringify(p)));
    }
  }
  const fx = JSON.parse(fs.readFileSync(path.join(root, 'data/seed/fx.json'), 'utf8'));
  const rate = db.prepare('INSERT INTO fx_rates VALUES (?,?,?)');
  for (const [code, value] of Object.entries(fx.rates_to_cny)) rate.run(code, value, fx.as_of);
  const meta = db.prepare('INSERT INTO metadata VALUES (?,?)');
  meta.run('catalog_source_hash', catalog.sourceHash);
  meta.run('scope', 'Public catalog snapshot only; no vehicle, service, diagnosis or account records.');
  meta.run('price_policy', 'Currency and provenance retained. Missing prices stay NULL; public quotes are not PETKA approval. source_quotes and source_files preserve original inputs.');
  db.exec('COMMIT; VACUUM;');
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('integrity check failed');
  const summary = db.prepare('SELECT generation, count(*) AS parts, sum(oem_price IS NOT NULL OR aftermarket_price IS NOT NULL) AS priced FROM parts GROUP BY generation').all();
  db.close();
  fs.renameSync(temporary, output);
  console.log(JSON.stringify({ output, rows: catalog.rows.length, summary, bytes: fs.statSync(output).size, sha256: sha(fs.readFileSync(output)) }, null, 2));
} catch (error) {
  try { db.close(); } catch { /* Already closed after validation. */ }
  fs.rmSync(temporary, { force: true });
  throw error;
}
