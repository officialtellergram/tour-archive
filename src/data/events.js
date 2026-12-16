/**
 * The tournament calendar — what drives the landing page.
 *
 * The featured collection is never hand-picked: it is computed from today's
 * date against this calendar, so the homepage rolls itself forward as events
 * occur. On GitHub Pages the daily rebuild re-evaluates this at 07:20 UTC, and
 * the browser recomputes it live, so the flip from "upcoming" to "now open" to
 * "the next event" needs no deploy at all.
 *
 * To feature a new tournament: add its event here and its collection to
 * collections.js. That's the entire process.
 *
 * HIGHLIGHTS (Dec 2026). A course highlight is a themed drop with no
 * championship behind it — `kind: 'highlight'`, a window (`opens`/`closes`)
 * and a collection record. While the window is open the landing takes the
 * theme: the plate rotates the highlight's pieces under the course name,
 * its pane leads the page, the marquee and the drawer carry it. BEFORE the
 * window nothing on the site changes — an upcoming highlight is invisible,
 * so the record can sit here ahead of a regular Thursday drop without
 * moving any furniture. After `closes` (or `featureUntil`) the page rolls
 * back on its own; the pieces stay on sale under the collection.
 */

export const events = [
  {
    id: 'kiawah-2026',
    kind: 'highlight',
    collection: 'kiawah-island',
    title: 'The Kiawah Island Highlight',
    venue: 'The Ocean Course',
    city: 'Kiawah Island, South Carolina',
    // Opens midnight Eastern into Thu 17 Dec (Karen, 16 Dec 2026). The close
    // date is still the placeholder two weeks out; Karen to confirm.
    opens: '2026-12-17T00:00:00-05:00',
    closes: '2026-12-28',
  },
  {
    id: 'presidents-cup-2026',
    collection: 'presidents-cup-2026',
    title: 'The 2026 Presidents Cup',
    venue: 'Medinah Country Club',
    city: 'Medinah, Illinois',
    // Thu 24 – Sun 27 Sep 2026, per presidentscup.com. Verified 2026-09-21.
    starts: '2026-09-24',
    ends: '2026-09-27',
    /** Drop No. 02 opens the Monday of tournament week, noon Eastern. */
    dropOpens: '2026-09-21',
    /** Two weeks after the trophy. Editorial — when we stop fronting the
        landing with it; the pieces stay on sale after. */
    dropCloses: '2026-10-11',
    /** Keep fronting the landing with the drop after its window shuts
        (Karen, 12 Oct 2026). Move or remove this date to let the page roll
        over to the off-season look. */
    featureUntil: '2026-11-30',
  },
  {
    id: 'tour-championship-2026',
    collection: 'tour-championship-2026',
    title: 'The 2026 TOUR Championship',
    venue: 'East Lake Golf Club',
    city: 'Atlanta, Georgia',
    // Competition rounds Thu 27 – Sun 30 Aug 2026, per pgatour.com and the
    // tourchampionship.com ticket window (gates open Wed 26). Verified 2026-08-02.
    starts: '2026-08-27',
    ends: '2026-08-30',
    /** The drop opens the Sunday BEFORE round 1 — the countdown targets this. */
    dropOpens: '2026-08-23',
    /** The drop stays open until this date. Editorial, not a fact about the
        championship: it is when WE stop fronting the landing with it. Closed
        early (10 Sep 2026) to move the site into its off-season shape — the
        remaining TC pieces stay on sale, they just stop leading the page. */
    dropCloses: '2026-09-09',
  },
];

const day = 86400000;
/* A bare date means noon UTC; a full timestamp (with its offset) is taken
   as written, so a window can open at an exact hour (Kiawah: midnight ET). */
const parse = (d) => (String(d).includes('T') ? Date.parse(d) : new Date(`${d}T12:00:00Z`).getTime());

export const isHighlight = (event) => !!event && event.kind === 'highlight';
/* A highlight's window IS its dates: it opens and closes, nothing is played. */
const opensOf = (e) => e.dropOpens || e.opens || e.starts;
const endsOf = (e) => e.ends || e.closes;
const closesOf = (e) => e.dropCloses || e.closes || e.ends;

/** live | upcoming | closing | past — relative to `now`. The drop can open
 *  ahead of round 1 (`dropOpens`); "live" means the DROP is open, not that
 *  play is underway. A highlight is live for its whole window, then past
 *  (or featured, when the record says so). */
export function eventPhase(event, now = Date.now()) {
  const opens = parse(opensOf(event));
  const ends = parse(endsOf(event));
  const closes = parse(closesOf(event));
  if (now < opens) return 'upcoming';
  if (now <= ends + day) return 'live';
  if (now <= closes) return 'closing';
  // 'featured': the window is shut but the drop still leads the landing —
  // an editorial choice on the record, not a date the calendar decides.
  if (event.featureUntil && now <= parse(event.featureUntil)) return 'featured';
  return 'past';
}

/**
 * The event the landing page features right now:
 * a live/closing event wins; otherwise the nearest upcoming; otherwise the
 * most recently finished (so the page never goes blank between seasons).
 * A highlight counts only while its window is open (live, or featured by
 * the record): before it opens and after it shuts, the calendar does not
 * see it — the landing is never a countdown to a course, and a finished
 * highlight never fronts the off-season page.
 */
export function featuredEvent(now = Date.now()) {
  const phased = events.map((e) => ({ ...e, phase: eventPhase(e, now) }));
  const drops = phased.filter((e) => !isHighlight(e));
  return (
    phased.find((e) => e.phase === 'live' && isHighlight(e)) ||
    phased.find((e) => e.phase === 'live') ||
    phased.find((e) => e.phase === 'closing') ||
    phased.find((e) => e.phase === 'featured') ||
    drops
      .filter((e) => e.phase === 'upcoming')
      .sort((a, b) => parse(a.starts) - parse(b.starts))[0] ||
    drops.sort((a, b) => parse(b.ends) - parse(a.ends))[0] ||
    null
  );
}

/** Whole days until the DROP opens (0 when open or past). */
export function daysUntil(event, now = Date.now()) {
  return Math.max(0, Math.ceil((parse(opensOf(event)) - now) / day));
}

/** Human date range: "27 – 30 August 2026". A highlight's range is its window. */
export function dateRange(event) {
  const s = new Date(parse(event.starts || event.opens));
  const e = new Date(parse(endsOf(event)));
  const month = (d) => d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
  const sameMonth = month(s) === month(e);
  return sameMonth
    ? `${s.getUTCDate()} – ${e.getUTCDate()} ${month(e)} ${e.getUTCFullYear()}`
    : `${s.getUTCDate()} ${month(s)} – ${e.getUTCDate()} ${month(e)} ${e.getUTCFullYear()}`;
}
