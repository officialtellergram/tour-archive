import {
  BRAND,
  items,
  isAvailable,
  itemsIn,
  featuredCollection,
  getCollection,
  launchCollections,
  daysUntil,
  dateRange,
  soldLast,
  newestFirst,
  isHighlight,
} from '../data/store.js';
import { productCard, collectionTile, marquee, sectionHead, sizeAttrs, mediaURL, money, escapeHtml } from '../components/ui.js';
import { saleOn } from '../data/sale.js';
import { saleBanner, tickerWords } from '../components/sale.js';

const BASE_URL = (import.meta.env?.BASE_URL || '/').replace(/\/*$/, '/');

/**
 * The landing plate rotates the stock itself: every available piece with a
 * photograph, hanger shots first (a cap or a programme is a poor full-bleed
 * plate), in manifest order so the prerendered document is stable build to
 * build. Slide 1 is the only eager plate and the LCP candidate; the rest
 * defer through data-src and the loader in motion.js (mountPlate). Two is
 * the floor — under that the rotation is a still — so the pool widens to
 * sold pieces before it ever runs short. No photography at all (the curated
 * catalogue standing in for an unreachable inventory API) renders the plate
 * as the navy ground and the lockup alone: no caption, no controls.
 */
const PLATE_SKIP = new Set(['cap', 'hat', 'memorabilia', 'accessory', 'bag', 'towel']);
export function platePieces(stock) {
  const shot = stock.filter((it) => it.photo);
  const hanging = shot.filter((it) => !PLATE_SKIP.has(it.garment));
  const live = hanging.filter(isAvailable);
  if (live.length >= 2) return live;
  const anyLive = shot.filter(isAvailable);
  return anyLive.length >= 2 ? anyLive : shot;
}

/** Phase-aware status line for the featured event. */
function eventStatus(event) {
  if (isHighlight(event)) {
    // A course highlight: nothing is played, the window simply opens and
    // shuts. Never "tournament week".
    switch (event.phase) {
      case 'live':
      case 'closing':
        return { chip: 'Now open', line: 'The course file is open — one of each, while it lasts.' };
      case 'featured':
        return { chip: 'Still open', line: 'The highlight has run; what remains stays one of one.' };
      default:
        return { chip: 'Highlight closed', line: 'The highlight has run. What remains of it is still one of one.' };
    }
  }
  switch (event.phase) {
    case 'live':
      return { chip: 'Now open', line: 'Tournament week. The drop is open — one of each, while it lasts.' };
    case 'closing':
      return { chip: 'Final days', line: 'The trophy is handed over; the drop closes shortly.' };
    case 'featured':
      // Weeks after the trophy: still the drop, still one of one, no clock.
      // The eyebrow already names the drop, so the chip must not repeat it.
      return { chip: 'Still open', line: 'The championship is played. The drop stays open — one of each, while it lasts.' };
    case 'past':
      // The drop's WINDOW is shut; its pieces are still one-of-one stock and
      // still buyable, so this must never read as "the shop is closed".
      return { chip: 'Drop closed', line: 'The championship is played. What remains of the drop is still one of one.' };
    default: {
      const days = daysUntil(event);
      return {
        chip: `Opens in ${days} day${days === 1 ? '' : 's'}`,
        line: 'Pieces are being photographed and catalogued now. Register below for first look.',
      };
    }
  }
}

export function home() {
  const featured = featuredCollection();
  // Sold pieces STAY on the page, marked — the record of demand is the point.
  // Counts still speak to availability.
  // Newest pieces lead the grid (Karen, 18 Nov 2026), sold ones close it.
  // Below the latest drop, the rest of the stock runs most expensive first so
  // the premiere pieces don't sink as each week's drop lands on top
  // (Karen, 15 Dec 2026).
  const byDate = soldLast(newestFirst(items()));
  const latest = byDate.find((i) => !i.sold)?.added || '';
  const fresh = byDate.filter((i) => !i.sold && latest && i.added === latest);
  const rest = byDate
    .filter((i) => !i.sold && !fresh.includes(i))
    .sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
  const stock = [...fresh, ...rest, ...byDate.filter((i) => i.sold)];
  const available = stock.filter(isAvailable);

  const ev = featured?.event;
  const coll = featured?.collection;
  const status = ev ? eventStatus(ev) : null;
  const drop = coll ? soldLast(itemsIn(coll.id)) : [];

  /* The drop pane LEADS the page only while its window is open (live/closing).
     Otherwise the shop leads, newest pieces first, and the drop trails — even
     in the weeks it stays featured (Karen, 18 Nov 2026: new pieces before the
     most recent collection). */
  const dropFirst = !!ev && (ev.phase === 'live' || ev.phase === 'closing');

  /* THEME. A course highlight in its window takes the plate: the rotation is
     its pieces (the whole shop only when it has fewer than two shots), the
     course name sits where the house words sit, the caption and the first
     link belong to it. Off the window `theme` is null and the plate is the
     off-season hero, untouched. */
  const theme = ev && coll && isHighlight(ev) && ev.phase !== 'past' && ev.phase !== 'upcoming' ? coll : null;

  /*
   * OFF SEASON. featuredEvent() never returns null — it falls back to the
   * most recently finished event so the page cannot go blank — which means
   * a finished championship would otherwise keep fronting the landing for
   * months, counting down to something already played. Once the window is
   * past, the hero, the marquee and the files pane stop being about one
   * tournament and become about the archive; the drop keeps a pane of its
   * own for as long as pieces remain. A new event in events.js flips all of
   * it back automatically — this is a phase, not a rewrite.
   */
  const eventLed = !!ev && ev.phase !== 'past';
  const dropLeft = drop.filter(isAvailable).length;

  const shopSection = `
  <!-- ============ IN THE SHOP NOW ============ -->
  <section class="section" id="shop">
    <div class="wrap">
      ${sectionHead({
        eyebrow: available.length ? `Newest drop, then premiere pieces · ${available.length} piece${available.length === 1 ? '' : 's'} available` : 'The shop',
        title: 'In the shop now',
        link: { href: '/archive', label: 'The full archive' },
      })}
      ${
        stock.length
          ? `<div class="grid-products" data-stagger>${stock.map((it) => productCard(it)).join('')}</div>`
          : `<div class="empty-state" style="border-bottom:0">
               <p class="eyebrow">Between listings</p>
               <h3 class="display">The next pieces are being photographed</h3>
               <p class="lede" style="text-align:center">
                 Stock is photographed in house and listed one of one. Register for the drop
                 notice and you'll see them first.
               </p>
             </div>`
      }
    </div>
  </section>`;

  /* Landing pane is a SHOWCASE — the full drop in the same full-width grid
     as the shop pane. Tournament details and Chal's essay both live on the
     collection page; here the pieces carry it. */
  const featuredSection =
    ev && coll
      ? `
  <!-- ============ FEATURED DROP ============ -->
  <section class="section" style="background:var(--parchment-deep)">
    <div class="wrap">
      ${sectionHead({
        eyebrow: eventLed
          ? `${coll.drop} · ${status.chip}`
          : dropLeft
          ? `${coll.drop} · ${dropLeft} still available`
          : `${coll.drop} · Fully claimed`,
        title: coll.name,
        link: { href: `/collections/${coll.id}`, label: 'Open the collection' },
      })}
      ${
        drop.length
          ? `<div class="grid-products" data-stagger>${drop.map((it) => productCard(it)).join('')}</div>`
          : `<div class="empty-state" style="border-bottom:0;padding-top:1rem">
               <p class="eyebrow">${status.chip}</p>
               <h3 class="display" style="font-size:clamp(1.6rem,2.6vw,2.4rem)">
                 The wardrobe is being assembled
               </h3>
               <p style="color:var(--ink-soft);font-weight:300;max-width:44ch;text-align:center">
                 ${status.line}
               </p>
               <a class="btn btn--solid" href="/collections/${coll.id}" data-magnetic>
                 Read the ${coll.name} file
               </a>
             </div>`
      }
    </div>
  </section>`
      : '';

  const themePlates = theme ? platePieces(drop) : [];
  const plates = themePlates.length >= 2 ? themePlates : platePieces(stock);
  const caption = (it) => `
        <span class="eyebrow plate-cap-eyebrow">${theme ? `${escapeHtml(theme.drop)} · ${escapeHtml(theme.name)}` : 'Now in the archive'}</span>
        <span class="plate-cap-name" data-plate-name>${escapeHtml(it.name)}</span>
        <span class="plate-cap-meta"><span data-plate-brand>${escapeHtml(it.brand || 'Unattributed')}</span><b data-plate-price>${money(it.price)}</b></span>
        <span class="plate-cap-view">View the piece</span>`;
  const slide = (it, i) => {
    const data = ` data-item="${it.id}" data-name="${escapeHtml(it.name).replace(/"/g, '&quot;')}" data-brand="${escapeHtml(it.brand || 'Unattributed').replace(/"/g, '&quot;')}" data-price="${money(it.price)}"`;
    return i === 0
      ? `<img class="hero-slide is-on" src="${mediaURL(it.photo)}" alt="" aria-hidden="true"${sizeAttrs(it.photo)}${data}
              fetchpriority="high" decoding="async" />`
      : `<img class="hero-slide" data-src="${mediaURL(it.photo)}" alt="" aria-hidden="true"${sizeAttrs(it.photo)}${data}
              decoding="async" />`;
  };

  /* The plate: the stock itself, one piece at a time under a navy wash, the
     signature still in front (motion.js mountPlate runs the rotation, the
     caption and the mark; the markup contract is pinned by scripts/smoke.mjs).
     The signature is the intro plate's own clip, drawn on once per visit.
     This is the off-season hero and carries no drop messaging (Karen,
     12 Nov 2026): the drop pane below the marquee still leads the page while
     a drop window is open. */
  /* While the sale is on, its ticker runs across the top of the plate, right
     under the header (Karen, 26 Nov 2026), and the plate's first link sends
     the visitor to the sale shelf. The ticker below the plate keeps the house
     words. */
  const sale = saleOn();
  const heroShop = sale
    ? { href: '/archive?filter=sale', label: 'Shop the holiday sale' }
    : theme
    ? { href: `/collections/${theme.id}`, label: 'Shop the highlight' }
    : { href: '/archive', label: 'Shop the archive' };
  const heroSecond = theme ? { href: '/archive', label: 'The whole archive' } : { href: '/sell', label: 'Sell to us' };
  const mark = (cls = '') => `
        <span class="plate-mark${cls ? ` ${cls}` : ''}" data-plate-mark role="img" aria-label="Tour Archive signature">
          <video class="plate-mark-webm" data-plate-webm muted playsinline preload="none" src="${BASE_URL}brand/intro-mark.webm?v=1"></video>
          <img class="plate-mark-still" src="${BASE_URL}brand/logo-parchment.png?v=1" alt=""${sizeAttrs('brand/logo-parchment.png')} decoding="async" />
        </span>`;
  /* The themed lockup: the course name is the headline, set in the display
     face on two lines (the second italic), the signature small beneath it —
     the Presidents Cup shape, in type until the title art exists. Title art
     on the record (`heroImage`) replaces the two lines when it does. */
  /* MOCKUP SWITCH (8 Dec 2026, temporary): ?hero=a|b|c in the browser, or
     TA_HERO_VARIANT at prerender, picks a lockup shape for Karen to compare.
     Removed once one is chosen. */
  const variant =
    (typeof process !== 'undefined' && process.env && process.env.TA_HERO_VARIANT) ||
    (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hero')) ||
    '2';
  /* Course photographs (Karen's own, 16 Dec 2026) stand in for the pieces
     behind variants 1 and 3; variant 2 sets one halftone plate. */
  const K = 'brand/kiawah/';
  const course = [
    ['course-clubhouse.webp', 'The clubhouse across the marsh'],
    ['course-sun.webp', 'Morning over the fairway'],
    ['course-marsh.webp', 'The marsh, late light'],
    ['course-fairway.webp', 'The waste bunkers'],
    ['course-flag.webp', 'The yellow flag'],
  ];
  const courseSlide = ([file, name], i) => {
    const src = `${BASE_URL}${K}${file}?v=1`;
    const data = ` data-name="${escapeHtml(name)}" data-brand="The Ocean Course" data-price=""`;
    return i === 0
      ? `<img class="hero-slide is-on" src="${src}" alt="" aria-hidden="true"${data} fetchpriority="high" decoding="async" />`
      : `<img class="hero-slide" data-src="${src}" alt="" aria-hidden="true"${data} decoding="async" />`;
  };
  const halftoneSlide = `<img class="hero-slide is-on hero-slide--halftone" src="${BASE_URL}${K}halftone-night.webp?v=1" alt="" aria-hidden="true" data-name="The Ocean Course" data-brand="Kiawah Island" data-price="" fetchpriority="high" decoding="async" />
      <img class="hero-slide hero-slide--halftone" data-src="${BASE_URL}${K}halftone-night-marsh.webp?v=1" alt="" aria-hidden="true" data-name="The Ocean Course" data-brand="Kiawah Island" data-price="" decoding="async" />`;
  /* Variant 3's drawing: dunes, spartina and the wind off the Atlantic, the
     one thing every account of the Ocean Course mentions. Original line work;
     the wind lines drift (motion.css respects reduced motion). */
  const windArt = `
      <svg class="kiawah-art" viewBox="0 0 600 260" aria-hidden="true" focusable="false">
        <g class="kiawah-wind" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
          <path d="M20 40 C120 30 200 52 300 40 S470 30 580 44" />
          <path d="M60 70 C150 62 230 80 330 70 S500 58 560 72" />
          <path d="M0 98 C90 92 180 108 270 98 S430 88 600 100" />
        </g>
        <path class="kiawah-dune" d="M0 200 C80 168 150 176 220 186 S360 150 440 166 S560 184 600 172" fill="none" stroke="currentColor" stroke-width="1.6" />
        <g class="kiawah-grass" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">
          ${Array.from({ length: 34 }, (_, i) => {
            const x = 12 + i * 17.4;
            const base = 200 - Math.sin(i * 0.55) * 14 - (i % 3) * 3;
            const h = 26 + ((i * 37) % 23);
            const lean = 6 + ((i * 13) % 9);
            return `<path d="M${x.toFixed(1)} ${(base + 30).toFixed(1)} Q${(x + lean / 2).toFixed(1)} ${(base + 10).toFixed(1)} ${(x + lean).toFixed(1)} ${(base + 30 - h).toFixed(1)}" />`;
          }).join('')}
        </g>
        <line x1="0" y1="236" x2="600" y2="236" stroke="currentColor" stroke-width="0.8" opacity=".5" />
      </svg>
      <p class="kiawah-stamp" data-hero-cta>Pete Dye · 1991 · On the Atlantic</p>`;
  const titleLines = `<span class="plate-title" data-hero-cta><span>${escapeHtml(theme?.heroLines?.[0] || theme?.name || '')}</span><i>${escapeHtml(theme?.heroLines?.[1] || '')}</i></span>`;
  const titleArt = theme?.heroImage
    ? `<img class="plate-title-art" src="${BASE_URL}${theme.heroImage}" alt="${escapeHtml(theme.heroImageAlt || theme.name)}"${sizeAttrs(theme.heroImage.split('?')[0])} decoding="async" data-hero-cta />`
    : titleLines;
  const lockup = !theme
    ? `
      <h1 class="plate-lockup">
        <span class="plate-word" data-hero-cta>Tour</span>
        ${mark()}
        <span class="plate-word" data-hero-cta>Archive</span>
      </h1>`
    : variant === '1'
    ? `
      ${mark('plate-mark--sm')}
      <h1 class="plate-lockup plate-lockup--theme">${titleArt}</h1>
      <p class="eyebrow plate-eyebrow" data-hero-cta>${escapeHtml(theme.drop)} · ${escapeHtml(theme.place)}</p>`
    : variant === '3'
    ? `
      <div class="kiawah-panel">
        ${mark('plate-mark--sm')}
        <p class="eyebrow plate-eyebrow" data-hero-cta>${escapeHtml(theme.drop)}</p>
        <h1 class="plate-lockup plate-lockup--theme">${titleArt}</h1>
        ${windArt}
      </div>`
    : `
      ${mark('plate-mark--sm')}
      <p class="eyebrow plate-eyebrow" data-hero-cta>${escapeHtml(theme.drop)} · ${escapeHtml(theme.place)}</p>
      <h1 class="plate-lockup plate-lockup--theme">${titleArt}</h1>
      <p class="plate-lede" data-hero-cta>${escapeHtml(theme.heroLine)}</p>`;
  const backdrop = !theme
    ? plates.map(slide).join('')
    : variant === '2'
    ? halftoneSlide
    : course.map(courseSlide).join('');
  const footSlides = theme ? (variant === '2' ? 2 : course.length) : plates.length;
  const footCap = theme
    ? `<a class="plate-cap" data-plate-cap href="/collections/${theme.id}">
        <span class="eyebrow plate-cap-eyebrow">${escapeHtml(theme.drop)} · ${escapeHtml(theme.name)}</span>
        <span class="plate-cap-name" data-plate-name>${variant === '2' ? 'The Ocean Course' : escapeHtml(course[0][1])}</span>
        <span class="plate-cap-meta"><span data-plate-brand>The Ocean Course</span><b data-plate-price></b></span>
        <span class="plate-cap-view">Shop the pieces</span>
      </a>`
    : plates.length
    ? `<a class="plate-cap" data-plate-cap href="/item/${plates[0].id}">${caption(plates[0])}
      </a>`
    : '';
  return `
  <section class="hero hero--plate${theme ? ` hero--theme hero--theme-${variant}` : ''}" data-hero data-plate${theme ? ` data-theme="${theme.id}"` : ''}>
    ${sale ? marquee(tickerWords(), 'marquee--sale marquee--top') : ''}
    <div class="hero-bg" data-hero-backdrop>
      ${backdrop}
    </div>
    <div class="plate-grain" aria-hidden="true"></div>
    <div class="wrap hero-inner plate-lock">
      ${lockup}
      <div class="plate-cta" data-hero-cta>
        <a href="${heroShop.href}">${heroShop.label}</a>
        <a href="${heroSecond.href}">${heroSecond.label}</a>
      </div>
    </div>
    ${
      footSlides
        ? `<div class="wrap plate-foot">
      ${footCap}
      ${
        footSlides > 1
          ? `<div class="plate-ctl">
        <button type="button" data-plate-prev>Prev</button>
        <span class="plate-num" data-plate-num>No. 01 / ${String(footSlides).padStart(2, '0')}</span>
        <button type="button" data-plate-next>Next</button>
      </div>`
          : ''
      }
    </div>`
        : ''
    }
    <div class="scroll-cue plate-scroll" aria-hidden="true"><i></i>Scroll</div>
    <div class="plate-bar" data-plate-bar aria-hidden="true"></div>
  </section>

  ${marquee(
    eventLed
      ? [
          `${coll ? coll.drop : 'The drop'} — ${coll ? coll.name : 'Tour Archive'}`,
          coll ? coll.place : 'East Lake, Atlanta',
          'One of one, always',
          'Photographed in house',
          'Virginia thrift &amp; estate sourcing',
          'Global submissions welcome',
        ]
      : [
          'The archive is open',
          'One of one, always',
          'Photographed in house',
          'Sourced by championship',
          'Virginia thrift &amp; estate sourcing',
          'Global submissions welcome',
        ]
  )}

  ${saleBanner()}

  ${dropFirst ? featuredSection + shopSection : shopSection + featuredSection}

  <!-- ============ THE FILES ============ -->
  <section class="section">
    <div class="wrap">
      ${sectionHead({
        eyebrow: eventLed ? 'The research behind the drop' : 'The research behind the archive',
        title: 'The Files',
        link: { href: '/collections', label: 'All collections' },
      })}
      <p class="lede" data-reveal style="margin-bottom:clamp(2rem,4vw,3rem)">
        ${
          eventLed && isHighlight(ev)
            ? `Every drop begins as a file — the championship, the course, the wardrobe that belongs to it. ${coll.drop} is a course file: ${coll.place}, open ${dateRange(ev)}, one of one.`
            : eventLed
            ? `Every drop begins as a file — the championship, the course, the wardrobe that belongs to it. ${coll.drop} is open: ${coll.place}, tournament week, one of one.`
            : 'Every drop begins as a file — the championship, the course, the wardrobe that belongs to it. The last drop is played out; the next files are being assembled course by course.'
        }
      </p>
      <div class="grid-collections" data-stagger>
        ${(eventLed ? [coll] : launchCollections()).filter(Boolean).map(collectionTile).join('')}
      </div>
    </div>
  </section>

  <!-- ============ MISSION ============ -->
  <section class="section" style="background:var(--navy);color:var(--parchment)">
    <div class="wrap">
      <div class="split">
        <div data-reveal>
          <p class="eyebrow eyebrow--brass">Our mission</p>
          <h2 class="display" style="margin:.6rem 0 1.4rem">Golf history,<br />kept in clothing.</h2>
          <p style="color:rgba(244,240,230,.74);font-weight:300;max-width:48ch">
            Golf keeps its history in trophies and scorecards. We keep it in the clothing —
            thrifted, authenticated and catalogued by the championship it belongs to, one
            piece of one, never restocked.
          </p>
          <a class="btn" href="/mission" style="border-color:rgba(244,240,230,.4);color:var(--parchment);margin-top:1.6rem" data-magnetic>
            Read the mission
          </a>
        </div>
        <ol class="process-list" style="border-color:rgba(244,240,230,.2)" data-reveal data-reveal-delay="0.1">
          <li style="border-color:rgba(244,240,230,.2)">
            <div><h3 style="color:var(--parchment)">Sourced by tournament</h3>
            <p style="color:rgba(244,240,230,.62)">Every piece is filed under the championship era it came from — the course, the week, the wardrobe that belongs to it.</p></div>
          </li>
          <li style="border-color:rgba(244,240,230,.2)">
            <div><h3 style="color:var(--parchment)">One of one, always</h3>
            <p style="color:rgba(244,240,230,.62)">Real archival garments, dated and graded honestly, photographed as found. No reproductions, no restocks — when it is gone, it is gone.</p></div>
          </li>
          <li style="border-color:rgba(244,240,230,.2)">
            <div><h3 style="color:var(--parchment)">${eventLed ? `${coll.drop}: ${coll.place}` : 'Filed by championship'}</h3>
            <p style="color:rgba(244,240,230,.62)">${
              eventLed && isHighlight(ev)
                ? `${coll.drop} is a course file — ${ev.venue}, ${ev.city}. Open ${dateRange(ev)}, one of each.`
                : eventLed
                ? `${coll.drop} opens with ${ev.title} — ${ev.venue}, ${dateRange(ev)}.`
                : 'Between championships the archive keeps listing — course by course, as the pieces surface. Every past drop stays on the shelf until its last piece is claimed.'
            }</p></div>
          </li>
        </ol>
      </div>
    </div>
  </section>`;
}
