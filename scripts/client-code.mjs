/**
 * A one-time thank-you code for a named client, in live Stripe.
 *
 *   node scripts/client-code.mjs --off=10% --code=CLUBHOUSE10 --for="Jane Doe <jane@example.com>"
 *   node scripts/client-code.mjs --off=$25 --code=THANKS-JD --for="Jane Doe" --days=60 --write
 *   node scripts/client-code.mjs --list
 *
 * Dry by default; --write creates it. Each code gets its own coupon (so the
 * Dashboard shows who it was for), `duration: once`, and a promotion code with
 * ONE redemption: passed around, it is a code already spent. No expiry unless
 * --days is given. If the client has bought here before (a Stripe customer
 * with that email), the code is locked to their account too. The buyer types
 * it at checkout under "Add promotion code": every live payment link and the
 * cart accept codes (docs/MAILING-LIST.md). Needs the full key in .env
 * (coupons are not in the restricted key's grant). Never runs git.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3).replace(/^["']|["']$/g, '') : ''; };
const WRITE = process.argv.includes('--write');
const LIST = process.argv.includes('--list');
const C = process.stdout.isTTY ? { red: '\x1b[31m', green: '\x1b[32m', dim: '\x1b[2m', off: '\x1b[0m' } : { red: '', green: '', dim: '', off: '' };

const envFile = join(ROOT, '.env');
const env = existsSync(envFile) ? Object.fromEntries(readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])) : {};
const KEY = process.env.STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY;
if (!KEY) { console.log(`${C.red}✖ STRIPE_SECRET_KEY is needed${C.off}`); process.exit(1); }
if (!/^sk_live_/.test(KEY)) { console.log(`${C.red}✖ not a live key — client codes are made in the live account only${C.off}`); process.exit(1); }
const H = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' };
async function stripe(method, path, params) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { method, headers: H, body: params ? new URLSearchParams(params).toString() : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `${r.status}`);
  return j;
}

console.log(`\n${C.dim}── Tour Archive · client code (${LIST ? 'list' : WRITE ? 'WRITE' : 'dry run'}) ──${C.off}`);

if (LIST) {
  const codes = (await stripe('GET', 'promotion_codes?limit=100&expand[]=data.coupon')).data.filter((p) => p.metadata?.ta === 'client');
  for (const p of codes.sort((a, b) => a.created - b.created)) {
    const c = p.coupon || {};
    const off = c.percent_off ? `${c.percent_off}%` : `$${(c.amount_off || 0) / 100}`;
    const exp = p.expires_at ? `until ${new Date(p.expires_at * 1000).toISOString().slice(0, 10)}` : 'no expiry';
    const state = p.times_redeemed ? `${C.green}USED${C.off}` : !p.active || (p.expires_at && p.expires_at * 1000 < Date.now()) ? `${C.dim}expired${C.off}` : 'open';
    console.log(`   ${p.code.padEnd(16)} ${off.padEnd(5)} ${(p.metadata?.for || '').padEnd(34)} ${exp.padEnd(18)} ${state}`);
  }
  console.log(`${C.dim}   ${codes.length} client code(s)${C.off}`);
  process.exit(0);
}

const off = arg('off');
const code = arg('code').toUpperCase();
const who = arg('for');
const days = Number(arg('days') || 0);
const m = /^(\d+(?:\.\d+)?)%$/.exec(off) || /^\$(\d+(?:\.\d+)?)$/.exec(off);
if (!m) { console.log(`${C.red}✖ --off must read like 10% or $25${C.off}`); process.exit(1); }
const percent = off.endsWith('%') ? Number(m[1]) : 0;
const cents = off.endsWith('%') ? 0 : Math.round(Number(m[1]) * 100);
if (!/^[A-Z0-9-]{3,40}$/.test(code)) { console.log(`${C.red}✖ --code must be letters, numbers and dashes (3–40), e.g. CLUBHOUSE10${C.off}`); process.exit(1); }
if (!who) { console.log(`${C.red}✖ --for="Name <email>" says who the code is for${C.off}`); process.exit(1); }
const email = (/<([^>]+@[^>]+)>/.exec(who) || /(\S+@\S+)/.exec(who) || [])[1]?.toLowerCase() || '';
const name = who.replace(/<[^>]*>/, '').replace(/\S+@\S+/, '').trim() || email;
const offLabel = percent ? `${percent}% off` : `$${cents / 100} off`;
const expires = days ? Math.floor(Date.now() / 1000) + days * 86400 : 0;

// Already minted? Stripe would refuse the duplicate; say so plainly.
const clash = (await stripe('GET', `promotion_codes?code=${encodeURIComponent(code)}&limit=1`)).data[0];
if (clash) { console.log(`${C.red}✖ ${code} already exists (${clash.active ? 'active' : 'inactive'}, used ${clash.times_redeemed}×)${C.off}`); process.exit(1); }

// A past buyer? Then the code is theirs alone.
let customer = null;
if (email) {
  const found = (await stripe('GET', `customers?email=${encodeURIComponent(email)}&limit=5`)).data;
  customer = found.find((c) => !c.deleted) || null;
}

console.log(`   code      ${code}`);
console.log(`   gives     ${offLabel}, once, one redemption`);
console.log(`   for       ${name}${email ? ` <${email}>` : ''}${customer ? ` — locked to Stripe customer ${customer.id}` : email ? ' — no Stripe customer with that email; open to whoever enters it first' : ''}`);
console.log(`   expires   ${expires ? new Date(expires * 1000).toISOString().slice(0, 10) : 'never (until used)'}`);
if (!WRITE) { console.log(`${C.dim}   dry run — add --write to create it${C.off}`); process.exit(0); }

const coupon = await stripe('POST', 'coupons', {
  id: code, name: `${name}: ${offLabel}`, duration: 'once', max_redemptions: '1',
  ...(percent ? { percent_off: String(percent) } : { amount_off: String(cents), currency: 'usd' }),
  'metadata[ta]': 'client', 'metadata[for]': who,
});
const body = {
  code, max_redemptions: '1', active: 'true',
  ...(expires ? { expires_at: String(expires) } : {}),
  ...(customer ? { customer: customer.id } : {}),
  'metadata[ta]': 'client', 'metadata[for]': who, ...(email ? { 'metadata[email]': email } : {}),
};
// Current API versions take the coupon as promotion[type]=coupon + promotion[coupon]; older ones as a bare coupon parameter.
const promo = await stripe('POST', 'promotion_codes', { ...body, 'promotion[type]': 'coupon', 'promotion[coupon]': coupon.id })
  .catch((err) => (/unknown parameter: promotion/i.test(err.message) ? stripe('POST', 'promotion_codes', { ...body, coupon: coupon.id }) : Promise.reject(err)));
console.log(`${C.green}   ✔ ${promo.code} is live${C.off} ${C.dim}(${promo.id} on coupon ${coupon.id})${C.off}`);
console.log(`${C.dim}   they type it at checkout under "Add promotion code" — any piece, or the cart${C.off}`);
