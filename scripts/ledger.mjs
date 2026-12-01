// The daily stock ledger: one row a day in docs/ledger/stock.csv, counted from
// public/stock/manifest.json — how many pieces are live, sold and retired, and
// what the live rack is worth at ticket price. The daily-ledger workflow runs
// it once a day and commits the row (Karen, 30 Nov 2026: a small real commit
// every day). Idempotent: a second run on the same day rewrites today's row.
//
//   node scripts/ledger.mjs          append/refresh today's row
//   node scripts/ledger.mjs --print  show today's row, write nothing
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'public', 'stock', 'manifest.json');
const LEDGER = join(ROOT, 'docs', 'ledger', 'stock.csv');
const HEADER = 'date,live,sold,retired,live_value_usd';
const PRINT = process.argv.includes('--print');

// The shop keeps Eastern time; the row is dated by the shop's day.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const items = JSON.parse(readFileSync(MANIFEST, 'utf8')).items;
const sold = items.filter((e) => e.sold).length;
const retired = items.filter((e) => !e.sold && e.retired).length;
const live = items.filter((e) => !e.sold && !e.retired);
const value = live.reduce((sum, e) => sum + (Number(e.price) || 0), 0);
const row = [today, live.length, sold, retired, value.toFixed(2)].join(',');

console.log(`${HEADER}\n${row}`);
if (PRINT) process.exit(0);

const lines = existsSync(LEDGER) ? readFileSync(LEDGER, 'utf8').trim().split(/\r?\n/) : [HEADER];
const body = lines.slice(1).filter((l) => !l.startsWith(`${today},`));
body.push(row);
mkdirSync(dirname(LEDGER), { recursive: true });
writeFileSync(LEDGER, [HEADER, ...body].join('\n') + '\n', 'utf8');
console.log(`wrote ${body.length} row(s) to docs/ledger/stock.csv`);
