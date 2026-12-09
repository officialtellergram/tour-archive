/**
 * Inventory store.
 *
 * The site reads stock from here rather than importing the catalogue directly,
 * so live marketplace inventory and the curated seed are interchangeable.
 *
 * Boot order:
 *   1. Start from the curated catalogue — the site is never empty.
 *   2. Try the inventory API. If it answers, replace stock with the merged
 *      live set (direct stock + site-only drops).
 *   3. If it doesn't, stay on the seed and record why. The shop stays up; the
 *      reason is visible at /api/health and in `store.status()`.
 *
 * Everything downstream is synchronous, so pages don't each need to be async.
 */

import {
  BRAND,
  collections as seedCollections,
  basicStockCollection,
  BASIC_STOCK,
  journal,
  getJournal,
  eras,
  eraOf,
} from './collections.js';
import { featuredEvent, eventPhase, daysUntil, dateRange, isHighlight } from './events.js';

/**
 * Where stock comes from, in order of preference:
 *
 *   1. `VITE_API_BASE` — a hosted, live API. Set this and the site does a real
 *      per-request fetch.
 *   2. In dev — the local API process on :5181.
 *   3. Otherwise — the static snapshot written at build time by
 *      `scripts/snapshot.mjs`. This is what GitHub Pages serves: no server, but
 *      the full merged inventory, because the data is read-only and was already
 *      being cached identically for every visitor.
 *
 * `BASE_URL` is Vite's build-time base (`/` for a user site, `/repo-name/` for
 * a project page), so the snapshot resolves correctly either way.
 */
// Belt and braces on the trailing slash — a base of "/repo-name" (no slash)
// once produced "/repo-nameapi/inventory.json" in production.
const BASE_URL = (import.meta.env?.BASE_URL || '/').replace(/\/*$/, '/');
const LIVE_API = import.meta.env?.VITE_API_BASE || (import.meta.env?.DEV ? 'http://localhost:5181' : '');
const INVENTORY_URL = LIVE_API
  ? `${LIVE_API.replace(/\/+$/, '')}/api/inventory`
  : `${BASE_URL}api/inventory.json`;
/* basicStockCollection moved into src/data/collections.js (launch strip):
   as seed data it is a legal audited link target and smoke renders its page. */

let state = {
  // No stock until the snapshot/API answers — the curated records in
  // collections.js are enrichment, not listings, so nothing fake is ever shown.
  items: [],
  collections: seedCollections,
  source: 'seed',
  generatedAt: null,
  channels: [],
  cache: null,
  error: null,
};

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

/**
 * Adopt an inventory payload as the live stock. The browser reaches this
 * through init() after the fetch; the build-time prerender
 * (scripts/prerender.mjs) calls it directly with dist/api/inventory.json so
 * the same page functions render the same stock in Node, without a fetch.
 * Throws on an empty payload — an empty shop is never adopted silently.
 */
export function hydrate(payload) {
  if (!Array.isArray(payload?.items) || !payload.items.length) {
    throw new Error('inventory API returned no items');
  }

  const items = payload.items;
  const collections = [...(payload.collections || seedCollections)];

  // The seed ships Basic Stock since the launch strip. This only fires
  // against an older inventory payload (a pre-promotion snapshot) — without
  // it, live mode would render Basic Stock twice.
  if (!collections.some((c) => c.id === BASIC_STOCK)) {
    collections.push(basicStockCollection);
  }

  // Boot comment above predates the pivot: the fallback is now an EMPTY
  // shop, never fake stock.

  state = {
    items,
    collections,
    source: 'live',
    generatedAt: payload.generatedAt || null,
    channels: payload.sources || [],
    cache: payload.cache || null,
    error: null,
  };
  return state;
}

export async function init({ timeout = 4000 } = {}) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    const res = await fetch(INVENTORY_URL, { signal: ctl.signal });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`inventory returned ${res.status} from ${INVENTORY_URL}`);
    hydrate(await res.json());
  } catch (err) {
    // Expected whenever the API isn't running — the mockup still works.
    state = { ...state, source: 'seed', error: err.message };
    if (import.meta.env?.DEV) {
      console.info(`[store] using curated catalogue — live inventory unavailable (${err.message})`);
    }
  }
  return state;
}

export const status = () => ({
  source: state.source,
  generatedAt: state.generatedAt,
  channels: state.channels,
  cache: state.cache,
  error: state.error,
});

/* ------------------------------------------------------------------ */
/* Accessors — same surface the pages already used                     */
/* ------------------------------------------------------------------ */

export const items = () => state.items;
export const collections = () => state.collections;

/** The collections the launch chrome and index surface. Order is editorial: the drop leads.
    An open course highlight joins the front of the list for its window (and
    stays while its last pieces sell, like any drop) — before it opens it is
    nowhere in the chrome, so adding its record changes nothing visible. */
const LAUNCH_IDS = ['presidents-cup-2026', 'tour-championship-2026', BASIC_STOCK];
export const launchCollections = () => {
  const fixed = LAUNCH_IDS.map((id) => state.collections.find((c) => c.id === id)).filter(Boolean);
  const ev = featuredEvent();
  const highlight =
    ev && isHighlight(ev) && ev.phase !== 'upcoming' ? state.collections.find((c) => c.id === ev.collection) : null;
  return highlight ? [highlight, ...fixed.filter((c) => c.id !== highlight.id)] : fixed;
};

export const getCollection = (id) => state.collections.find((c) => c.id === id) || null;
export const getItem = (id) => state.items.find((i) => i.id === id) || null;
export const itemsIn = (collectionId) =>
  state.items.filter((i) => i.collection === collectionId);

export const isAvailable = (item) => !item.sold && !item.upcoming;
/** The same list with sold pieces moved to the end, each group keeping its
    order (Karen, 16 Oct 2026: sold work sits respectfully at the bottom of
    a collection or the archive, never ahead of what can still be bought). */
export const soldLast = (list) => [...list.filter((i) => !i.sold), ...list.filter((i) => i.sold)];
/** Newest catalogue entries first — by the day each piece was added — with
    ties keeping catalogue order (Karen, 18 Nov 2026: the landing grid and the
    archive lead with the latest pieces, not the latest collection). */
export const newestFirst = (list) =>
  [...list].sort((a, b) => String(b.added || '').localeCompare(String(a.added || '')));
export const itemStatus = (item) =>
  item.sold ? 'Sold' : item.upcoming ? 'Reserved for the drop' : 'Available — 1 of 1';

export const categories = () => [...new Set(state.items.map((i) => i.category))].sort();

export { BRAND, journal, getJournal, eras, eraOf, BASIC_STOCK, basicStockCollection };
export { featuredEvent, eventPhase, daysUntil, dateRange, isHighlight };

/** The collection record backing the currently featured event. */
export function featuredCollection(now = Date.now()) {
  const ev = featuredEvent(now);
  return ev ? { event: ev, collection: getCollection(ev.collection) } : null;
}
