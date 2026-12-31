/* report/prob_client.mjs — page 1's probability view, rendered in the browser (D48). T0, zero deps, no build step.
 *
 * WHY THIS IS NOT SERVER-RENDERED LIKE EVERYTHING ELSE HERE
 * The old chart put the viewport in the URL (?zoom=round&win=60&y=change), so every pan, preset or window was a page
 * load, there was no way to sit at a past instant, and "two graphs" was the only way to show a 30% team and a 1% team
 * at once. The operator's 2026-09-23 brief asks for one continuous chart the user drives: drag handles, clickable
 * round labels, an as-of playhead and continuous time-based replay. All of that is viewport state, and viewport state
 * belongs where the mouse is. The server still owns every NUMBER (report/prob_series.mjs); this file owns only
 * "which slice of it am I looking at, and as of when".
 *
 * Live and as-of are the same chart resolved at two different clocks:
 *   live    effT() = the latest observation. No playhead. Pan and zoom freely without leaving live.
 *   as-of   effT() = a time the user clicked. Everything downstream freezes to it.
 * REPLAY IS NOT A THIRD CLOCK ANY MORE (operator 2026-09-24, D50: "I can achieve exactly the same outcome just by
 * dragging the window, and with none of the lag"). It was: a playhead pinned to the right edge of a window that
 * followed it, with the future cut at the playhead — which is to say the future cut exactly where the window already
 * ended. So replay is now an AUTO-PAN: Play slides the viewport right at `speed` x real time, through the very same
 * renderFast() a drag uses, and the drawers follow the window's right edge exactly as they do for a drag.
 */

// './board_tile.mjs' and not '/board_tile.mjs': the browser resolves it relative to /prob_client.mjs and gets
// the same file, and Node can resolve it too, so tools/prob_selftest.mjs can still import this module.
import { boardTile } from './board_tile.mjs';

/* ── palette ────────────────────────────────────────────────────────────────────────────────────────────────── */
// The dataviz reference categorical order, as report/trend.mjs fixed it (validated 2026-09-19, light surface). Used
// only for the four BOARDS in the eval drawer; a team's colour is TEAM_COLOURS below.
// Identity never rests on colour alone: every line is direct-labelled at its end AND listed in the table below.
const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'];
/**
 * A TEAM'S COLOUR IS PERMANENT (operator 2026-09-24, D50). It used to be the colour of its rank slot at the effective
 * instant, so two teams swapping places swapped colours mid-replay and the chart read as broken. Now the colour is
 * the team's own, keyed on STARTING RANK: seeds 1-10 take the operator's ten hex codes in the order given (USA, IND,
 * UZB, CHN, GER, NED, AZE, HUN, FRA, ARM). Every team that has been in the top six so far is a top-10 seed (measured
 * 2026-09-24). Seeds 11 and below share one light grey: ten colours were given, and a team there is a longshot, which
 * is thinner and direct-labelled. The game cards in the drawer use the same lookup, so a federation label on a board
 * is the colour of that team's line.
 */
// operator 2026-09-25: Armenia (seed 10) takes the pink (its '#7f7f7f' read as "not a seeded team"); Hungary (seed 8),
// briefly uncoloured, then "give Hungary a game as well, and a colour": amber-gold
const TEAM_COLOURS = ['#17becf', '#ff7f0e', '#1f77b4', '#9467bd', '#2ca02c', '#d62728', '#bcbd22', '#f0b400', '#8c564b', '#e377c2'];
const OTHER_TEAM_COLOUR = '#b7bec6';
/** A team outside the top-10 seeds wherever a colour NAMES it (cards, the eval lines and table, the clocks): grey, i.e.
 * "not important" (operator 2026-09-25), a shade darker than the chart's background lines so a code stays readable. */
const NEUTRAL_TEAM_COLOUR = '#8a949e';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** A team's own colour from its starting rank, or null below seed 10. Keyed on the TEAM, never the federation. */
const ownColour = (team) => TEAM_COLOURS[(team?.rank ?? 0) - 1] ?? null;
/** The colour a team's LINE is drawn in: its own, else the shared grey. */
const teamColour = (team) => ownColour(team) ?? OTHER_TEAM_COLOUR;
const INK = '#222', MUTED = '#666', GRID = '#e6e9ed';

/* ── geometry ───────────────────────────────────────────────────────────────────────────────────────────────── */
// DESKTOP: every drawing is 1000 units wide and scaled to the page (at most 1000 px). A PHONE (operator 2026-09-27:
// "visually everything else is pretty bad, so hard to read"): a 1000-unit drawing in a 340 px column shrank to a third,
// 11-unit text to about 4 px. Below NARROW px the drawings are laid out at the column's own width instead (1 unit =
// 1 px), so text is its real size, with a narrower left axis and label gutter and a taller chart. See layout().
const NARROW = 700;
const DESKTOP = { W: 1000, H: 380, L: 52, R: 148, T: 16, B: 42, OH: 62 };
let W = 1000, H = 380, L = 52, R = 148, T = 16, B = 42;         // main chart (and the eval chart's x scale)
const PW = 4, PH = 4;                                           // plot padding
let OW = 1000, OH = 62, OL = 52, OR = 148;                      // overview strip
const OT = 6, OB = 16;
let plotW = W - L - R, plotH = H - T - B;
let ovW = OW - OL - OR, ovH = OH - OT - OB;
/** Lay the drawings out for a column `px` wide (the #prob box). → whether anything changed. */
function layout(px) {
  // (a wider label gutter while Toggle PM mid puts the market in brackets on each label)
  const g = px > 0 && px < NARROW ? { W: Math.round(px), H: Math.round(Math.min(340, Math.max(260, px * 0.8))), L: 34, R: V.show !== 'model' && V.focus == null ? 128 : 88, T: 12, B: 36, OH: 46 } : DESKTOP;
  if (g.W === W && g.H === H && g.L === L && g.R === R && g.OH === OH) return false;
  ({ W, H, L, R, T, B, OH } = g);
  OW = W; OL = L; OR = R;
  plotW = W - L - R; plotH = H - T - B; ovW = OW - OL - OR; ovH = OH - OT - OB;
  ovCache = { key: null, base: '' };   // the strip's cached drawing was made at the old width
  return true;
}

const MIN_SPAN_MS = 60e3;          // you cannot zoom tighter than a minute
// THE OVERVIEW STRIP'S OWN DOMAIN was made to dynamically zoom with the viewport (operator 2026-09-26, "hard to use
// when you're trying to focus on a narrow period"), then reverted the same day ("still impossible... let's make it
// simpler more stable"): rescaling it, however carefully gated, kept finding new ways to move the ruler a drag was
// being measured against mid-gesture — the strip's own handle would snap under an unmoved cursor. Every comparable
// platform (a trading chart's range slider, a video editor's overview ruler) keeps this coarse and stable instead:
// always the whole range, for orientation and a rough jump-to, never for fine dragging. Fine control belongs to the
// main chart's own wheel-zoom and click-drag (see rescaleOv), which never touches this domain at all.
// The three tiers (operator 2026-09-24): Favourites >= 10%, Contenders 1-10%, Longshots < 1%, each switched on or off.
const TIER_FAV = 0.10, TIER_LONG = 0.01;
const TIER_HOLD_MS = 5 * 60e3;    // a promotion must be HELD this long up to the moment shown (operator 2026-09-25; see groups)
const TIER_SMASH = 0.02;          // ...unless the price is this far past the line (2 points)
// The log axis's gridlines (and the only values its ends may take): 1, 2 and 5 times a power of ten.
const LOG_LADDER = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];
// The log axis's floor, by the LOWEST tier drawn. Without it a team knocked out of contention (sinking towards 0)
// dragged every view down to 0.1%; below the floor a line leaves the plot, as it does on a selected team's band.
const TIER_FLOOR = { fav: 0.01, mid: 0.005, long: 0.001 };
const SPEEDS = [1, 6, 30, 120, 600]; // operator 2026-09-24 (was 1 / 10 / 30 / 60 / 120 / 300)
const DEFAULT_SPEED = 30;          // operator 2026-09-25: "default 30x for everything" (was 120, the first brief's two-minute round)

/* ── tiny helpers ───────────────────────────────────────────────────────────────────────────────────────────── */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pct1 = (p) => (p == null || Number.isNaN(p) ? '—' : (100 * p).toFixed(1) + '%'); // 1 dp everywhere (the brief)
const two = (n) => String(n).padStart(2, '0');
// Local time, no zone suffix: the operator reads these as wall-clock (fleet dashboard style).
const hm = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const hms = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const dmy = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

function $(id) { return document.getElementById(id); }

/**
 * Attach a listener ONCE per element per event type.
 *
 * THE LAG (operator 2026-09-23: "the controls are extremely laggy... you can't speed up seamlessly"). `renderFast()`
 * replaces only the chart, the overview strip and the status line, but it then called `wire()`, which re-attaches a
 * click handler to EVERY [data-act] in the page — including the toolbar and the replay controls, which it had not
 * replaced. A replay frame runs on every animation frame, so a speed button collected a new identical handler sixty
 * times a second: after ten seconds of replay one click ran six hundred handlers, each triggering a full re-render.
 * The guard below makes re-wiring idempotent. Elements that a render really did replace are new objects and carry no
 * flag, so they still get their handler.
 */
function on(node, ev, fn, opts) {
  if (!node) return;
  const k = '__on_' + ev;
  if (node[k]) return;
  node[k] = true;
  node.addEventListener(ev, fn, opts);
}

/* ── payload decode ─────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * The wire format is deliberately compact (see report/prob_series.mjs). Here it becomes something a renderer can
 * index: absolute times, and one dense Float64Array per team with NaN for "no observation" so a gap BREAKS the line
 * rather than being bridged by a guess.
 */
function decode(raw) {
  const n = raw.n ?? raw.t.length;
  const T64 = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) { acc = i === 0 ? raw.t[0] : acc + raw.t[i]; T64[i] = acc; }
  const vals = new Map();
  for (const team of raw.teams) {
    const flat = raw.p[team.id] ?? raw.p[String(team.id)];
    const a = new Float64Array(n).fill(NaN);
    if (flat) {
      let k = 0, cur = NaN;
      for (let i = 0; i < n; i++) {
        while (k < flat.length && flat[k] === i) { const v = flat[k + 1]; cur = v == null ? NaN : v / 1e5; k += 2; }
        a[i] = cur;
      }
    }
    vals.set(team.id, a);
  }
  const market = new Map();
  for (const [id, segs] of Object.entries(raw.market ?? {})) {
    market.set(Number(id), segs.map((sg) => sg.map(([t, ask, bid]) => [t, ask / 1e5, bid / 1e5])));
  }
  const states = new Map((raw.st ?? []).map(([i, key, label]) => [i, { key, label }]));
  return { n, T: T64, vals, market, states, rounds: raw.rounds ?? [], r: raw.r ?? [], bf: new Set(raw.bf ?? []), cr: new Set(raw.cr ?? []), teams: raw.teams, x0: raw.x0, x1: raw.x1, now: raw.now, ended: raw.ended === true, live: raw.live ?? null, standings: raw.standings ?? [] };
}

/** Append a `since=` delta onto the decoded series in place, returning the new object. */
function appendDelta(S0, raw) {
  if (!raw.n) { S0.now = Math.max(S0.now, raw.now ?? 0); S0.x1 = Math.max(S0.x1, raw.x1 ?? 0); S0.live = raw.live ?? S0.live; S0.rounds = raw.rounds?.length ? raw.rounds : S0.rounds; return S0; }
  const D = decode(raw);
  const n = S0.n + D.n;
  const T64 = new Float64Array(n); T64.set(S0.T, 0); T64.set(D.T, S0.n);
  const vals = new Map();
  const ids = new Set([...S0.vals.keys(), ...D.vals.keys()]);
  for (const id of ids) {
    const a = new Float64Array(n).fill(NaN);
    if (S0.vals.has(id)) a.set(S0.vals.get(id), 0);
    if (D.vals.has(id)) a.set(D.vals.get(id), S0.n);
    else { const carry = S0.vals.has(id) ? S0.vals.get(id)[S0.n - 1] : NaN; for (let i = S0.n; i < n; i++) a[i] = carry; }
    vals.set(id, a);
  }
  const states = new Map(S0.states);
  for (const [i, st] of D.states) states.set(S0.n + i, st);
  const bf = new Set(S0.bf); for (const i of D.bf) bf.add(S0.n + i);
  const cr = new Set(S0.cr); for (const i of D.cr) cr.add(S0.n + i);
  const byId = new Map(S0.teams.map((t) => [t.id, t]));
  for (const t of D.teams) if (!byId.has(t.id)) { byId.set(t.id, t); S0.teams.push(t); }
  return Object.assign(S0, { n, T: T64, vals, states, bf, cr, r: [...S0.r, ...D.r], rounds: D.rounds.length ? D.rounds : S0.rounds, market: D.market.size ? D.market : S0.market, now: D.now, x1: Math.max(S0.x1, D.x1), live: raw.live ?? S0.live, standings: D.standings.length ? D.standings : S0.standings });
}

/** Index of the last observation at or before t (-1 when t precedes the series). Binary search: this runs per frame. */
function idxAt(S0, t) {
  let lo = 0, hi = S0.n - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (S0.T[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  return k;
}

/* ── view state ─────────────────────────────────────────────────────────────────────────────────────────────── */
const V = {
  t0: 0, t1: 0,                       // the viewport, and the only thing presets / round labels / handles all write to
  ov0: null, ov1: null,               // the overview strip's own domain — always the whole tournament (operator
                                       // 2026-09-26); see rescaleOv
  pin0: null, pin1: null,             // an edge locked to this exact instant (operator 2026-09-26, right-click a strip
                                       // handle): setView forces it back every time, so any drag or zoom that would
                                       // have moved it moves the OTHER edge instead — a pan becomes a zoom
  mode: 'live',                       // live | asof
  asOfT: null,
  // the auto-pan (D50): `active` = the playback controls are showing, `playing` = the window is moving
  pan: { active: false, playing: false, speed: DEFAULT_SPEED, lastReal: 0, dir: 1 },
  focus: null,                        // team id
  lastFocus: null,                    // the last team DEselecting does not forget (operator 2026-09-23)
  hoverTeam: null,
  pickMode: false,                    // "Freeze at a moment": a chart click picks a TIME, not a team
  tiers: { fav: true, mid: true, long: false },   // Favourites / Contenders / Longshots, each on or off
  show: 'model',                      // model | market | both
  y: 'level',                         // level | delta: each line as its CHANGE since the window's left edge (operator 2026-09-25)
  drawers: { games: true, evals: true, standings: false },  // games and evals open by DEFAULT (operator 2026-09-23), independent; the standings table on request
  // THE TILE ORDER (operator 2026-09-26): Evaluation above Boards, Standings last; "Move tile up" on a tile's head moves
  // it one place up for this page load (not remembered: "that's annoying"); the tutorial never points at the button.
  tiles: ['evals', 'games', 'standings'],
  standingsMore: 0,                   // "See more teams": how many extra blocks of STANDINGS_STEP rows the reader opened
  evalOpen: null,                     // which board has its detail plots expanded
  wheelZoom: true,                    // the wheel zooms the chart; a story turns it off
  // A STORY PAGE'S OWN STATE (report/story_client.mjs sets it; on the Forecast page it stays as here):
  //   cap        manual moves may not take the right edge past it (no scrolling into a chapter's future)
  //   clock      the story's replay clock, which runs on whatever the reader does with the view (D60)
  //   anchorT0   a playing chapter's fixed left edge: the window widens with the clock (anchor_left)
  //   stripLock / dragLock   the slider / dragging the chart, locked until the chapter that frees them
  //   perspective   the team every match is read from, when it plays in it ("always show USA below")
  story: { cap: null, clock: null, anchorT0: null, stripLock: false, dragLock: false, perspective: null },
};
const TILES = ['evals', 'games', 'standings'];
const STANDINGS_STEP = 12;
/** Move a tile one place up in the order, for this page load. → whether anything moved */
function moveTileUp(name) {
  const i = V.tiles.indexOf(name);
  if (i <= 0) return false;
  [V.tiles[i - 1], V.tiles[i]] = [V.tiles[i], V.tiles[i - 1]];
  return true;
}
void TILES;

let S = null;               // the decoded series
let refreshTimer = null;
/* ── story mode (D53) ───────────────────────────────────────────────────────────────────────────────────────── */
/**
 * A STORY PAGE (/story/<id>) is this same chart pointed at pinned data and driven through chapters by
 * report/story_client.mjs. Two things differ, and only two: every fetch goes to `API` (/api/story/<id>, answered from
 * report/story_<id>.json, never the live endpoints), and the live plumbing is off (no SSE, no refresh, no Return to
 * live, no round chips: the director owns the camera). The series in the browser ends at the current GATE, so the
 * page's own rules — the pan stops at the latest observation, setView clamps to it, the strip ends there — keep the
 * reader inside what the story has revealed so far. `hooks` is how the director listens.
 */
let API = '/api';
let STORY = null;
// EMBED (D65, operator 2026-09-27): /embed/<story>?part=chart|match draws ONE part of this page from a story's pinned
// data, for the figures on /how: 'chart' = the P(win) chart alone, 'match' = the Evaluation and Boards tiles alone. The
// view comes from the URL (applyViewParams, ?team=); there is no toolbar, no status line and no live plumbing.
let EMBED = null;
// `?series=a,b` on the page previews named P(win) series (report/tape.mjs) without changing series/active.json; `?series=` = the record
const SERIES_Q = (() => { try { const q = new URLSearchParams(location.search); return q.has('series') ? 'series=' + encodeURIComponent(q.get('series')) : ''; } catch { return ''; } })();
// afterRender: after every render (the director re-reads the page); onEnd: the auto-pan stopped at its end;
// boardNote({ feds, board, t }) -> HTML beside a board card's title (a story's note, e.g. "why isn't this board moving?")
export const hooks = { afterRender: null, onEnd: null, boardNote: null };
let rafHandle = null;
let lastMarketFetch = 0;

/* ── the effective clock ────────────────────────────────────────────────────────────────────────────────────── */
/** The instant the whole interface resolves to. This is the ONLY place the three modes differ. */
function effT() {
  if (V.mode === 'asof' && V.asOfT != null) return V.asOfT;
  return S ? Math.max(S.now, S.T[S.n - 1] ?? 0) : Date.now();
}

/**
 * The instant the DRAWERS resolve to. In as-of that is the playhead, as everything else. In LIVE it is the
 * right-hand edge of the viewport, not "now" (operator 2026-09-23: "since we are looking historically you know?").
 * Sitting at the live edge this is the latest state, exactly as before; pan back to round 6 and the boards, clocks and
 * evaluations are round 6's. The graph selection is the thing that decides what you are looking at. An auto-pan is a
 * pan, so while one plays the drawers follow the moving right edge.
 */
function drawerT() {
  if (V.mode !== 'live') return effT();
  return Math.min(V.t1, S ? Math.max(S.now, S.T[S.n - 1] ?? 0) : Date.now());
}

/** Is the chart showing a playhead at all? Only as-of does: live never (the brief), and an auto-pan has none. */
const hasPlayhead = () => V.mode === 'asof';

/** Which round a given instant falls in: the round in play, else the last one that started. */
function roundAt(S0, t) {
  let best = null;
  for (const r of S0.rounds) { if (r.t0 <= t) best = r; }
  return best;
}

/* ── team grouping ──────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * THE THREE TIERS (operator 2026-09-24), replacing "top 6 favourites + 10 longshots ranked at the latest instant".
 * That ranking had two faults: it was the LATEST ranking, so looking back at round 6 showed today's top six rather
 * than round 6's contenders; and a cut by RANK reshuffles whenever anyone moves (a team drops out of the favourites
 * because another rose past it).
 *
 * A team's tier is decided by ITS OWN P(win) AT THE MOMENT SHOWN (since 2026-09-25; was: the peak inside the window, held 30 min): >= 10% Favourite, 1-10% Contender, below 1%
 * Longshot, where a level counts only once it has been HELD for 30 minutes in total (a jitter above it does not). So round 6 shows round 6's field, a team changes tier only when its own number crosses a line, and
 * a team that never priced above zero in the window is not drawn at all. Each tier is switched on or off on its own,
 * so the leaders can be hidden to watch the tail. The colour is still the team's own (teamColour), never its tier's.
 * Memoised on the window: a replay frame asks several times, and the answer only changes when the window does.
 */
let tierMemo = { key: null, val: null };
/** Has the series stood at or above `thr` without a break for TIER_HOLD_MS up to `t` (index k)? A value holds until the next. */
function heldSince(a, k, thr, t) {
  if (!a || k < 0) return false;
  for (let i = k; i >= 0; i--) {
    if (!(a[i] >= thr)) return false;          // below, or a gap
    if (S.T[i] <= t - TIER_HOLD_MS) return true; // this value was already standing 5 minutes before t
  }
  return false;                                // the series starts inside the last 5 minutes
}
function groups() {
  const i0 = clamp(idxAt(S, V.t0), 0, S.n - 1), i1 = clamp(idxAt(S, V.t1), 0, S.n - 1);
  // BY THE PRICE AT THE MOMENT SHOWN (operator 2026-09-25: "Favourites only if current price is >10%, not at any time...
  // same for contenders. Seems more intuitive"), replacing the peak held for 30 minutes inside the window. "Now" is the
  // instant everything else resolves to (drawerT: the right edge, or the playhead when frozen), so a replay re-tiers a
  // team as its own number crosses a line. A team priced above zero somewhere in the window but not now (eliminated, or
  // its line ended) is still drawn, as a Longshot; one never above zero in the window is not drawn at all.
  const tAt = clamp(drawerT(), V.t0, V.t1), k = idxAt(S, tAt);
  // the clock is in the key (to 10 s): a hold can complete while no new observation arrives
  const key = `${k}|${i0}|${i1}|${S.n}|${S.teams.length}|${Math.floor(tAt / 10e3)}`;
  if (tierMemo.key === key && tierMemo.S === S) return tierMemo.val;
  const fav = [], mid = [], long = [];
  for (const t of S.teams) {
    const a = S.vals.get(t.id);
    let peak = -1;
    if (a) for (let i = i0; i <= i1; i++) { const v = a[i]; if (!Number.isNaN(v) && v > peak) peak = v; }
    if (!(peak > 0)) continue;
    const now = a && k >= 0 && !Number.isNaN(a[k]) ? a[k] : 0;
    // PROMOTION IS EARNED (operator 2026-09-25: "to pass from longshot to contender or contender to favourite, a team
    // must maintain above that threshold for 5 consecutive minutes, or smash the threshold by 2% or more"): at or above a
    // line it counts only when it has STAYED there for the 5 minutes up to the moment shown, or is 2 points clear of it.
    // Falling below a line is immediate.
    const earns = (thr) => now >= thr && (now >= thr + TIER_SMASH - 1e-12 || heldSince(a, k, thr, tAt));
    (earns(TIER_FAV) ? fav : earns(TIER_LONG) ? mid : long).push({ t, now });
  }
  const byNow = (a, b) => b.now - a.now;
  const val = { fav: fav.sort(byNow).map((x) => x.t), mid: mid.sort(byNow).map((x) => x.t), long: long.sort(byNow).map((x) => x.t) };
  tierMemo = { key, S, val };
  return val;
}

/** Everything drawn right now, each with its (permanent) colour and whether it is a longshot (thinner). */
function visible() {
  const g = groups();
  const out = [];
  for (const k of ['fav', 'mid', 'long']) if (V.tiers[k]) g[k].forEach((t) => out.push({ team: t, colour: teamColour(t), longshot: k === 'long', tier: k }));
  // never an empty chart: every tier switched off (or empty in this window) falls back to the highest one that has teams
  if (!out.length) for (const k of ['fav', 'mid', 'long']) if (g[k].length) { g[k].forEach((t) => out.push({ team: t, colour: teamColour(t), longshot: k === 'long', tier: k })); break; }
  return out;
}

/* ── scales ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const pxOf = (t) => L + plotW * ((t - V.t0) / Math.max(1, V.t1 - V.t0));
const tOf = (x) => V.t0 + ((x - L) / plotW) * (V.t1 - V.t0);

/** Round the axis top up to four readable steps, as report/trend.mjs niceMax does. */
function niceMax(want) {
  for (const step of [0.0025, 0.005, 0.01, 0.02, 0.025, 0.05, 0.1, 0.15, 0.2, 0.25]) if (want <= 4 * step) return 4 * step;
  return 1;
}

/**
 * The axis, fitted to what is actually on screen so a zoomed window is not flattened against a 0 to 100% axis.
 *
 * WITH A TEAM SELECTED the axis belongs to that team alone (operator 2026-09-23: "if i select a country, scale the
 * y axis to suit that market only"). That is the whole point of selecting one: you are comparing its model line with
 * its Polymarket bid and ask, and a 2-point disagreement is invisible on an axis sized for the field. The other lines
 * are still drawn, and simply leave the plot through the clip path rather than being flattened onto its edge.
 *
 * The selected team's axis uses the COARSE market even while the fine book is still loading, so the axis is right
 * from the first frame and does not jump when the fine copy lands (see `segsFor`).
 * → { yMin, yMax, yN }
 */
function fitY(vis, i0, i1) {
  if (yDelta) return fitDelta(vis, i0, i1);
  const span =(ids, withMarket, coarseOk) => {
    let lo = Infinity, hi = -Infinity;
    for (const id of ids) {
      const a = S.vals.get(id);
      if (a) for (let i = i0; i <= i1; i++) { const v = a[i]; if (!Number.isNaN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
      if (withMarket) for (const sg of (coarseOk ? (segsFor(id) ?? S.market.get(id)) : segsFor(id)) ?? []) for (const [t, ask, bid] of sg) { if (t < V.t0 || t > V.t1) continue; if (bid < lo) lo = bid; if (ask > hi) hi = ask; }
    }
    return { lo, hi };
  };
  if (V.focus != null) {
    const { lo, hi } = span([V.focus], true, true);
    if (Number.isFinite(lo) && Number.isFinite(hi)) return fitBand(lo, hi);
    return { yMin: 0, yMax: 1, yN: 4 };
  }
  // THE FIELD IS DRAWN ON A LOG AXIS (operator 2026-09-24): a 1% team and a 75% team on one linear axis flattens the
  // one you are trying to watch. On a log axis 2% to 4% moves as far as 20% to 40%, which is how odds reprice.
  // The ends come from the ladder: the bottom is the lowest POSITIVE value drawn (a team at 0 sits on the floor).
  let lo = Infinity, hi = -Infinity;
  for (const s of vis) {
    const a = S.vals.get(s.team.id);
    if (a) for (let i = i0; i <= i1; i++) { const v = a[i]; if (v > 0) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  }
  // TOGGLE PM, WITH NO TEAM FOLLOWED (operator 2026-09-26): every team's bid-ask is now drawn too, from the coarse
  // copy — fold it into the fit, or a team whose market has drifted from its model line would simply run off the top
  // or bottom of an axis sized to the model alone.
  if (V.show !== 'model') { const m = span(vis.map((s) => s.team.id), true, true); if (m.lo < lo) lo = m.lo; if (m.hi > hi) hi = m.hi; }
  const floor = Math.min(...vis.map((s) => TIER_FLOOR[s.tier] ?? LOG_LADDER[0]));
  return logFit(Math.max(lo, floor), hi);
}

/** Log-axis ends from LOG_LADDER: the rung at or below the lowest value, the rung at or above the highest (+5%). */
export function logFit(lo, hi) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { yMin: 0.01, yMax: 1, yN: 0, log: true };
  const top = Math.min(1, hi * 1.05);
  let yMin = LOG_LADDER[0], yMax = 1;
  for (const v of LOG_LADDER) if (v <= lo + 1e-12) yMin = v;
  for (const v of [...LOG_LADDER].reverse()) if (v >= top - 1e-12) yMax = v;
  if (yMax <= yMin) yMax = LOG_LADDER[Math.min(LOG_LADDER.length - 1, LOG_LADDER.indexOf(yMin) + 1)];
  return { yMin, yMax, yN: 0, log: true };
}

// Gridline steps that read cleanly as percentages: 1, 2, 2.5 and 5 times a power of ten.
const NICE_STEPS = [0.00025, 0.0005, 0.001, 0.002, 0.0025, 0.005, 0.01, 0.02, 0.025, 0.05, 0.1, 0.2, 0.25];
/**
 * The tightest axis from that ladder that still contains [lo, hi] plus a margin. FOUR or FIVE steps, not four only:
 * insisting on four made the ladder jump 10% to 25% and opened a selected team's axis to 0-100%, which is the exact
 * flattening this fit exists to prevent. Five steps of 10% covers the same data in 0-50%.
 */
export function fitBand(lo, hi) {
  const pad = Math.max(0.003, (hi - lo) * 0.15);
  let best = null;
  for (const q of NICE_STEPS) {
    for (const n of [4, 5]) {
      const y0 = Math.max(0, Math.floor((lo - pad) / q) * q);
      const y1 = y0 + n * q;
      if (y1 + 1e-12 < hi + pad || y1 > 1 + 1e-9) continue;
      if (!best || y1 - y0 < best.yMax - best.yMin) best = { yMin: +y0.toFixed(6), yMax: +Math.min(1, y1).toFixed(6), yN: n };
    }
  }
  return best ?? { yMin: 0, yMax: 1, yN: 4 };
}

let yMin = 0, yMax = 1, yN = 4, yLog = false;

/* ── the delta view ─────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * THE CHANGE VIEW, BACK (operator 2026-09-25: "at some point we lost our view of delta... bring back delta view, if it
 * can support PM bid-ask as well as model"). The old server-drawn page had it (`?y=change`, report/trend.mjs); the
 * browser chart of D48 did not. Each model line is drawn as its value MINUS its value at the window's left edge, in
 * percentage points on a linear axis through zero; the selected team's Polymarket bid and ask are drawn minus the
 * MARKET's own mid at that edge, so both start at zero (the band at ± half its spread) and each shows how far it moved.
 * The reference is the left edge, so it moves with the window: drag or replay and every line re-bases.
 */
let yDelta = false, refModel = new Map(), refMkt = new Map();
function computeRefs(i0, i1) {
  refModel = new Map(); refMkt = new Map();
  if (!yDelta) return;
  const k0 = idxAt(S, V.t0);
  for (const t of S.teams) {
    const a = S.vals.get(t.id);
    if (!a) continue;
    let r = k0 >= 0 ? a[k0] : NaN;
    if (Number.isNaN(r)) for (let i = Math.max(0, i0); i <= i1; i++) if (!Number.isNaN(a[i])) { r = a[i]; break; }   // a line that starts inside the window
    if (!Number.isNaN(r)) refModel.set(t.id, r);
  }
  // the focused team's band is always shown, PM toggle or not; every OTHER team's ref is needed only once Toggle PM
  // turns their bid-ask on too (operator 2026-09-26) — computing it for the whole field otherwise would be wasted
  const ids = new Set(V.focus != null ? [V.focus] : []);
  if (V.show !== 'model') for (const t of S.teams) ids.add(t.id);
  for (const id of ids) { const m = mktRef(id); if (m != null) refMkt.set(id, m); }
}
/** The market's mid at the window's left edge (the quote standing there), else its first quote inside the window. */
function mktRef(id) {
  const bk = bookAt(id, V.t0);
  if (bk) return (bk.ask + bk.bid) / 2;
  for (const sg of segsFor(id) ?? []) for (const [t, ask, bid] of sg) if (t >= V.t0 && t <= V.t1) return (ask + bid) / 2;
  return null;
}
/** What to subtract from a team's model value / market quote: 0 on the level view, NaN when there is no reference. */
const dM = (id) => (yDelta ? refModel.get(id) ?? NaN : 0);
const dK = (id) => (yDelta ? refMkt.get(id) ?? NaN : 0);
/** A change in points, signed: +1.2 pp / −0.4 pp. */
const ppSigned = (d) => (Number.isNaN(d) ? '—' : `${d > 5e-5 ? '+' : d < -5e-5 ? '−' : ''}${Math.abs(100 * d).toFixed(1)} pp`);
/** The delta axis: a linear range through zero, in 1-2-2.5-5 steps, four to six of them. */
export function deltaAxis(lo, hi) {
  lo = Math.min(lo, 0); hi = Math.max(hi, 0);
  const pad = Math.max(0.002, (hi - lo) * 0.1);
  lo -= pad; hi += pad;
  for (const q of [...NICE_STEPS, 0.5]) {
    const y0 = Math.floor(lo / q) * q, y1 = Math.ceil(hi / q) * q, n = Math.round((y1 - y0) / q);
    if (n <= 6) return { yMin: +y0.toFixed(6), yMax: +y1.toFixed(6), yN: Math.max(1, n), log: false };
  }
  return { yMin: -1, yMax: 1, yN: 4, log: false };
}
function fitDelta(vis, i0, i1) {
  let lo = 0, hi = 0;
  const ids = V.focus != null ? [V.focus] : vis.map((s) => s.team.id);   // a selected team owns the axis, as on the level view
  for (const id of ids) {
    const a = S.vals.get(id), r = refModel.get(id);
    if (!a || r == null) continue;
    for (let i = i0; i <= i1; i++) { const v = a[i] - r; if (!Number.isNaN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  }
  if (V.focus != null && refMkt.has(V.focus)) {
    const r = refMkt.get(V.focus);
    for (const sg of segsFor(V.focus) ?? []) for (const [t, ask, bid] of sg) { if (t < V.t0 || t > V.t1) continue; if (bid - r < lo) lo = bid - r; if (ask - r > hi) hi = ask - r; }
  }
  // TOGGLE PM, WITH NO TEAM FOLLOWED: same reasoning as fitY's log-axis branch — fold every visible team's market
  // delta in too, or its bid-ask would simply run off an axis sized to the model lines alone.
  if (V.focus == null && V.show !== 'model') {
    for (const id of ids) {
      const r = refMkt.get(id);
      if (r == null) continue;
      for (const sg of segsFor(id) ?? []) for (const [t, ask, bid] of sg) { if (t < V.t0 || t > V.t1) continue; if (bid - r < lo) lo = bid - r; if (ask - r > hi) hi = ask - r; }
    }
  }
  return deltaAxis(lo, hi);
}
/** A fitted band (a team is selected) is a plain linear axis; the field is on the log axis. */
const banded = () => !yLog && (yMin > 0 || V.focus != null);
/**
 * On a banded axis nothing is clamped: a line outside the selected team's range LEAVES the plot through the clip
 * path, which is honest, where flattening it onto the edge would draw a value it never had.
 */
function pyOf(p) {
  if (Number.isNaN(p)) return NaN;
  const inner = plotH - 2 * PH, top = T + PH;
  let f;
  // below the floor a line LEAVES the plot through the clip path (as on the banded axis) rather than running flat
  // along the bottom edge at a value it never had
  if (yDelta) f = (p - yMin) / Math.max(1e-9, yMax - yMin);   // a change: linear through zero, never clamped
  else if (yLog) f = Math.min(1, (Math.log(Math.max(p, 1e-6)) - Math.log(yMin)) / (Math.log(yMax) - Math.log(yMin)));
  else if (banded()) f = (p - yMin) / Math.max(1e-9, yMax - yMin);
  else f = clamp(p / yMax, 0, 1);
  return top + inner * (1 - f);
}

/** The y gridline values: the ladder rungs on the log axis, even steps on the banded and the plain one. */
function yTicks() {
  if (yDelta) { const out = []; for (let k = 0; k <= yN; k++) out.push(yMin + (k / yN) * (yMax - yMin)); return out; }
  if (yLog) return LOG_LADDER.filter((v) => v >= yMin - 1e-12 && v <= yMax + 1e-12);
  if (banded()) { const out = []; for (let k = 0; k <= yN; k++) out.push(yMin + (k / yN) * (yMax - yMin)); return out; }
  return [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
}

/**
 * Decimals for the gridline labels: the FEWEST that still print every tick exactly. A 68-76% band in steps of 2 needs
 * none; a 0-50% band in steps of 12.5 needs one, and printing it with none gives "13%" on a line that means 12.5%.
 */
function yDp() {
  const vs = yTicks().map((v) => 100 * v);
  for (const dp of [0, 1]) if (vs.every((v) => Math.abs(v - Number(v.toFixed(dp))) < 1e-9)) return dp;
  return 2;
}

/* ── x ticks ────────────────────────────────────────────────────────────────────────────────────────────────── */
const STEPS = [60e3, 2 * 60e3, 5 * 60e3, 10 * 60e3, 15 * 60e3, 30 * 60e3, 3600e3, 2 * 3600e3, 3 * 3600e3, 6 * 3600e3, 12 * 3600e3, 86400e3, 2 * 86400e3];
/**
 * Ticks for the current span. The brief: "at windows narrower than 12 to 24 hours, display clock times as well as
 * dates" — so under a day the ticks carry the clock and a second row names the day when it turns over.
 */
function xTicks() {
  const span = V.t1 - V.t0;
  const most = plotW >= 700 ? 9 : Math.max(3, Math.floor(plotW / 60));   // nine on the desktop; a label per ~60 px on a phone
  const step = STEPS.find((s) => span / s <= most) ?? STEPS[STEPS.length - 1];
  const clock = span <= 26 * 3600e3;
  const out = [];
  const start = Math.ceil(V.t0 / step) * step;
  for (let t = start; t <= V.t1; t += step) out.push({ t, label: clock ? hm(t) : dmy(t) });
  if (clock) {
    let seen = null;
    for (const o of out) { const k = dayKey(o.t); if (k !== seen) { o.day = dmy(o.t); seen = k; } }
    if (out.length && !out[0].day) out[0].day = dmy(out[0].t);
  }
  return out;
}

/* ── line building ──────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * A path for one team over the visible index range, downsampled to at most four points per pixel column (first, min,
 * max, last). A round can hold thousands of ticks; drawing them all is both slow and invisible. Min and max are kept
 * so a spike inside a column is never smoothed away, and a NaN always breaks the pen.
 */
/**
 * A model line as STEPS (operator 2026-09-24: "they should be steps ... ugly truth is better"). P(win) changes in
 * jumps, when a board moves or a result lands; a straight segment between two updates drew a drift that never
 * happened, and at the window's right edge it drew the slope towards the NEXT update, i.e. the future (a replay showed
 * India climbing past the value it actually had at that instant). So each value is held flat until the next one
 * replaces it, and the line ends at the last update at or before `i1`, held flat to `tEnd` (the right edge).
 * Decimated per pixel column: within one column the moves are a vertical run (first, low, high, last).
 */
function pathFor(a, i0, i1, tEnd = null, base = 0) {
  let d = '', pen = false, col = -1, py = null, first = null, lo = null, hi = null, last = null;
  const flush = () => {
    if (first == null) return;
    const x = first[0];
    if (!pen) { d += `M${x.toFixed(1)},${first[1].toFixed(1)}`; pen = true; }
    else d += `L${x.toFixed(1)},${py.toFixed(1)}L${x.toFixed(1)},${first[1].toFixed(1)}`; // hold, then jump
    for (const y of [lo, hi, last]) d += `L${x.toFixed(1)},${y.toFixed(1)}`;
    py = last;
    first = null;
  };
  for (let i = i0; i <= i1; i++) {
    const v = a[i];
    if (Number.isNaN(v)) { flush(); pen = false; col = -1; py = null; continue; } // a real gap stays a gap
    const x = pxOf(S.T[i]), y = pyOf(v - base), c = Math.round(x);
    if (c !== col) { flush(); col = c; first = [x, y]; lo = y; hi = y; last = y; continue; }
    if (y < lo) lo = y;
    if (y > hi) hi = y;
    last = y;
  }
  flush();
  // the last value stands until the next update, which has not happened yet at the right edge
  if (pen && py != null && tEnd != null) d += `L${pxOf(tEnd).toFixed(1)},${py.toFixed(1)}`;
  return d;
}

/**
 * A quote HOLDS TO THE RIGHT EDGE when the segment carries on past it (operator 2026-09-24: "look at this blank
 * period, then suddenly prices move"). The tape records CHANGES, so in a quiet book the last row can sit long before
 * the window's right edge, while the next one is beyond it. Drawing only up to the last row left the band stopping
 * short and then jumping forward as a change scrolled in, which is what a replay showed: the band's end slid from the
 * edge to a quarter of the way across and back. A row beyond the edge proves the price stood until then; a segment
 * that ENDS inside the window (the end of the data, or a break) still stops at its last row.
 */
const heldToEdge = (sg, k) => k < sg.length;   // k = index of the first row past the right edge

/** A market side (ask, bid, or their mid) as a STEP path: a quote holds until the next one replaces it. */
function marketPath(segs, side, base = 0) {
  let d = '';
  for (const sg of segs) {
    let pen = false, py = null;
    for (const row of sg) {
      const [t] = row, v = (side === 'ask' ? row[1] : side === 'bid' ? row[2] : (row[1] + row[2]) / 2) - base;
      if (t > V.t1 + 1) { if (pen) d += `L${pxOf(V.t1).toFixed(1)},${py.toFixed(1)}`; break; }   // held to the edge
      const x = pxOf(Math.max(t, V.t0 - 10)), y = pyOf(v);
      if (!pen) { d += `M${x.toFixed(1)},${(py ?? y).toFixed(1)}`; pen = true; }
      if (py != null && py !== y) d += `L${x.toFixed(1)},${py.toFixed(1)}`;
      d += `L${x.toFixed(1)},${y.toFixed(1)}`;
      py = y;
    }
  }
  return d;
}

/** A market band (bid to ask) for the focused team, as a closed step polygon. */
function marketBand(segs, base = 0) {
  let d = '';
  for (const sg0 of segs) {
    const sg = base ? sg0.map(([t, a, b]) => [t, a - base, b - base]) : sg0;   // the delta view: minus the market's own reference
    const rows = sg.filter(([t]) => t <= V.t1);
    // held to the right edge when the segment carries on past it (see heldToEdge)
    if (rows.length && heldToEdge(sg, rows.length)) { const last = rows[rows.length - 1]; if (last[0] < V.t1) rows.push([V.t1, last[1], last[2]]); }
    if (rows.length < 2) continue;
    let p = '';
    rows.forEach((row, k) => { const x = pxOf(row[0]), y = pyOf(row[1]); p += `${k ? 'L' : 'M'}${x.toFixed(1)},${(k ? pyOf(rows[k - 1][1]) : y).toFixed(1)}L${x.toFixed(1)},${y.toFixed(1)}`; });
    for (let k = rows.length - 1; k >= 0; k--) { const x = pxOf(rows[k][0]), y = pyOf(rows[k][2]); p += `L${x.toFixed(1)},${y.toFixed(1)}`; if (k) p += `L${x.toFixed(1)},${pyOf(rows[k - 1][2]).toFixed(1)}`; }
    d += p + 'Z';
  }
  return d;
}

/* ── the selected team's book, at the resolution of what is on screen ───────────────────────────────────────── */
/**
 * /api/series has to bucket the whole event to ~600 samples per team, which is one every twenty minutes. That is the
 * right trade for twenty-four overview lines and wrong for the one team you selected: zoomed into a round its band
 * had sixteen distinct x positions, and into an hour, three. So the selected team's book is fetched again for the
 * window actually on screen (/api/book) and used in preference to the coarse copy.
 *
 * THE SELECTED TEAM IS NEVER DRAWN FROM THE COARSE COPY (operator 2026-09-23: "it seems almost like there's two
 * polymarket datasets, and it displays one first briefly before the other" — it did: the coarse band was painted, then
 * replaced by the fine one a fraction of a second later). While the fine book is on its way, the band is simply not
 * drawn, so it appears once, correct. The AXIS still uses the coarse copy (see fitY), so it does not jump either.
 */
let book = { id: null, t0: 0, t1: 0, segs: null };
let bookTimer = null, bookReq = 0, bookPending = false, bookFailAt = 0;
/**
 * THE LIVE STREAM, ON THE PAGE (operator 2026-09-24: "we're using a websocket so we should have a livestream of
 * prices"). The server always had it; the page did not, because the band was only ever refetched when the window
 * moved, and a copy ended at the moment it was fetched. Now the `market` push carries each changed top, and a change
 * for the selected team is appended to its band at once. While the stream is open the last price is also drawn up to
 * the chart's right edge (liveTail): the socket would have pushed any change, so "unchanged since" is known, not guessed.
 */
let streamOpen = false;
function applyTops(tops) {
  if (!S || !Array.isArray(tops) || !tops.length) return;
  let moved = false, newest = -Infinity;
  for (const x of tops) {
    if (!Number.isFinite(x.t)) continue;
    newest = Math.max(newest, x.t);
    if (x.id !== book.id || !book.segs?.length) continue;
    const sg = book.segs[book.segs.length - 1], last = sg[sg.length - 1];
    if (last && x.t <= last[0]) continue;             // older than what the copy already holds
    sg.push([x.t, x.k, x.b]);
    book.t1 = Math.max(book.t1, x.t);
    moved = true;
  }
  // the chart's live edge is "now", and a market move IS news of now: a window sitting at the live edge follows it,
  // exactly as refresh() does for a model tick. Without this the edge stopped at the model's last update, and a
  // price change after it sat off the right of the chart until the model next moved.
  if (Number.isFinite(newest) && newest > S.now && V.mode === 'live' && !V.pan.active && !S.ended) {   // an ended event has no live edge to move
    const following = V.t1 >= Math.max(S.T[S.n - 1] ?? 0, S.now) - 5 * 60e3;
    S.now = newest;
    if (following) { const w = V.t1 - V.t0; setView(S.now - w, S.now); book.t1 = Math.max(book.t1, S.now); moved = true; }
  }
  if (moved && root && !V.pan.playing) renderFast();
}
/** The selected team's segments with the last price held to the right edge, while the stream is live. */
function liveTail(segs) {
  if (!segs?.length || !streamOpen || V.mode !== 'live' || S.ended) return segs;
  const sg = segs[segs.length - 1], last = sg[sg.length - 1];
  const edge = Math.min(V.t1, Date.now());
  // only a copy that reaches the latest data is live; an older window keeps what it was fetched with
  if (!last || edge <= last[0] || book.t1 < (S.T[S.n - 1] ?? S.now) - 1) return segs;
  return [...segs.slice(0, -1), [...sg, [edge, last[1], last[2]]]];
}

/** Segments to DRAW for a team: the fine copy for the selection, the coarse one for everybody else. */
function segsFor(id) {
  if (book.segs && book.id === id) return book.segs;
  if (id === V.focus) {
    // a copy prefetched for this team (prefetchBooks) is drawn AT ONCE; ensureBook then tops it up if it falls short
    const c = bookCache.get(id);
    if (usable(c)) { book = c; return book.segs; }
    return null;                            // the fine copy is coming; draw nothing rather than the wrong resolution
  }
  return S.market.get(id) ?? null;
}

/**
 * PREFETCH (operator 2026-09-24: "still a half-second lag between clicking a line and the price appearing"). The
 * selected team's book was fetched only once it was clicked, so a click waited a round trip, and longer whenever the
 * single-threaded server was busy with a series refresh or a match. Now, once the view has settled, the books of the
 * teams on screen are fetched in the background, ONE AT A TIME, and a click draws from that copy immediately.
 * A copy is usable if it covers the window's start and reaches within 10 minutes of its end (the live edge moves every
 * second; ensureBook fills the last minutes a moment later) at no coarser than the fetch would give.
 */
const bookCache = new Map();
let prefetchTimer = null, prefetching = false;
const usable = (b) => !!b?.segs && b.t0 <= V.t0 + 1 && b.t1 >= V.t1 - 10 * 60e3 && (b.t1 - b.t0) <= 3 * (V.t1 - V.t0);
function prefetchBooks() {
  if (typeof fetch === 'undefined' || !S || V.pan.playing || prefetching) return;
  // nothing to do (the usual case at the live edge, which redraws every second): leave any pending pass alone
  if (visible().slice(0, 16).every((s) => s.team.id === V.focus || usable(bookCache.get(s.team.id)))) return;
  clearTimeout(prefetchTimer);
  prefetchTimer = setTimeout(async () => {
    prefetching = true;
    try {
      // each team is checked against the view AS IT IS when its turn comes, so a pass that outlives a pan fetches for
      // the new window rather than the old one
      for (const s of visible().slice(0, 16)) {
        const id = s.team.id;
        if (V.pan.playing) return;
        if (id === V.focus || usable(bookCache.get(id))) continue;
        const w = V.t1 - V.t0, pad = w * 0.25;
        const t0 = Math.max(S.x0, V.t0 - pad), t1 = Math.min(Math.max(S.x1, S.now), V.t1 + pad);
        try {
          const d = await (await fetch(`${API}/book?id=${id}&t0=${Math.round(t0)}&t1=${Math.round(t1)}`)).json();
          if (!d.error) bookCache.set(id, { id, t0, t1, segs: (d.segs ?? []).map((sg) => sg.map(([t, ask, bid]) => [t, ask / 1e5, bid / 1e5])) });
        } catch { /* a missed prefetch only means a click waits, as before */ }
      }
    } finally { prefetching = false; }
  }, 600);
}
/** Refetch when the view leaves what we hold, or when it has zoomed in far enough that the copy is coarse. */
function bookStale() {
  if (V.focus == null) return false;
  if (book.id !== V.focus || !book.segs) return true;
  if (V.t0 < book.t0 - 1 || V.t1 > book.t1 + 1) return true;
  // during an auto-pan, fetch the next stretch while half a window is still in hand, so the band never runs out
  // (not once the copy already reaches the end of the data: there is nothing further to fetch)
  if (V.pan.playing && V.pan.dir >= 0 && book.t1 < Math.max(S.x1, S.now) - 1 && V.t1 > book.t1 - 0.5 * (V.t1 - V.t0)) return true;
  // rewinding: the same, looking BEHIND the window (never past the start of the data)
  if (V.pan.playing && V.pan.dir < 0 && book.t0 > S.x0 + 1 && V.t0 < book.t0 + 0.5 * (V.t1 - V.t0)) return true;
  return (book.t1 - book.t0) > 3 * (V.t1 - V.t0);
}
function ensureBook() {
  if (V.focus == null) { if (book.segs) book = { id: null, t0: 0, t1: 0, segs: null }; bookPending = false; return; }
  if (!bookStale()) return;
  // AN AUTO-PAN MOVES THE WINDOW EVERY FRAME, so the 220 ms "wait for the gesture to settle" below would be re-armed
  // sixty times a second and never fire: the band would stop where the last copy ended. While playing there is one
  // request in flight at a time, sent at once, and it reaches a whole window AHEAD of the right edge.
  if (V.pan.playing && (bookPending || Date.now() - bookFailAt < 2000)) return;
  clearTimeout(bookTimer);
  const w = V.t1 - V.t0, pad = w * 0.25, rew = V.pan.playing && V.pan.dir < 0;
  const ahead = V.pan.playing && !rew ? w : pad, behind = rew ? w : pad;   // a whole window the way the pan is moving
  const t0 = Math.max(S.x0, V.t0 - behind), t1 = Math.min(Math.max(S.x1, S.now), V.t1 + ahead);
  const id = V.focus, my = ++bookReq;
  bookPending = true;
  // a NEW selection fetches at once (nothing is on screen for it yet); a pan or zoom waits for the gesture to settle
  const wait = book.id === id && !V.pan.playing ? 220 : 0;
  bookTimer = setTimeout(() => {
    fetch(`${API}/book?id=${id}&t0=${Math.round(t0)}&t1=${Math.round(t1)}`)
      .then((r) => r.json())
      .then((d) => {
        if (my !== bookReq) return;                      // a newer request owns bookPending now
        bookPending = false;                             // cleared on EVERY answer: a stuck flag would block the auto-pan's next fetch
        // the selection moved on while this was in flight: ask for the new one now (paused, nothing else would)
        if (V.focus !== id) return ensureBook();
        if (d.error) { bookFailAt = Date.now(); return; }
        book = { id, t0, t1, segs: (d.segs ?? []).map((sg) => sg.map(([t, ask, bid]) => [t, ask / 1e5, bid / 1e5])) };
        bookCache.set(id, book);
        renderFast();
      })
      .catch(() => { if (my === bookReq) { bookPending = false; bookFailAt = Date.now(); } });
  }, wait);
}

/** The market mid at t for one team, or null where the socket was not watching. */
function midAt(id, t) {
  for (const sg of segsFor(id) ?? []) {
    if (!sg.length || t < sg[0][0] || t > sg[sg.length - 1][0]) continue;
    let k = -1;
    for (let j = 0; j < sg.length && sg[j][0] <= t; j++) k = j;
    if (k >= 0) return (sg[k][1] + sg[k][2]) / 2;
  }
  return null;
}
/**
 * The market bid/ask at t, for the tooltip and the standings table: the latest quote at or before t. A quote HOLDS
 * until the next one replaces it (D51), so a t past the last known quote still has one; it used to return nothing
 * there, which left the standings' market column blank at a chapter's opening instant (2026-09-25).
 */
function bookAt(id, t) {
  let out = null;
  for (const sg of segsFor(id) ?? []) {
    if (!sg.length || t < sg[0][0]) continue;
    let k = -1;
    for (let j = 0; j < sg.length && sg[j][0] <= t; j++) k = j;
    if (k >= 0) out = { ask: sg[k][1], bid: sg[k][2] };
  }
  return out;
}

/* ── the main chart ─────────────────────────────────────────────────────────────────────────────────────────── */
function renderChart() {
  const vis = visible();
  // NOTHING PAST THE RIGHT EDGE: i1 is the last update at or before it (was one past it, which the clip path cropped
  // but which still set the slope of the last segment and the axis). -1 = the window ends before the first update.
  const i0 = Math.max(0, idxAt(S, V.t0)), i1 = Math.min(idxAt(S, V.t1), S.n - 1);
  const tEnd = Math.min(V.t1, Math.max(S.T[S.n - 1] ?? 0, S.now ?? 0));   // hold to the edge, never past "now"
  yDelta = V.y === 'delta';
  computeRefs(i0, i1);
  ({ yMin, yMax, yN, log: yLog = false } = fitY(vis, i0, i1));
  let g = '';

  // the pre-tournament period is LABELLED, not shaded (operator 2026-09-23): it is the same chart as the rest, and a
  // tinted block implied the numbers in it were of a different kind
  // ON THE X AXIS, among the dates and the round labels (operator 2026-09-27: "pre-tournament should appear on the bottom
  // x axis, not top"): centred in the stretch before R1 where it fits, else as far left as it must go, which may be under
  // the y-axis labels (that corner of the axis row is empty); its right edge always stops short of R1's label. On the
  // whole-tournament view the stretch is a day of twelve, so it often runs left; where even that cannot hold the word
  // (a phone) it is "Pre", and nothing below that. A date label under it gives way (see x ticks).
  const r1 = S.rounds.find((r) => r.n === 1);
  let pre = null;
  if (r1 && r1.t0 > V.t0) {
    const x = clamp(pxOf(r1.t0), L, L + plotW), right = x - 14;
    const label = right - 2 >= 86 ? 'Pre-tournament' : right - 2 >= 24 ? 'Pre' : null;
    if (label) {
      const half = label === 'Pre' ? 11 : 43, cx = clamp((L + x) / 2, 2 + half, right - half);
      pre = { cx, half };
      g += `<text class="pc-bandlabel" x="${cx.toFixed(1)}" y="${T + plotH + 17}" text-anchor="middle" font-size="11" fill="${MUTED}">${label}</text>`;
    }
  }
  // y gridlines
  const dp = yDp();
  for (const v of yTicks()) {
    const y = pyOf(v);
    // a log rung prints with its own decimals (0.1%, 2%, 50%); a linear axis with the fewest that print them all
    const lab = yDelta ? `${v > 1e-9 ? '+' : v < -1e-9 ? '−' : ''}${Math.abs(100 * v).toFixed(dp)}` : yLog ? String(+(100 * v).toFixed(2)) : (100 * v).toFixed(dp);
    g += `<line x1="${L}" x2="${L + plotW}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/>` +
      `<text class="pc-ytick" x="${L - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${MUTED}">${lab}${yDelta ? '' : '%'}</text>`;   // pc-ytick: a story may spotlight the axis
  }
  // the delta view: zero is the reference (the window's left edge), drawn heavier, and the axis says its unit
  if (yDelta) {
    const y0 = pyOf(0);
    g += `<line x1="${L}" x2="${L + plotW}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="#9aa4ae" stroke-dasharray="3 3"/>` +
      `<text x="${L - 6}" y="${T - 4}" text-anchor="end" font-size="10" fill="${MUTED}">pp</text>`;
  }
  // round markers at each round START, the clickable label ON THE X AXIS among the dates (operator 2026-09-25: "put
  // R1, R2 etc on the bottom, in between dates"); a date label that would collide with one gives way
  const rXs = [];
  for (const r of S.rounds) {
    if (r.t0 < V.t0 || r.t0 > V.t1) continue;
    const x = pxOf(r.t0);
    rXs.push(x);
    // the SAME grey as the gridlines, so dark mode remaps it with them
    g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${T + plotH}" stroke="${GRID}" stroke-dasharray="3 3"/>` +
      `<text class="rmark" data-round="${r.n}" x="${x.toFixed(1)}" y="${T + plotH + 17}" text-anchor="middle" font-size="11" font-weight="700" fill="${MUTED}" style="cursor:pointer">R${r.n}</text>`;
  }
  // x ticks
  for (const tk of xTicks()) {
    const x = pxOf(tk.t);
    const clash = rXs.some((rx) => Math.abs(rx - x) < 34) || (pre && Math.abs(pre.cx - x) < pre.half + 24);
    g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T + plotH}" y2="${T + plotH + 4}" stroke="${GRID}"/>` +
      (clash ? '' : `<text x="${x.toFixed(1)}" y="${T + plotH + 17}" text-anchor="middle" font-size="11" fill="${MUTED}">${esc(tk.label)}</text>`) +
      (tk.day ? `<text x="${x.toFixed(1)}" y="${T + plotH + 30}" text-anchor="middle" font-size="10" fill="#8a949e">${esc(tk.day)}</text>` : '');
  }

  const clipId = 'pc-clip';
  g += `<defs><clipPath id="${clipId}"><rect x="${L}" y="${T}" width="${plotW}" height="${plotH}"/></clipPath></defs><g clip-path="url(#${clipId})">`;

  // the focused team's Polymarket band sits UNDER the lines
  if (V.focus != null && segsFor(V.focus)) {
    const segs = liveTail(segsFor(V.focus)), col = teamColour(S.teams.find((t) => t.id === V.focus));
    const mb = dK(V.focus);   // 0 on the level view; the market's own mid at the left edge on the delta view
    if (!Number.isNaN(mb)) {
      const band = marketBand(segs, mb);
      // the classes come LAST: tools/prob_selftest.mjs reads these two paths by `<path d="…" fill=…` (the band-holds-to-
      // the-edge test), and a story's director outlines them by class (report/story_client.mjs, `point: band`)
      if (band) g += `<path d="${band}" fill="${col}" fill-opacity="0.13" stroke="none" class="pc-band"/>`;
      for (const side of ['ask', 'bid']) { const d = marketPath(segs, side, mb); if (d) g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.3" stroke-dasharray="4 3" class="pc-bookline"/>`; }
    }
  }
  // TOGGLE PM MID (operator 2026-09-27, was every team's bid AND ask since 2026-09-26): each visible team's Polymarket
  // MID, one thin dashed line in its own colour, from the coarse copy (segsFor falls back to it, ~one point per 20 min:
  // plenty for an overview). A followed team shows its own band instead, and then the other teams' mids go too ("on
  // clicking a line, hide the mid even if toggled").
  if (V.show !== 'model' && V.focus == null) {
    for (const s of vis) {
      const segs = segsFor(s.team.id);
      if (!segs) continue;
      const base = dK(s.team.id);
      if (Number.isNaN(base)) continue;   // the delta view, and this team's market never had a reference point
      const d = marketPath(segs, 'mid', base);
      if (d) g += `<path class="pc-mkt" data-team="${s.team.id}" data-side="mid" d="${d}" fill="none" stroke="${s.colour}" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.9"/>`;
    }
  }
  // the model lines
  if (V.show !== 'market') {
    for (const s of vis) {
      const base = dM(s.team.id);
      if (Number.isNaN(base)) continue;   // the delta view, and no value anywhere in the window to measure from
      const d = pathFor(S.vals.get(s.team.id), i0, i1, tEnd, base);
      if (!d) continue;
      // longshots are thinner but SOLID: a dash means Polymarket on this chart, and nothing else
      g += `<path class="pc-line" data-team="${s.team.id}" data-w="${s.longshot ? 1.5 : 2}" d="${d}" fill="none" stroke="${s.colour}" stroke-width="${s.longshot ? 1.5 : 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
  }
  g += '</g>';

  // end labels, nudged apart so they never collide
  const at = clamp(idxAt(S, Math.min(V.t1, S.T[S.n - 1])), 0, S.n - 1);
  // on the delta view the value is the change (the end label reads "+2.1 pp")
  const ends = vis.map((s) => ({ s, v: S.vals.get(s.team.id)[at] - dM(s.team.id) })).filter((e) => !Number.isNaN(e.v))
    .map((e) => ({ ...e, y: clamp(pyOf(e.v), T, T + plotH) }));
  // THE SELECTED TEAM'S BOOK, LABELLED AT THE EDGE (operator 2026-09-25: "the main purpose of having the slider stick to
  // the right is so you can see the bid-ask... test labelling Polymarket bid-ask when a team is selected"): its ask and
  // bid standing at the right edge, each at its own height, dashed like the book lines, nudged with the other labels.
  if (V.focus != null) {
    const s = vis.find((x) => x.team.id === V.focus), base = dK(V.focus);
    const bk = s && !Number.isNaN(base) ? bookAt(V.focus, tEnd) : null;
    if (bk) for (const [side, v] of [['Ask', bk.ask], ['Bid', bk.bid]]) ends.push({ s, book: side, v: v - base, y: clamp(pyOf(v - base), T, T + plotH) });
  }
  ends.sort((a, b) => a.y - b.y || (a.book === 'Ask' ? -1 : b.book === 'Ask' ? 1 : a.book ? 1 : -1));
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
  for (const e of ends) {
    const val = yDelta ? ppSigned(e.v) : pct1(e.v);
    if (e.book) {
      g += `<g class="pc-endbook"><line x1="${L + plotW + 2}" x2="${L + plotW + 14}" y1="${e.y.toFixed(1)}" y2="${e.y.toFixed(1)}" stroke="${e.s.colour}" stroke-width="1.5" stroke-dasharray="3 2"/>` +
        `<text x="${L + plotW + 18}" y="${(e.y + 4).toFixed(1)}" font-size="11" fill="${e.s.colour}">${e.book} ${val}</text></g>`;
      continue;
    }
    // ALL TEAM TEXT IN TEAM COLOUR (operator 2026-09-26, "test something on the forecast"): the line already was;
    // the label beside it (and the PM Ask/Bid label above, same colour) now reads the same way
    // TOGGLE PM MID: the market's mid in brackets after the model (operator 2026-09-27: "UZB +10.7 (+8.0) pp")
    const mid = V.show !== 'model' && V.focus == null ? (() => { const bk = bookAt(e.s.team.id, tEnd), b = dK(e.s.team.id); return bk && !Number.isNaN(b) ? (bk.ask + bk.bid) / 2 - b : null; })() : null;
    const txt = mid == null ? `${esc(e.s.team.fed)} ${val}` : yDelta ? `${esc(e.s.team.fed)} ${ppSigned(e.v).replace(' pp', '')} (${ppSigned(mid).replace(' pp', '')}) pp` : `${esc(e.s.team.fed)} ${val} (${pct1(mid)})`;
    g += `<g class="pc-end" data-team="${e.s.team.id}" style="cursor:pointer"><line x1="${L + plotW + 2}" x2="${L + plotW + 14}" y1="${e.y.toFixed(1)}" y2="${e.y.toFixed(1)}" stroke="${e.s.colour}" stroke-width="${e.s.longshot ? 2 : 3}"/>` +
      `<text x="${L + plotW + 18}" y="${(e.y + 4).toFixed(1)}" font-size="12" fill="${e.s.colour}">${txt}</text></g>`;
  }

  // the playhead: as-of only, never live (the brief) and never an auto-pan
  if (hasPlayhead()) {
    const x = pxOf(effT());
    if (x >= L - 1 && x <= L + plotW + 1) g += `<line class="pc-head" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${T + plotH}" stroke="#b03a2e" stroke-width="1.5"/>` +
      `<polygon points="${(x - 4).toFixed(1)},${T} ${(x + 4).toFixed(1)},${T} ${x.toFixed(1)},${T + 7}" fill="#b03a2e"/>`;
  }

  return `<svg id="pc-svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;touch-action:pan-y pinch-zoom" role="img" aria-label="Probability of winning over time">${g}
<line id="pc-cross" y1="${T}" y2="${T + plotH}" stroke="#555" visibility="hidden"/>
<rect id="pc-hit" x="${L}" y="${T}" width="${plotW}" height="${plotH}" fill="transparent"${V.hoverTeam != null && !V.pickMode ? ' style="cursor:pointer"' : ''}/></svg>`;   // the hover cursor is part of the markup: the rect is replaced every frame of a replay, and a cursor set only on mousemove flickered back to the arrow (operator 2026-09-26: "cant get a clean pointer over the forecast while its moving")
}

/* ── the overview strip (the range selector) ────────────────────────────────────────────────────────────────── */
let ovCache = { key: null, base: '' };
/**
 * The brief asked for the two-ended selector to be "a thin overview chart with draggable handles beneath the main
 * chart, rather than putting handles directly on the x-axis". It used to span the WHOLE event always; since
 * 2026-09-26 it spans V.ov0/V.ov1 instead — a window onto the tournament that rescaleOv keeps a few times wider than
 * the viewport (see its comment), so the handles stay draggable however narrow the viewport itself gets.
 */
function renderOverview() {
  const span = Math.max(1, V.ov1 - V.ov0);
  const ox = (t) => OL + ovW * clamp((t - V.ov0) / span, 0, 1);
  // the strip's three lines are the event's top three NOW, whatever the tiers and window are: it spans the whole
  // event and must not redraw its series every time the window moves a team across a tier line
  const iLast = S.n - 1;
  const vis = [...S.teams].filter((t) => S.vals.get(t.id)).sort((a, b) => (S.vals.get(b.id)[iLast] || 0) - (S.vals.get(a.id)[iLast] || 0))
    .slice(0, 3).map((t) => ({ team: t, colour: teamColour(t) }));
  // a story's clock (D60): nothing past it is drawn, and it does not set the scale either
  const iCap = V.story.cap != null ? Math.min(S.n - 1, idxAt(S, Math.max(V.story.cap, V.t1))) : S.n - 1;
  let top = 0;
  for (const s of vis) { const a = S.vals.get(s.team.id); for (let i = 0; i <= iCap; i++) if (!Number.isNaN(a[i]) && a[i] > top) top = a[i]; }
  top = Math.max(0.05, top);
  const oy = (p) => OT + ovH * (1 - clamp(p / top, 0, 1));
  // The backdrop, the round ticks and the three series are rebuilt only when V.ov0/V.ov1 actually move (rescaleOv is
  // deliberately lazy about that) — not on every viewport tick. Rebuilding them meant walking every observation
  // (8,000+) times three teams on every frame of a drag or an auto-pan, which is most of what made the controls feel
  // stuck.
  const key = `${vis.map((s) => s.team.id + ':' + s.colour).join(',')}|${S.n}|${V.ov0}|${V.ov1}|${iCap}`;
  if (ovCache.key !== key) {
    let base = `<rect class="pc-ovbg" x="${OL}" y="${OT}" width="${ovW}" height="${ovH}" fill="#fafbfc" stroke="${GRID}"/>`;
    for (const r of S.rounds) {
      if (r.t0 > V.ov1 || (r.t1 ?? r.t0) < V.ov0) continue;   // outside the strip's own window: no point drawing it
      const x = ox(r.t0);
      base += `<line class="pc-ovtick" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${OT}" y2="${OT + ovH}" stroke="#e0e5ea"/>`;
      base += `<text class="pc-ovlabel" x="${(x + 2).toFixed(1)}" y="${OT + ovH + 12}" font-size="9" fill="#9aa4ae">R${r.n}</text>`;
    }
    // bounded to what the strip's own window can show (± one point either side, so the line runs to the edge) —
    // now that the window is often a slice, not the whole tournament, walking every observation regardless would
    // waste exactly the work the comment above says this cache exists to avoid.
    const i0 = Math.max(0, idxAt(S, V.ov0)), i1 = Math.min(iCap, idxAt(S, V.ov1) + 1);
    const holds = [];
    for (const s of vis) {
      let d = '', pen = false, col = -1, lastXY = null;
      const a = S.vals.get(s.team.id);
      for (let i = i0; i <= i1; i++) {
        const v = a[i];
        if (Number.isNaN(v)) { pen = false; col = -1; lastXY = null; continue; }
        const x = ox(S.T[i]), c = Math.round(x);
        lastXY = [x, oy(v)];
        if (c === col) continue;
        col = c;
        d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${oy(v).toFixed(1)}`; pen = true;
      }
      if (d) base += `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="1" stroke-opacity="0.75"/>`;
      if (lastXY) holds.push({ x: lastXY[0], y: lastXY[1], colour: s.colour });
    }
    ovCache = { key, base, holds };
  }
  let g = ovCache.base;
  // IN A STORY the strip's lines hold their last value out to the story's clock (tutorial v2, "the model stops moving"):
  // after a round's last board the model has no new point while the replay plays on overnight. Drawn outside the cache,
  // since the clock moves on without a new observation
  if (STORY) {
    const edge = ox(Math.min(V.story.cap ?? S.now ?? 0, S.now ?? Infinity));
    for (const h of ovCache.holds ?? []) if (edge > h.x + 0.5) g += `<line x1="${h.x.toFixed(1)}" x2="${edge.toFixed(1)}" y1="${h.y.toFixed(1)}" y2="${h.y.toFixed(1)}" stroke="${h.colour}" stroke-width="1" stroke-opacity="0.75"/>`;
  }
  const a = ox(V.t0), b = ox(V.t1);
  g += `<rect class="pc-mask" x="${OL}" y="${OT}" width="${(a - OL).toFixed(1)}" height="${ovH}" fill="#ffffff" fill-opacity="0.72"/>` +
    `<rect class="pc-mask" x="${b.toFixed(1)}" y="${OT}" width="${(OL + ovW - b).toFixed(1)}" height="${ovH}" fill="#ffffff" fill-opacity="0.72"/>` +
    `<rect id="pc-sel" x="${a.toFixed(1)}" y="${OT}" width="${Math.max(1, b - a).toFixed(1)}" height="${ovH}" fill="#2a78d6" fill-opacity="0.07" stroke="#2a78d6" stroke-opacity="0.55" style="cursor:grab"/>`;
  // a locked edge (right-click, operator 2026-09-26) turns the theme's warning red and refuses the drag that would
  // move it — see setView's own comment for what happens to a gesture that tries anyway
  for (const [id, x, pinned] of [['pc-h0', a, V.pin0 != null], ['pc-h1', b, V.pin1 != null]]) {
    const col = pinned ? '#b03a2e' : '#2a78d6';
    g += `<g id="${id}" style="cursor:${pinned ? 'not-allowed' : 'ew-resize'}"><rect x="${(x - 4).toFixed(1)}" y="${OT}" width="8" height="${ovH}" fill="${col}" fill-opacity="0.18"/>` +
      `<rect x="${(x - 1.5).toFixed(1)}" y="${OT + 2}" width="3" height="${ovH - 4}" rx="1.5" fill="${col}"/></g>`;
  }
  if (hasPlayhead()) { const x = ox(effT()); g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${OT}" y2="${OT + ovH}" stroke="#b03a2e" stroke-width="1.5"/>`; }
  return `<svg id="pc-ov"${V.story.stripLock ? ' class="st-locked"' : ''} viewBox="0 0 ${OW} ${OH}" width="100%" style="max-width:${OW}px;display:block;touch-action:pan-y pinch-zoom">${g}</svg>`;
}

/* ── the bars above and below the chart ─────────────────────────────────────────────────────────────────────── */
const btn = (id, label, on_, extra = '') => `<button type="button" class="pc-btn${on_ ? ' on' : ''}" data-act="${id}"${extra}>${esc(label)}</button>`;

/** Where the auto-pan is: the window's RIGHT edge, which is the instant the drawers are showing. */
function panClock() {
  const t = Math.min(V.t1, Math.max(S.now, S.T[S.n - 1] ?? 0));
  // "Replay 24 Sept 11:15:00" (operator 2026-09-25: remove the round and the speed; the date first)
  return `${dmy(t)} ${hms(t)}`;
}

function statusBar() {
  // a story has one line: where its clock is. No Live, no Return to live (there is nothing live to return to), and the
  // node is kept across frames like the replay bar's, so only #pc-clock is rewritten while the pan runs
  if (STORY) return `<div class="pc-status replay"><b>Replay</b> <span id="pc-clock">${esc(panClock())}</span></div>`;
  const latest = S.T[S.n - 1] ?? S.now;
  // The auto-pan's line. During play only the text of #pc-clock is rewritten (renderFast), never the bar itself: a
  // button that is replaced between mousedown and mouseup never receives its click (the D48 point-17 trap).
  if (V.mode === 'live' && V.pan.active) {
    return `<div class="pc-status replay"><b>Replay</b> <span id="pc-clock">${esc(panClock())}</span> ` +
      btn('live', 'Return to live', false) + '</div>';
  }
  if (V.mode === 'live') {
    // Looking at an earlier window is a STATE, so it takes the state bar's place rather than adding a second bar
    // underneath it (operator 2026-09-23). "Live" and "viewing history" are the same slot, never both at once.
    if (latest > V.t1 + 1000) {
      const r = roundAt(S, V.t1);
      return `<div class="pc-status hist"><b>Viewing historical data</b>${r ? ' · Round ' + r.n : ''} · to ${hms(V.t1)} ` +
        btn('playHere', 'Play from here', false) + ' ' + btn('live', 'Return to live', false) + '</div>';   // "Replay this period" went 2026-09-24 (operator): a drag back and Play is the same thing
    }
    const b = S.live?.boards;
    const what = b ? (b.completed > 0 || b.status === 'in_progress' ? `Round ${b.round}: ${b.completed}/${b.total} scored` : `Round ${b.round} ${b.status === 'lineups_published' ? 'lineups out' : b.status === 'published' ? 'paired' : 'next'}`) : '';
    return `<div class="pc-status live"><span class="pc-dot"></span><b>Live</b>${what ? ' · ' + esc(what) : ''} · latest ${hms(latest)}` +
      `${latest < V.t0 ? ' ' + btn('jump', 'Jump to latest', false) : ''}</div>`;
  }
  const t = effT(), r = roundAt(S, t);
  return `<div class="pc-status asof"><b>As of ${hms(t)}</b> · ${esc(dmy(t))}${r ? ' · Round ' + r.n : ''} ` +
    btn('replayFrom', 'Replay from here', false) + ' ' + btn('live', 'Return to live', false) + '</div>';
}

function roundBar() {
  // no round chips in a story (operator 2026-09-25: "the controls are better not visible in the tutorial"); they had
  // been kept for the look back at India, which the reader now does on the range strip under the chart. The chart's
  // own round marks still zoom to a round, and every move clamps to what the story has revealed
  if (STORY) return '';
  const r1 = S.rounds.find((r) => r.n === 1);
  const cur = roundAt(S, effT());
  const whole = Math.abs(V.t0 - S.x0) < 60e3 && Math.abs(V.t1 - Math.max(S.x1, S.now)) < 60e3;
  let h = `<div class="pc-rounds">`;
  if (r1) h += `<button type="button" class="pc-chip" data-act="zoomPre">Pre-tournament</button>`;
  for (const r of S.rounds) {
    const on_ = Math.abs(V.t0 - r.t0) < 60e3 && Math.abs(V.t1 - r.t1) < 60e3;
    h += `<button type="button" class="pc-chip${on_ ? ' on' : ''}${r.played ? '' : ' future'}" data-act="zoomRound" data-round="${r.n}" title="${r.played ? 'Round ' + r.n : 'Round ' + r.n + ' (not played yet)'}">R${r.n}</button>`;
  }
  // The two whole-window views sit on the SAME row as the rounds (operator 2026-09-23). They answer the same
  // question the round chips do - which slice of the event am I looking at - so they read as one set of choices.
  // The 15 min / 1 h / 3 h presets are gone on the same word: the overview handles cover any window finer than a round.
  if (cur) h += `<button type="button" class="pc-chip wide" data-act="win:round">Current round</button>`;
  h += `<button type="button" class="pc-chip wide${whole ? ' on' : ''}" data-act="win:all">Tournament</button>`;
  return h + '</div>';
}

/**
 * Removed 2026-09-24 (operator): "Freeze at a moment" (a drag or a pause already holds any instant, and the drawers
 * follow the window's right edge) and the model / market / both toggle (selecting a team draws its market, which is the
 * comparison that matters). V.pickMode stayed false for good; V.show is back in play (below).
 *
 * "Expand longshots" was dropped on 2026-09-23 ("not really useful"), and its split axis was deleted on 2026-09-24 when
 * the field moved to a log axis, which answers the same question for every level at once.
 *
 * TOGGLE PM MID (operator 2026-09-26, then 2026-09-27: "show the mid only, as a dashed line"): V.show flips between
 * 'model' (the default) and 'both'; 'both' draws every visible team's Polymarket mid, dashed, and puts it in brackets
 * after the model on each label. A followed team shows its own bid-ask band instead and the mids go.
 */
function toolbar() {
  return `<div class="pc-tools">
<span class="pc-group">${btn('tier:fav', 'Favourites \u2265 10%', V.tiers.fav)}${btn('tier:mid', 'Contenders 1\u201310%', V.tiers.mid)}${btn('tier:long', 'Longshots < 1%', V.tiers.long)} <span class="pc-tourhelp">${helpLinks(HELP.tournament, HELP.tournamentLinks, HELP.tournamentTitle)}</span></span>
<span class="pc-group">${btn('y:level', 'Probability', V.y !== 'delta')}${btn('y:delta', 'Change', V.y === 'delta')}</span>
<span class="pc-group">${btn('pm', 'Toggle PM mid', V.show !== 'model')}</span>
</div>
<div class="pc-tools">${btn('games', 'Boards', V.drawers.games)}${btn('evals', 'Evaluation', V.drawers.evals)}${S.standings?.length ? btn('standings', 'Standings', V.drawers.standings) : ''}</div>`;   // Boards / Evaluation (operator 2026-09-26; were View games / View evals)
}

/**
 * The auto-pan's controls: Play/Pause and the speed. They move the WINDOW and nothing else. "Show complete history" is
 * gone (operator 2026-09-24): with no playhead there is no future inside the window to hide or reveal. Start / End /
 * −5 min / +5 min went the same day as redundant (operator): the overview strip and round markers already place it.
 */
function replayBar() {
  if (V.mode !== 'live' || !V.pan.active) return '';
  if (STORY) return '';   // a story's speed chips sit in the narration box (operator 2026-09-26); the director owns play, and rewind is gone there
  const p = V.pan;
  return `<div class="pc-replay">
<span class="pc-group">${btn('rRew', p.playing && p.dir < 0 ? '⏸ Pause' : '◀◀ Rewind', p.playing && p.dir < 0)}${btn('rPlay', p.playing && p.dir >= 0 ? '⏸ Pause' : '▶ Play', p.playing && p.dir >= 0)}</span>
<span class="pc-group"><span class="pc-meta">Speed</span>${SPEEDS.map((s) => btn('sp:' + s, s + 'x', p.speed === s)).join('')}</span>
</div>`;
}

function drawerBar() {
  // Only the hosts: the buttons that open them live in the toolbar, under Show favourites (operator 2026-09-23).
  // In V.tiles order: Evaluation, Boards, Standings (operator 2026-09-26).
  return V.tiles.map((t) => `<div id="pc-drawer-${t}"></div>`).join('');
}
/** The two buttons every tile's head ends with: Move tile up (not on the top tile) and Close. Kept on the page (operator
 *  2026-09-26: "we can keep the move tile up buttons... just dont address them in the tutorial"); the order lasts the page load. */
function tileButtons(name) {
  return `${V.tiles.indexOf(name) > 0 ? btn('tileup:' + name, 'Move tile up', false) : ''}${btn('close:' + name, 'Close', false)}`;
}

/* ── the standings drawer ───────────────────────────────────────────────────────────────────────────────────── */
/**
 * The table in force at the drawer's clock (operator 2026-09-25: "the viewer might want to know where the tournament
 * standings are at... particularly after, then they will understand better why the market is pricing such a way").
 * The series carries the standings after each completed round, each stamped with the instant its round finished;
 * the latest one at or before the clock applies. A STATIC table (operator 2026-09-25: "get rid of Model and Polymarket
 * ... it's a static page"; the chart is where the prices are): rank, team (its code in its own colour), team rating
 * (Chess-Results' average of the strongest four), MP, Sonneborn-Berger, GP, in the official order.
 * The top twelve, plus every Favourite and Contender and the followed team, a ⋮ row where positions are skipped; the
 * followed team in bold, nothing else marked.
 */
function standingsAt(t) {
  let best = null;
  for (const s of S.standings ?? []) if (s.t <= t) best = s;
  return best;
}
let lastStandingsHtml = null;
function renderStandings() {
  const host = $('pc-drawer-standings');
  if (!host) return;
  if (!V.drawers.standings || !S.standings?.length) { if (host.firstChild) host.innerHTML = ''; lastStandingsHtml = null; return; }
  const t = drawerT();
  const st = standingsAt(t);
  if (!st) { host.innerHTML = `<div class="pc-drawerbox"><div class="pc-meta">no standings on disk yet</div></div>`; return; }
  const followed = V.focus ?? V.lastFocus;
  // THE TOP TWELVE, PLUS EVERY FAVOURITE AND CONTENDER (operator 2026-09-25: "ensure every team on Favourites and
  // Contenders is shown. use a vertical dot-dot-dot"), plus the followed team; a skip in position is a ⋮ row.
  // "See more teams" (operator 2026-09-26) extends the table by STANDINGS_STEP positions a click, as far as the
  // series carries rows.
  const g = groups(), keep = new Set([...g.fav, ...g.mid].map((t) => t.id));
  if (followed != null) keep.add(followed);
  const limit = STANDINGS_STEP * (1 + V.standingsMore);
  const rows = [];
  let more = false;
  for (const r of st.rows) {
    if (!(r.pos <= limit || keep.has(r.id))) { more = true; continue; }
    if (rows.length && r.pos > rows[rows.length - 1].pos + 1) rows.push(null);
    rows.push(r);
  }
  const body = rows.map((r) => {
    if (!r) return `<tr class="pc-gap"><td colspan="6">&#8942;</td></tr>`;
    // the three-letter code in the team's own colour (operator 2026-09-25), as on the chart and the game cards
    const col = ownColour(S.teams.find((x) => x.id === r.id));
    // data-fed: a story may spotlight named rows (operator 2026-09-26: "Spotlight over IND, USA with Ratings")
    // data-col on every cell: a story may spotlight whole columns (operator 2026-09-26: "Spotlight over MP, SB, GP")
    return `<tr data-fed="${esc(r.fed)}"${r.id === followed ? ' class="me"' : ''}><td class="n" data-col="Ranking">${r.pos}</td><td data-col="Team"><b${col ? ` style="color:${col}"` : ''}>${esc(r.fed)}</b> <span class="pc-meta">${esc(r.name)}</span></td><td class="n" data-col="Rating">${r.rtg ?? '&#8212;'}</td><td class="n" data-col="MP">${r.mp}</td><td class="n" data-col="SB">${r.sb ?? '&#8212;'}</td><td class="n" data-col="GP">${r.gp}</td></tr>`;
  }).join('');
  // one "?" per column (operator 2026-09-26: "Move the question mark to have one for each individual column"), and
  // the title's "?" is the tournament in very short
  const th = (cls, label, text) => `<th${cls ? ` class="${cls}"` : ''} data-col="${label}">${label}${help(text)}</th>`;
  // See more teams adds STANDINGS_STEP positions; once extended, See fewer teams goes back to the top twelve (operator 2026-09-26)
  const moreBar = more || V.standingsMore > 0 ? `<div class="pc-more">${more ? btn('more:standings', 'See more teams', false) : ''}${V.standingsMore > 0 ? btn('fewer:standings', 'See fewer teams', false) : ''}</div>` : '';
  const html = `<div class="pc-drawerbox pc-standingsbox"><div class="pc-drawerhead"><b>Standings ${st.round > 0 ? `after round ${st.round}` : 'before round 1'}</b> ${help(HELP.standings)} ${tileButtons('standings')}</div>
<table class="pc-standings"><thead><tr>${th('n', 'Ranking', HELP.rank)}${th('', 'Team', HELP.team)}${th('n', 'Rating', HELP.rating)}${th('n', 'MP', HELP.mp)}${th('n', 'SB', HELP.sb)}${th('n', 'GP', HELP.gp)}</tr></thead><tbody>${body}</tbody></table>${moreBar}</div>`;
  if (html === lastStandingsHtml && host.firstChild) return;
  lastStandingsHtml = html;
  host.innerHTML = html;
}
let lastStandingsTick = 0;
/** Per drawer tick: the table follows the clock (a new state, the model column, the market column), at most 2-3 times a second. */
function refreshStandings() {
  const now = performance.now();
  if (now - lastStandingsTick < 400) return;
  lastStandingsTick = now;
  renderStandings();
}

/* ── the team table, resolved to the effective instant ──────────────────────────────────────────────────────── */
/**
 * The table below the chart is the SERVER's (report/charts.mjs allTeamsTable) and stays the server's: its columns and
 * its 0.1% floor are not this file's business. But the brief says as-of "freezes the surrounding interface to that
 * historical state", so when the chart is not live this rewrites that table's VALUES in place, from the series the
 * client already holds, and re-sorts it. Live puts the server's own numbers back untouched.
 *
 * A row whose team is not in the drawn series (it never reached 0.1% and so was never sent) cannot be resolved, and
 * is dimmed and labelled rather than left showing a number from another moment.
 */
let lastTable = 0;

/* ── render ─────────────────────────────────────────────────────────────────────────────────────────────────── */
let root = null;
function render() {
  if (!root || !S) return;
  layout(root.clientWidth);   // the phone layout below NARROW px; the desktop's otherwise
  // the window presets sit directly under the round chips (operator 2026-09-23): they are the same control,
  // one by name and one by length, and they belong together above the chart they drive
  root.innerHTML = EMBED === 'chart' ? renderChart() + `<div id="pc-tip" class="pc-tip"></div>`
    : EMBED === 'match' ? drawerBar()
    : statusBar() + toolbar() + roundBar() + renderChart() +
    `<div id="pc-tip" class="pc-tip"></div>` + `<div id="pc-ovbox" style="max-width:${OW}px">${renderOverview()}</div>` + replayBar() + drawerBar();   // the box stays while renderFast swaps the svg: a story flashes / lights the box (D60)
  wire();
  // the book BEFORE the drawers: the server answers in the order asked, and /api/match can take it a second where
  // /api/book takes 20 ms, so asking for the band first is the difference between it landing at once and after that
  ensureBook();
  prefetchBooks();
  wireDrawers();
  renderDrawer();
  renderStandings();
  applyHighlight();
  // A FULL REDRAW REBUILDS THE TOOLTIP HIDDEN (operator 2026-09-26: "its still happening, cant get a clean pointer over the
  // forecast while its moving, its jittery"): a story redraws in full on every autoclick and drawer change, and each one
  // blanked the readout and the crosshair under a still mouse until it moved again. Put them back when the mouse is still
  // over a chart (one layout read, on a full redraw only, never per frame)
  if (lastTipMx != null && mouseClient && ['pc-hit', 'pc-evalhit'].some((id) => { const el = $(id); if (!el) return false; const r = el.getBoundingClientRect(); return mouseClient.x >= r.left && mouseClient.x <= r.right && mouseClient.y >= r.top && mouseClient.y <= r.bottom; })) showTip(mouseClient.x, lastTipMx);
  hooks.afterRender?.();
}

/** Re-render only the parts that move with the viewport. Called on every frame of a drag or an auto-pan. */
function renderFast() {
  const svg = $('pc-svg');
  if (!svg) return render();
  svg.outerHTML = renderChart();
  const ov = $('pc-ov');
  if (ov) ov.outerHTML = renderOverview();
  // the auto-pan's bar keeps its node (its Return to live must stay clickable mid-play); only the clock text moves
  const clk = V.mode === 'live' && V.pan.active ? $('pc-clock') : null;
  if (clk) clk.textContent = panClock();
  else { const st = root.querySelector('.pc-status'); if (st) st.outerHTML = statusBar(); }
  wire();
  applyHighlight();
  // a still mouse over a moving chart keeps its crosshair and its numbers (the svg was just replaced under it)
  refreshTip();
  ensureBook();     // before the drawers, as in render()
  prefetchBooks();
  updateDrawers();
  hooks.afterRender?.();
}

/* ── highlight ──────────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * HOVER only thickens the line under the pointer. DIMMING the rest is reserved for a CLICK (operator 2026-09-23: the
 * hover version "sucks" — the whole chart flickered as the mouse crossed it, which is exactly what you do not want
 * while reading a chart). So: hover = a bit bolder plus a pointer cursor; selection = the others recede.
 * Attribute-only, so it stays cheap enough to run on mousemove.
 */
function applyHighlight() {
  for (const p of document.querySelectorAll('.pc-line, .pc-mkt')) {
    const id = Number(p.dataset.team);
    const mkt = p.classList.contains('pc-mkt');
    const lit = V.focus == null || id === V.focus;                       // only a SELECTION dims the field
    p.setAttribute('stroke-opacity', lit ? (mkt ? '0.85' : '1') : '0.18');
    if (mkt) continue;
    const base = p.dataset.w ?? '2';
    p.setAttribute('stroke-width', id === V.hoverTeam ? String(+base + 1.2) : id === V.focus ? String(+base + 0.6) : base);
  }
  for (const g of document.querySelectorAll('.pc-end')) {
    const id = Number(g.dataset.team);
    g.setAttribute('opacity', V.focus == null || id === V.focus ? '1' : '0.35');
    g.setAttribute('font-weight', id === V.hoverTeam ? '700' : '400');
  }
}

/** The team whose line passes nearest (x, y) in chart coordinates, and how far away it is in pixels. */
function nearestLine(mx, my) {
  const i = clamp(idxAt(S, tOf(mx)), 0, S.n - 1);
  let best = null, dist = 1e9;
  for (const s of visible()) {
    const v = S.vals.get(s.team.id)[i] - dM(s.team.id);   // where the line is DRAWN, on either view
    if (Number.isNaN(v)) continue;
    const d = Math.abs(pyOf(v) - my);
    if (d < dist) { dist = d; best = s.team.id; }
  }
  return { id: best, dist };
}

/* ── tooltip ────────────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * The brief, verbatim: do not show "252/412 scored", "priced live" or "reweighted". So the heading is the TIME and
 * nothing else, and the rows are probabilities to one decimal place.
 */
/** A key swatch: solid = the model's line, dashed = a Polymarket quote (a dash means Polymarket on this chart). */
const swatch = (c, dashed = false) => `<span class="pc-sw" style="background:${dashed ? `repeating-linear-gradient(90deg,${c} 0 4px,transparent 4px 7px)` : c}"></span>`;
let lastTipMx = null;   // where the mouse last was over the chart (chart units), so a redraw can restore the tooltip
/** The tooltip's text and the crosshair's time for a mouse at chart x `mx`: pure, no DOM reads. */
function tipContent(mx) {
  const t = tOf(mx), i = clamp(idxAt(S, t), 0, S.n - 1);
  if (i < 0) return null;
  // THE CURSOR'S OWN TIME, not the nearest observation's (operator 2026-09-24: "the selection points kind of jump
  // instead of being smooth horizontal"). A value HOLDS until the next observation, so the step value at t is exact
  // wherever t falls, and the crosshair can follow the mouse instead of snapping between sparse points.
  const at = clamp(t, S.x0, Math.max(S.x1, S.now));
  const span = V.t1 - V.t0;
  let h = `<b>${span <= 26 * 3600e3 ? hms(at) : dmy(at) + ' ' + hm(at)}</b>`;
  const vis = visible();
  if (V.focus != null) {
    // ONE team: its model line and its two Polymarket quotes, front and centre, the dashed key saying which is which
    // (operator 2026-09-24: "--- UZB 51.7% --- Ask 56.1% --- Bid 54.2%")
    const s = vis.find((x) => x.team.id === V.focus);
    const v = s ? S.vals.get(s.team.id)[i] : NaN;
    // the delta view adds each figure's change since the left edge, what the lines are drawn as
    const chg = (d) => (yDelta ? ` <span class="pc-meta">${ppSigned(d)}</span>` : '');
    if (s && !Number.isNaN(v)) h += `<div style="color:${s.colour}">${swatch(s.colour)}${esc(s.team.fed)} <b>${pct1(v)}</b>${chg(v - dM(s.team.id))}</div>`;
    const bk = s ? bookAt(V.focus, at) : null;
    if (bk) h += `<div style="color:${s.colour}">${swatch(s.colour, true)}Ask <b>${pct1(bk.ask)}</b>${chg(bk.ask - dK(V.focus))}</div><div style="color:${s.colour}">${swatch(s.colour, true)}Bid <b>${pct1(bk.bid)}</b>${chg(bk.bid - dK(V.focus))}</div>`;
  } else {
    // ALL TEAM TEXT IN TEAM COLOUR (operator 2026-09-26): the swatch already was; the name and number beside it now match
    const rows = vis.map((s) => ({ s, v: S.vals.get(s.team.id)[i] })).filter((r) => !Number.isNaN(r.v)).sort((a, b) => b.v - a.v);
    for (const r of rows) h += `<div style="color:${r.s.colour}">${swatch(r.s.colour)}${esc(r.s.team.fed)} <b>${pct1(r.v)}</b>${yDelta ? ` <span class="pc-meta">${ppSigned(r.v - dM(r.s.team.id))}</span>` : ''}</div>`;
  }
  return { html: h, at };
}
/**
 * Per frame, while the mouse rests on a moving chart: the numbers and the crosshair only, all DOM WRITES. Placing the
 * tooltip needs a layout read, and a read right after the chart's svg was replaced forces a reflow on every frame,
 * which is what made every chart jitter (operator 2026-09-25). The tooltip's place does not change between frames.
 */
function refreshTip() {
  const tip = $('pc-tip');
  if (!tip || lastTipMx == null || tip.style.display !== 'block') return;
  // THE MOUSE MAY HAVE LEFT WHILE THE CHART MOVED (operator 2026-09-26: "don't hold the hover-over-graphs when you
  // move mouse off graph... or maybe it's just laggy when the graph is moving"): a replay replaces both svgs every
  // tick, so the element under the pointer is swapped out before it can fire mouseleave, and the readouts stayed up
  // until the next mouse move. The pointer's last place is kept (installDrag) and checked here against the LIVE hit
  // surfaces; off both, the readouts go.
  if (mouseClient && !['pc-hit', 'pc-evalhit'].some((id) => { const el = $(id); if (!el) return false; const r = el.getBoundingClientRect(); return mouseClient.x >= r.left && mouseClient.x <= r.right && mouseClient.y >= r.top && mouseClient.y <= r.bottom; })) return hideTip();
  const c = tipContent(lastTipMx);
  if (!c) return;
  tip.innerHTML = c.html;
  const cross = $('pc-cross');
  if (cross) { const x = pxOf(c.at).toFixed(1); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); }
  applyEvalHover(lastTipMx);
}
function showTip(clientX, mx) {
  const tip = $('pc-tip'), svg = $('pc-svg');
  if (!tip || !svg) return;
  lastTipMx = mx;
  const c = tipContent(mx);
  if (!c) return;
  tip.innerHTML = c.html;
  tip.style.display = 'block';
  // A FIXED PLACE, the plot's top left (operator 2026-09-24: "no reason to look to the left of the graph really anyway,
  // always looking on the right"), measured against whatever the tooltip is positioned in. Only on a mouse move.
  const rect = svg.getBoundingClientRect(), scale = rect.width / W;
  const op = tip.offsetParent;
  const base = op && op !== document.body ? (() => { const r = op.getBoundingClientRect(); return { x: r.left - op.scrollLeft, y: r.top - op.scrollTop }; })() : { x: -window.scrollX, y: -window.scrollY };
  // the plot's top LEFT again (operator 2026-09-25: "move the box to the left again, since that's where you look for past
  // data; for current you look to the right", where the end labels now carry the model and the bid-ask)
  tip.style.left = Math.round(rect.left - base.x + (L + 6) * scale) + 'px';
  tip.style.transform = '';
  tip.style.top = Math.round(rect.top - base.y + (T + 6) * scale) + 'px';
  const cross = $('pc-cross');
  if (cross) { const x = pxOf(c.at).toFixed(1); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); }
  applyEvalHover(mx);   // the two charts hover together (operator 2026-09-26)
}
function hideTip() {
  lastTipMx = null;
  const tip = $('pc-tip'); if (tip) tip.style.display = 'none';
  const cross = $('pc-cross'); if (cross) cross.setAttribute('visibility', 'hidden');
  applyEvalHover(null);
  if (V.hoverTeam != null) { V.hoverTeam = null; applyHighlight(); }
}

/* ── viewport moves ─────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * A MANUAL move (a drag, the strip, the wheel): never past `V.story.cap` when a story sets one (the story clock: no
 * scrolling into a chapter's future, operator 2026-09-26). The auto-pan and the director go through setView itself.
 */
function manualView(t0, t1) {
  let a = t0, b = t1;
  if (V.story.cap != null && b > V.story.cap) { a -= b - V.story.cap; b = V.story.cap; }
  setView(a, b);
  // setView may still push the right edge out (its minimum width re-centres a narrowed window): never past a story's
  // clock, or the future shows and the story's cap ratchets forward with it (D60)
  if (V.story.cap != null && V.t1 > V.story.cap + 1) { const over = V.t1 - V.story.cap; setView(V.t0 - over, V.t1 - over); }
}
/**
 * A PINNED EDGE (operator 2026-09-26, right-click a strip handle) overrides whatever the caller asked for, here —
 * the one choke point every viewport change already went through (a drag, the wheel, a round chip, the auto-pan,
 * manualView's own story-cap clamp above). Nothing upstream needs to know a pin exists: ask to move the locked edge and
 * it simply doesn't, so a pan that used to shift both edges together now only shifts the free one — a pan reads as
 * a zoom, anchored at the pin, exactly because the anchor refuses to move.
 */
function setView(t0, t1, { clampToData = true } = {}) {
  let a = V.pin0 ?? t0, b = V.pin1 ?? t1;
  if (b - a < MIN_SPAN_MS) {
    if (V.pin0 != null) b = a + MIN_SPAN_MS;
    else if (V.pin1 != null) a = b - MIN_SPAN_MS;
    else { const c = (a + b) / 2; a = c - MIN_SPAN_MS / 2; b = c + MIN_SPAN_MS / 2; }
  }
  if (clampToData) {
    const lo = S.x0, hi = Math.max(S.x1, S.now);
    if (V.pin0 != null || V.pin1 != null) {
      // a locked edge is trusted as-is (it was a valid V.t0/V.t1 when pinned, and the data range only ever grows);
      // only the free edge is kept inside it, with a plain clamp rather than the span-preserving shift below, which
      // would drag the pinned edge along with it
      if (V.pin0 == null) a = clamp(a, lo, hi);
      if (V.pin1 == null) b = clamp(b, lo, hi);
    } else {
      const span = Math.min(b - a, hi - lo);
      if (a < lo) { a = lo; b = lo + span; }
      if (b > hi) { b = hi; a = hi - span; }
    }
  }
  V.t0 = a; V.t1 = b;
  rescaleOv();
}
/**
 * The overview strip's domain (V.ov0/V.ov1): always the whole tournament, full stop — see the comment above. Called
 * after every setView so a story's advancing clock is picked up, but otherwise there is nothing here to get wrong:
 * no zoom level to track, no edge to be near, so no gesture can ever move the ruler it is being measured against.
 */
function rescaleOv() {
  // A STORY CAPS THE STRIP AT ITS CLOCK (D60, operator 2026-09-26: "we can see in the future in the view slider"): a
  // story reveals data up to the chapter's END, so a strip showing the whole tournament drew the chapter's future.
  const cap = V.story.cap != null ? Math.max(V.story.cap, V.t1) : Infinity;
  V.ov0 = S.x0; V.ov1 = Math.min(Math.max(S.x1, S.now), cap);
}
function zoomRound(n) { const r = S.rounds.find((x) => x.n === n); if (r) setView(r.t0, r.t1); render(); }
function zoomPre() { const r1 = S.rounds.find((r) => r.n === 1); if (r1) setView(S.x0, r1.t0); render(); }
function preset(k) {
  const end = V.mode === 'live' ? (S.T[S.n - 1] ?? S.now) : effT();
  if (k === 'all') setView(S.x0, Math.max(S.x1, S.now));
  else if (k === 'round') { const r = roundAt(S, end); if (r) setView(r.t0, Math.max(r.t1, Math.min(end, r.t1))); }
  else setView(end - Number(k) * 60e3, end);
  render();
}

/* ── replay = auto-pan ──────────────────────────────────────────────────────────────────────────────────────── */
/**
 * REPLAY IS AN AUTO-PAN (operator 2026-09-24, D50). Play slides the viewport right by `elapsed real time x speed` per
 * frame, keeping its width, through the same setView + renderFast a drag uses — so it is exactly as smooth as a drag,
 * and a drag or a wheel zoom mid-play simply moves the window the pan carries on from.
 *
 * Starting a replay still puts the window's RIGHT edge where the period begins (operator 2026-09-23: "jump back 6
 * hours first, then start plotting on the right hand side"), so the period scrolls in from the right instead of an
 * empty chart filling up.
 *
 * What was deleted, and why. The playhead pinned to the right edge, the cut that hid the future at the playhead (the
 * window already ended there, so it hid nothing), "Show complete history", and the adaptive 90-400 ms frame budget.
 * That budget was added in the same pass that found the real cause of the lag, a listener leak (D48 point 12); with
 * the leak fixed it only made replay choppy — the lines moved at 2.5-11 frames a second while a drag ran at the
 * browser's own rate.
 */
// IN A STORY the pan runs to the revealed edge (S.now = the chapter's gate), not only to the model's last point
// (tutorial v2, operator 2026-09-26: "the model stops moving for some reason"): after round 5's last board the model has
// nothing to price (its last point is 16:46Z) while the market trades on overnight, and the closing chapter stopped dead
// at 16:46 instead of playing on to 06:00
const panEnd = () => (STORY ? Math.max(S.T[S.n - 1] ?? 0, S.now ?? 0) : S.T[S.n - 1] ?? S.now);
/** Put the window's right edge at `t` (never past the latest point), keeping its width. */
function panTo(t) {
  const w = V.t1 - V.t0, e = Math.min(t, panEnd());
  setView(e - w, e);
}
/**
 * One step of the pan: `dtMs` of real time moves the window `dtMs x speed` of event time. Stops at the latest point.
 * → whether it is still playing
 */
function advancePan(dtMs) {
  // REWIND (operator 2026-09-24): the same pan run backwards, stopping when the window reaches the start of the data
  if (V.pan.dir < 0) {
    const start = S.x0 + 1;
    if (V.t0 <= start) { V.pan.playing = false; return false; }
    panTo(V.t1 - dtMs * V.pan.speed);
    if (V.t0 <= start) V.pan.playing = false;
    return V.pan.playing;
  }
  const end = panEnd();
  // A STORY'S CLOCK RUNS ON ITS OWN (D60, operator 2026-09-26: "scrolling back shouldn't break the replay... it should
  // just keep replaying ahead, of view"). With `V.story.clock` set (story pages only, see startReplay) the clock advances
  // at the speed whatever the reader does with the view; the window rides along only while its right edge is AT the
  // clock, and stays where the reader put it otherwise. Dragging it forward catches the clock up and no further
  // (manualView caps at V.story.cap, which the story holds at this clock), so the replay can never be sped up by hand.
  if (V.story.clock != null) {
    if (V.story.clock >= end) { V.pan.playing = false; return false; }
    const following = V.t1 >= V.story.clock - 1000;
    V.story.clock = Math.min(end, V.story.clock + dtMs * V.pan.speed);
    if (V.story.cap != null) V.story.cap = V.story.clock;
    // `anchorT0` (a story chapter's `anchor_left`, tutorial v2, operator 2026-09-26: "the model should zoom out massively,
    // so at 06:00 the start is 11:00"): the LEFT edge stays put and the window widens with the clock
    if (following) { if (V.story.anchorT0 != null && V.story.anchorT0 < V.story.clock) setView(V.story.anchorT0, V.story.clock); else panTo(V.story.clock); }
    if (V.story.clock >= end) V.pan.playing = false;
    return V.pan.playing;
  }
  if (V.t1 >= end) { V.pan.playing = false; return false; }
  panTo(V.t1 + dtMs * V.pan.speed);
  if (V.t1 >= end) V.pan.playing = false;
  return V.pan.playing;
}
// A hidden tab stops animation frames; on return the gap would otherwise land as one huge jump. Capped per frame, a
// slow frame costs a little speed rather than a skip.
const MAX_FRAME_DT = 250;
function tickPan() {
  rafHandle = null;
  if (V.mode !== 'live' || !V.pan.playing) return;
  const now = performance.now(), dt = clamp(now - V.pan.lastReal, 0, MAX_FRAME_DT);
  V.pan.lastReal = now;
  // THE FRAME IS WRAPPED (operator 2026-09-24: the replay "gets stuck sometimes"). The loop re-arms itself at the END
  // of the frame, so anything that threw in the middle — a drawer whose fetch had not landed, a board missing a field
  // — stopped it dead and read as a freeze. A bad frame is skipped, never fatal.
  try {
    if (advancePan(dt)) renderFast();
    else if (V.pan.toLive && V.pan.dir > 0) return goLive(); // "Play from here" reached the latest point: hand over to live
    else { render(); hooks.onEnd?.(); }   // it stopped at the end: the full render turns Pause back into Play
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('replay frame skipped:', e);
  }
  if (V.pan.playing) armPan();
}
function armPan() {
  if (!rafHandle && typeof requestAnimationFrame !== 'undefined') rafHandle = requestAnimationFrame(tickPan);
}
function playPan() { V.pan.playing = true; V.pan.lastReal = performance.now(); armPan(); }
/**
 * Open the playback controls with the window's right edge at `rightEdge`, and start playing. `toLive`: on reaching the
 * latest point, return to live rather than stopping there (Play from here).
 */
function startReplay(rightEdge, { toLive = false } = {}) {
  V.mode = 'live'; V.asOfT = null; V.pickMode = false;
  V.pan.active = true; V.pan.toLive = toLive; V.pan.dir = 1;
  panTo(rightEdge);
  // a story (the only caller that sets V.story.cap) gets its own clock, starting at the window's right edge (D60)
  V.story.clock = V.story.cap != null ? V.t1 : null;
  playPan();
  render();
}
function goLive() {
  // "Return to live" did nothing when the mode was ALREADY live and only the viewport was historical, which is the
  // case the historical bar appears in (operator 2026-09-23: "return to live button doesn't work properly"). Going
  // live means both: the latest state AND the window back at the live edge, keeping the width you were looking at.
  V.mode = 'live'; V.asOfT = null; V.pan.active = false; V.pan.playing = false; V.story.clock = null; V.pickMode = false;
  if (rafHandle) { cancelAnimationFrame(rafHandle); rafHandle = null; }
  const end = Math.max(S.T[S.n - 1] ?? 0, S.now), w = V.t1 - V.t0;
  setView(end - w, end);
  render();
}

/* ── wiring ─────────────────────────────────────────────────────────────────────────────────────────────────── */
function act(a, node) {
  if (a.startsWith('tier:')) { const k = a.slice(5); if (k in V.tiers) V.tiers[k] = !V.tiers[k]; }
  else if (a.startsWith('show:')) V.show = a.slice(5);
  else if (a === 'pm') V.show = V.show === 'model' ? 'both' : 'model';
  else if (a.startsWith('y:')) V.y = a.slice(2) === 'delta' ? 'delta' : 'level';
  // arming Freeze pauses a running pan: a chart redrawn every frame would swallow the click that picks the moment
  else if (a === 'pick') { V.pickMode = !V.pickMode; if (V.pickMode) { armEscape(); V.pan.playing = false; } }
  else if (a === 'jump') { const w = V.t1 - V.t0, e = S.T[S.n - 1] ?? S.now; setView(e - w, e); }
  else if (a === 'live') return goLive();
  else if (a === 'replayFrom') return startReplay(V.asOfT ?? V.t0);
  // Play from here (operator 2026-09-24): the window stays where it is and plays on until it reaches live, then IS live
  else if (a === 'playHere') return startReplay(V.t1, { toLive: true });
  else if (a === 'zoomPre') { zoomPre(); return; }
  else if (a === 'zoomRound') { zoomRound(Number(node.dataset.round)); return; }
  else if (a.startsWith('win:')) { preset(a.slice(4)); return; }
  // Play and Rewind: pressing the one that is running pauses; pressing the other turns round without stopping
  else if (a === 'rPlay') { if (V.pan.playing && V.pan.dir >= 0) V.pan.playing = false; else { V.pan.dir = 1; playPan(); } }
  else if (a === 'rRew') { if (V.pan.playing && V.pan.dir < 0) V.pan.playing = false; else { V.pan.dir = -1; playPan(); } }
  else if (a.startsWith('sp:')) V.pan.speed = Number(a.slice(3));   // motion is per elapsed frame: nothing to re-anchor
  else if (a === 'games' || a === 'evals' || a === 'standings') V.drawers[a] = !V.drawers[a];
  render();
}

/** Esc leaves the crosshair without picking anything, so arming it is never a trap. */
let escArmed = false;
function armEscape() {
  if (escArmed) return;
  escArmed = true;
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && V.pickMode) { V.pickMode = false; render(); } });
}

function wire() {
  for (const b of root.querySelectorAll('[data-act]')) on(b, 'click', (e) => { e.preventDefault(); act(b.dataset.act, b); });
  // A TEAM NAME SELECTS ON THE PRESS, not on `click` (operator 2026-09-26: "the ability to click the team name is now
  // broken"): during a replay the labels are replaced every frame, so the element that took the mousedown was gone by
  // the mouseup and the browser never dispatched the click (measured: a real click on a playing tutorial chapter left no
  // team followed; on a still chart it worked). Same trap, same fix as the chart's own line click (D50)
  for (const g of root.querySelectorAll('.pc-end')) on(g, 'mousedown', (ev) => { if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation(); setFocus(Number(g.dataset.team)); });
  for (const m of root.querySelectorAll('.rmark')) on(m, 'click', () => zoomRound(Number(m.dataset.round)));

  const svg = $('pc-svg'), hit = $('pc-hit');
  if (hit && svg) {
    const toChart = (ev) => { const rect = svg.getBoundingClientRect(), k = W / rect.width; return { mx: (ev.clientX - rect.left) * k, my: (ev.clientY - rect.top) * k }; };
    on(hit, 'mousemove', (ev) => {
      const { mx, my } = toChart(ev);
      showTip(ev.clientX, mx);
      const near = nearestLine(mx, my);
      const want = near.dist <= 14 ? near.id : null;
      hit.style.cursor = V.pickMode ? 'crosshair' : want != null ? 'pointer' : 'default';
      if (want !== V.hoverTeam) { V.hoverTeam = want; applyHighlight(); }
    });
    // leaving the chart HIDES the readout (operator 2026-09-25: "no longer needs to be sticky"): the current model and
    // the selected team's bid-ask are labelled at the right edge now, which is what the sticky readout was for
    on(hit, 'mouseleave', hideTip);
    // only Freeze's pick is a `click`; selecting a line is decided on mouseup (see installDrag), which survives a redraw
    on(hit, 'click', (ev) => {
      if (!V.pickMode) return;
      const { mx } = toChart(ev);
      V.asOfT = tOf(mx); V.mode = 'asof'; V.pickMode = false; V.pan.active = false; V.pan.playing = false;
      render();
    });
    // wheel zoom about the cursor, and drag to pan: both are "change the viewport", same as every other control
    on(hit, 'wheel', (ev) => {
      if (!V.wheelZoom) return;   // a story switches wheel zoom off ("really disorienting", operator 2026-09-25); the page scrolls instead
      ev.preventDefault();
      // THE RIGHT EDGE STAYS PUT (operator 2026-09-25: "keep the end point stable, zooming only on the back end"): the
      // wheel moves only the LEFT edge, so the moment you are looking at never shifts; it was zooming around the cursor
      const f = ev.deltaY > 0 ? 1.25 : 0.8;
      if (V.pin0 != null) {
        // the LEFT edge is pinned instead (operator 2026-09-26): moving it is a no-op (setView forces it straight
        // back), so zoom from the anchor the other way, moving the right edge
        manualView(V.t0, Math.min(Math.max(S.x1, S.now), V.t0 + (V.t1 - V.t0) * f));
      } else {
        // zooming out stops at the start of the data: past it, setView's clamp would push the right edge forward instead
        manualView(Math.max(S.x0, V.t1 - (V.t1 - V.t0) * f), V.t1);
      }
      render();
    }, { passive: false });
    onPress(hit, (ev) => { if (V.pickMode) return; ev.preventDefault(); DRAG.kind = 'pan-chart'; DRAG.moved = false; DRAG.x = ev.clientX; DRAG.t0 = V.t0; DRAG.t1 = V.t1; });
  }
  wireOverview();
}

/**
 * THE DRAG BUG (operator 2026-09-23: "the slider is almost randomly jumping somewhere").
 *
 * The move and release handlers used to be attached inside wire(), which runs on EVERY render. Two faults came of it:
 * they piled up one pair per render, and — the one that actually bit — each closure captured the SVG element it was
 * created with. A drag calls renderFast(), renderFast() replaces #pc-ov and #pc-svg wholesale, and from the next
 * mousemove on, the captured element was DETACHED. getBoundingClientRect() on a detached node is all zeros, so the
 * scale factor became Infinity and the handle flew to wherever that arithmetic landed.
 *
 * So: these two listeners are installed ONCE, and they look the element up by id at event time. Nothing is captured.
 */
const DRAG = { kind: null, moved: false, x: 0, t: 0, t0: 0, t1: 0 };
let mouseClient = null;   // where the pointer last was (client px), for refreshTip's "still over a chart?" check
/** Time under a client x, measured against the LIVE element (never a captured one). */
function ovTimeAt(clientX) {
  const ov = $('pc-ov');
  if (!ov) return null;
  const rect = ov.getBoundingClientRect();
  if (!rect.width) return null;                       // detached or not laid out yet: refuse rather than divide by it
  const x = (clientX - rect.left) * (OW / rect.width);
  return V.ov0 + ((x - OL) / ovW) * Math.max(1, V.ov1 - V.ov0);
}
/**
 * TOUCH TOO (operator 2026-09-27, the phone): a press that starts a drag also starts it from a finger. The mouse path is
 * untouched; a touch or pen pointerdown runs the same handler and cancels the compatibility mouse events a browser
 * sends after a tap (which would press a second time and undo a line picked by the first). A vertical swipe still
 * scrolls the page (touch-action: pan-y on the svgs): the browser takes it over and sends pointercancel.
 */
function onPress(el, fn) {
  on(el, 'mousedown', fn);
  on(el, 'pointerdown', (ev) => { if (ev.pointerType === 'mouse') return; ev.preventDefault(); fn(ev); });
}
function installDrag() {
  const touch = (fn) => (ev) => { if (ev.pointerType !== 'mouse') fn(ev); };
  window.addEventListener('pointermove', touch(dragMove));
  window.addEventListener('pointerup', touch(dragUp));
  window.addEventListener('pointercancel', touch(() => { DRAG.kind = null; DRAG.moved = false; }));   // the browser scrolled instead
  // a tap anywhere but on a chart puts away the readout a tap on the chart left up (no mouseleave on a touch screen)
  window.addEventListener('pointerdown', touch((ev) => { if (!ev.target?.closest?.('#pc-hit, #pc-evalhit')) { mouseClient = null; if (lastTipMx != null) hideTip(); } }), true);
  window.addEventListener('mousemove', dragMove);
  window.addEventListener('mouseup', dragUp);
}
function dragMove(ev) {
  mouseClient = { x: ev.clientX, y: ev.clientY };   // for refreshTip: is the pointer still over a chart?
  if (!DRAG.kind) return;
  if (DRAG.kind === 'pan-chart') {
    const svg = $('pc-svg');
    const rect = svg?.getBoundingClientRect();
    if (!rect?.width) return;
    if (V.story.dragLock) return;   // a story chapter has locked chart dragging (D60): the press stays a click, so a line can still be picked
    const dx = (ev.clientX - DRAG.x) * (W / rect.width);
    if (Math.abs(dx) < 2) return;
    DRAG.moved = true;
    manualView(DRAG.t0 - (dx / plotW) * (DRAG.t1 - DRAG.t0), DRAG.t1 - (dx / plotW) * (DRAG.t1 - DRAG.t0));
    return renderFast();
  }
  const raw = ovTimeAt(ev.clientX);
  if (raw == null) return;
  DRAG.moved = true;
  // A HANDLE STOPS AT THE END OF THE DATA (operator 2026-09-24: "drag the slider all the way to the left and it starts
  // extending to the right"). Past the edge, setView kept the width the mouse asked for and so pushed the OTHER edge
  // out to make room. Clamped here, the handle you are not holding never moves.
  const t = clamp(raw, S.x0, Math.max(S.x1, S.now));
  if (DRAG.kind === 'h0') manualView(Math.min(t, DRAG.t1 - MIN_SPAN_MS), DRAG.t1);
  else if (DRAG.kind === 'h1') manualView(DRAG.t0, Math.max(t, DRAG.t0 + MIN_SPAN_MS));
  else { const d = t - DRAG.t; manualView(DRAG.t0 + d, DRAG.t1 + d); }
  renderFast();
}
/**
 * A CLICK IS mousedown + mouseup + click, IN THAT ORDER (operator 2026-09-23: "still can't click a line").
 * This used to call render() on every mouseup. render() replaces the whole DOM, so by the time the browser came to
 * dispatch the `click`, the element that had received the mousedown was detached and the event was never delivered
 * to its replacement. Selecting a team by clicking its line was therefore impossible, which also meant the team's
 * Polymarket band could never appear. A press that did not MOVE is not a drag and must re-render nothing.
 */
function dragUp(ev) {
  if (!DRAG.kind) return;
  const kind = DRAG.kind, moved = DRAG.moved;
  DRAG.kind = null; DRAG.moved = false;
  if (moved) { render(); return; }
  // A PRESS ON THE CHART THAT DID NOT MOVE IS A CLICK ON A LINE, and it is decided HERE, not in a `click` handler.
  // During an auto-pan the chart is replaced every frame, so the element that took the mousedown is usually gone by
  // the time the browser would dispatch `click` — the same trap as above, on a timer instead of a mouseup (D50).
  // Measured against the LIVE svg, looked up now.
  if (kind === 'pan-chart') {
    const svg = $('pc-svg'), rect = svg?.getBoundingClientRect();
    if (!rect?.width) return;
    const k = W / rect.width, mx = (ev.clientX - rect.left) * k, near = nearestLine(mx, (ev.clientY - rect.top) * k);
    setFocus(near.dist <= 14 ? near.id : null);
    // TAP FOR THE READOUT (operator 2026-09-27, the phone: there is no hover on a touch screen): a tap also shows the
    // numbers at the tapped instant, as a resting mouse does, until a tap somewhere else (installDrag)
    if (ev.pointerType && ev.pointerType !== 'mouse') { mouseClient = { x: ev.clientX, y: ev.clientY }; showTip(ev.clientX, mx); }
  }
}

/** Right-click a strip handle to lock that edge at its current instant (operator 2026-09-26): red, and every later
 * drag or zoom that would have moved it moves the OTHER edge instead — see setView's own comment. On a story (tutorial
 * v2, operator 2026-09-26: "i think we should configure it for the tutorial"), only where the chapter has freed the
 * slider; the director resets both pins on every chapter entry (story_client enter), so a reader's pin cannot outlive
 * its chapter or fight the next chapter's camera; a chapter with `pin_left` opens with its left edge pinned. */
function togglePin(side, ev) {
  ev.preventDefault();
  if (V.story.stripLock) return;
  if (side === 't0') V.pin0 = V.pin0 == null ? V.t0 : null;
  else V.pin1 = V.pin1 == null ? V.t1 : null;
  render();
}
function wireOverview() {
  const ov = $('pc-ov');
  if (!ov) return;
  const begin = (kind) => (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (V.story.stripLock) return;   // a story chapter has locked the slider (D60)
    if ((kind === 'h0' && V.pin0 != null) || (kind === 'h1' && V.pin1 != null)) return;   // this edge is pinned
    const t = ovTimeAt(ev.clientX);
    if (t == null) return;
    DRAG.kind = kind; DRAG.moved = false; DRAG.t = t; DRAG.t0 = V.t0; DRAG.t1 = V.t1;
  };
  onPress($('pc-h0'), begin('h0'));
  onPress($('pc-h1'), begin('h1'));
  on($('pc-h0'), 'contextmenu', (ev) => togglePin('t0', ev));
  on($('pc-h1'), 'contextmenu', (ev) => togglePin('t1', ev));
  onPress($('pc-sel'), begin('pan'));
  // a click on the empty part of the strip centres the window there; the handles stop the event, so this never fires for them
  onPress(ov, (ev) => {
    if (DRAG.kind || V.story.stripLock) return;
    const t = ovTimeAt(ev.clientX);
    if (t == null) return;
    const w = V.t1 - V.t0;
    manualView(t - w / 2, t + w / 2);
    DRAG.kind = 'pan'; DRAG.moved = true; DRAG.t = t; DRAG.t0 = V.t0; DRAG.t1 = V.t1;   // and keep following the mouse from there
    render();
  });
}

function setFocus(id) {
  V.focus = V.focus === id ? null : id;
  if (id != null) V.lastFocus = id;   // a deselect clears the highlight, never "the team I am following"
  const team = S.teams.find((t) => t.id === V.focus);
  // keep ?team= in step without a reload, so a refresh (or a shared link) opens on the same team
  try {
    const u = new URL(location.href);
    if (team) u.searchParams.set('team', team.fed); else u.searchParams.delete('team');
    history.replaceState(null, '', u.toString());
  } catch { /* a browser that refuses replaceState still gets the chart */ }
  render();
}
// the details page and the old table markup both call this; keep the name working
if (typeof window !== 'undefined') window.__setFocus = (fed) => { const t = S?.teams.find((x) => x.fed === fed); V.focus = t ? t.id : null; if (t) V.lastFocus = t.id; render(); };

/* ── drawers: games and eval bars ───────────────────────────────────────────────────────────────────────────── */
/**
 * Both drawers resolve against the SAME clock as the chart (the brief): live shows the current match and latest game
 * states, as-of shows the match and positions at the selected timestamp, replay updates as the playhead advances.
 * The server does the resolving (/api/match?t=...), so a drawer open during a replay refetches as the playhead moves,
 * throttled: a board changes on the scale of minutes, not frames.
 */
let drawerReq = 0, drawerCache = { key: null, data: null }, drawerInFlight = null;
/**
 * ONE fetch per (drawer, team, round). Everything that moves with the clock is recomputed here from the series the
 * fetch already returned: at 120x a time-keyed fetch would fire several times a second, and the network is not the
 * right place to resolve a value that is already in hand.
 */
/** The team whose match the drawers show: the selection, else the LAST selection (operator 2026-09-25: "if you unselect
 * the graph it defaults to the Germany boards" — with no team the story's API answered with its default match). */
const drawerTeamId = () => V.focus ?? V.lastFocus ?? null;
function drawerKey() {
  const team = S.teams.find((x) => x.id === drawerTeamId())?.fed ?? '';
  const r = roundAt(S, drawerT());
  return `${team}|${r ? r.n : '-'}`;
}
/** Both drawers share ONE fetch and one cache: they are two views of the same match. */
/**
 * ONE delegated click listener per drawer host. The hosts are created by drawerBar() and survive every repaint, so a
 * handler can never be lost to one — which is what "clicking bars during the plot seems to break it" was: the element
 * pressed was replaced between the mousedown and the click. The handler only sets state; the next paint does the work.
 */
function wireDrawers() {
  for (const id of ['pc-drawer-evals', 'pc-drawer-games', 'pc-drawer-standings']) {
    const host = $(id);
    if (!host) continue;
    on(host, 'click', (ev) => {
      const close = ev.target.closest?.('[data-act^="close:"]');
      if (close) { ev.preventDefault(); V.drawers[close.dataset.act.slice(6)] = false; return render(); }
      // Move tile up (operator 2026-09-26): the hosts are rebuilt in the new order by the full render
      const up = ev.target.closest?.('[data-act^="tileup:"]');
      if (up) { ev.preventDefault(); if (moveTileUp(up.dataset.act.slice(7))) { lastStandingsHtml = null; lastCardsHtml = null; evalDrawn = { data: null, key: null, head: null }; render(); } return; }
      const moreBtn = ev.target.closest?.('[data-act="more:standings"]');
      if (moreBtn) { ev.preventDefault(); V.standingsMore++; renderStandings(); return; }
      const fewerBtn = ev.target.closest?.('[data-act="fewer:standings"]');
      if (fewerBtn) { ev.preventDefault(); V.standingsMore = 0; renderStandings(); }
    });
    // A BOARD IS PICKED ON MOUSEDOWN (operator 2026-09-25: "selecting the eval board is broken"). The chart's svg is
    // replaced several times a second while a replay runs, so a `click` (mousedown + mouseup on the SAME element)
    // usually straddled a repaint and was dispatched to the host instead: the D48 point-17 trap, on a timer. The
    // element under the press is always the real one.
    // the eval chart hovers WITH the chart above (operator 2026-09-26): the mouse x over the eval plot is the same
    // chart x (both svgs share the viewBox width and the x scale), so it drives the chart's tooltip and crosshair too
    on(host, 'mousemove', (ev) => {
      const hit = ev.target.closest?.('#pc-evalhit'); if (!hit) return;
      const rect = hit.closest('svg').getBoundingClientRect();
      showTip(ev.clientX, (ev.clientX - rect.left) * (W / rect.width));
    });
    on(host, 'mouseout', (ev) => { if (ev.target.closest?.('#pc-evalhit') && !ev.relatedTarget?.closest?.('#pc-evalhit')) hideTip(); });
    on(host, 'mouseleave', hideTip);
    on(host, 'mousedown', (ev) => {
      const pick = ev.target.closest?.('.pc-blegend, .pc-evalline');
      if (!pick) return;
      ev.preventDefault();
      const k = pick.dataset.k === 'm' ? 'm' : Number(pick.dataset.k);   // "m" = the Match chip / lines (2026-09-25)
      if (k !== 'm' && Number.isNaN(k)) return;
      V.evalOpen = V.evalOpen === k ? null : k;
      if (drawerCache.data) paintDrawers(drawerCache.data);
    });
  }
}

function renderDrawer() {
  const gHost = $('pc-drawer-games'), eHost = $('pc-drawer-evals');
  // only a CLOSED drawer is emptied: an open one keeps its nodes so a repaint from the same data does not flash it
  if (gHost && !V.drawers.games) gHost.innerHTML = '';
  if (eHost && !V.drawers.evals) eHost.innerHTML = '';
  if (!V.drawers.games && !V.drawers.evals) return;
  const key = drawerKey();
  if (drawerCache.key === key && drawerCache.data) return paintDrawers(drawerCache.data);
  const loading = `<div class="pc-drawerbox"><div class="pc-meta">loading the match…</div></div>`;
  if (V.drawers.games && gHost) gHost.innerHTML = loading;
  if (V.drawers.evals && eHost) eHost.innerHTML = loading;
  // THE FETCH STORM (operator 2026-09-24: "select another line during replay and the polymarket prices break"). A
  // replay frame calls this whenever the key changed, and a fetch takes far longer than a frame, so every frame until
  // the answer landed sent ANOTHER /api/match — about 60 a second — and each new one discarded the last one's answer,
  // so the drawers never loaded while the replay ran. The server is single-threaded and each of those costs it up to a
  // second, so /api/book queued behind hundreds of them: the band took 5-9 s, which reads as broken. ONE request per
  // key is in flight at a time now.
  if (drawerInFlight === key) return;
  drawerInFlight = key;
  const my = ++drawerReq;
  const t = drawerT(), fed = S.teams.find((x) => x.id === drawerTeamId())?.fed;
  const u = `${API}/match?t=${Math.round(t)}${fed ? '&team=' + encodeURIComponent(fed) : ''}`;
  fetch(u).then((r) => r.json()).then((d) => {
    if (drawerInFlight === key) drawerInFlight = null;
    if (my !== drawerReq) return;
    drawerCache = { key, data: d };
    paintDrawers(d);
  }).catch((e) => {
    if (drawerInFlight === key) drawerInFlight = null;
    if (my !== drawerReq) return;
    const msg = `<div class="pc-drawerbox"><div class="pc-meta">could not load the match: ${esc(e.message ?? e)}</div></div>`;
    if (V.drawers.games && gHost) gHost.innerHTML = msg;
    if (V.drawers.evals && eHost) eHost.innerHTML = msg;
  });
}

/**
 * Keep the open drawers in step with the clock (operator 2026-09-23: "the game information is not updating alongside
 * the replay"). `renderDrawer` only ran from a full `render()`, and a replay frame goes through `renderFast()`, so
 * the boards, clocks and evaluations sat at whatever instant the drawer was opened at.
 *
 * Repainting the CARDS rebuilds four chess boards, so that is done only when something a viewer would SEE has changed
 * (a ply, a clock, a status); the eval CHART alone is redrawn with the frames, so it moves with the chart above.
 */
let lastDrawerSig = null, lastDrawerPaint = 0, lastEvalPaint = 0;
function updateDrawers() {
  try { return updateDrawersInner(); } catch (e) { if (typeof console !== 'undefined') console.warn('drawer repaint skipped:', e); }
}
function updateDrawersInner() {
  if (V.drawers.standings) refreshStandings();
  if (!V.drawers.games && !V.drawers.evals) return;
  const d = drawerCache.data;
  if (!d?.boards?.length) return;
  if (drawerCache.key !== drawerKey()) return renderDrawer(); // a different round or team: refetch
  const t = drawerT();
  const now = performance.now();
  const boards = resolvedBoards(d, t);
  // THE CARDS are four chess boards: rebuilt when a ply, a clock or a status changed, and at most 2-3 times a second
  // (a clock text changes every story-second, which at 120x would be every frame).
  const sig = boards.map((x) => `${x.gameId}|${x.ply}|${x.status}|${x.clock}`).join(';');
  if (V.drawers.games && sig !== lastDrawerSig && now - lastDrawerPaint >= 400) { lastDrawerSig = sig; lastDrawerPaint = now; paintCards(d, boards, t); }
  // THE EVAL CHART KEEPS UP WITH THE CHART ABOVE (operator 2026-09-24: "the drawing of the eval plots is a bit fishy,
  // they're sort of jumpy"): it was redrawn at most every 250 ms while the P(win) chart moved every frame, so its
  // lines lurched a quarter-second at a time. Twelve times a second reads as continuous for a step chart; at 25 it
  // stole enough of each frame that EVERY chart jittered (operator 2026-09-25). Only its drawings are replaced.
  if (V.drawers.evals) {
    // every frame the drawings SLIDE with the chart; twelve times a second (or on a zoom) they are redrawn
    const stale = panEvalPlots();
    if (stale || now - lastEvalPaint >= 80) { lastEvalPaint = now; paintEvals(d, boards, t); }
  }
}

/** The last series row at or before t. */
function rowAsOf(series, t) { let out = null; for (const r of series ?? []) { if (r.t > t) break; out = r; } return out; }

/** One board resolved to the effective instant, from the series alone. */
function boardAsOf(b, t) {
  const row = rowAsOf(b.series, t);
  const done = b.result_at != null && b.result_at <= t ? b.result : null;
  return {
    ...b,
    row, done: done != null,
    as_of: !!row || done != null,
    status: done ?? (row ? 'in play' : b.series?.length ? 'not started' : b.feed_state === 'finished' ? b.feed_status ?? 'finished' : b.feed_state === 'live' ? 'in play' : 'not started'),
    ply: row?.ply ?? null,
    clock: row?.clock ?? null,
    wdl: done ? null : row?.wdl ?? null,
  };
}

/** The match score at t: only boards whose result had arrived by then (mirrors match_data.mjs scoreAsOf). */
function scoreAsOf(boards, t) {
  const s = [0, 0];
  for (const b of boards) {
    if (b.result_at == null || b.result_at > t) continue;
    const w = b.result === '1-0' ? 1 : b.result === '0-1' ? 0 : b.result === '1/2-1/2' ? 0.5 : null;
    if (w == null) continue;
    if (b.white_team === 0) { s[0] += w; s[1] += 1 - w; } else { s[1] += w; s[0] += 1 - w; }
  }
  return s;
}

/**
 * Paint the open drawers.
 *
 * STRUCTURE (operator 2026-09-23). Each drawer owns two nested hosts: a head that changes rarely and a body that the
 * clock moves. `updateDrawers` can then repaint the eval CHART on its own — cheap, no chess boards — and leave the
 * game cards alone until a ply actually changes. Rebuilding four pgn-viewers on every replay frame is what made the
 * eval plot feel stuck, and it is also why clicking a bar mid-replay "broke it": the element you pressed was replaced
 * between the mousedown and the click. Clicks are delegated to the stable outer hosts instead (see `wireDrawers`).
 */
function paintDrawers(d) {
  const gHost = $('pc-drawer-games'), eHost = $('pc-drawer-evals');
  if (d.error || !d.boards?.length) {
    const msg = `<div class="pc-drawerbox"><div class="pc-meta">${esc(d.error ?? 'no match for this team at this time')}</div></div>`;
    if (V.drawers.games && gHost) gHost.innerHTML = msg;
    if (V.drawers.evals && eHost) eHost.innerHTML = msg;
    return;
  }
  const t = drawerT();
  const boards = resolvedBoards(d, t);
  if (V.drawers.evals && eHost) paintEvals(d, boards, t, { rebuild: true });
  if (V.drawers.games && gHost) paintCards(d, boards, t);
}

/** The four boards as of t, each facing the followed team's way. */
function resolvedBoards(d, t) {
  const boards = d.boards.map((b) => boardAsOf(b, t));
  const fedsOf = d.match?.feds ?? [], myFed = perspectiveFed(d);
  for (const b of boards) b.flip = myFed != null && fedsOf[1 - b.white_team] === myFed && fedsOf[b.white_team] !== myFed;
  return boards;
}
/**
 * A drawer's head line. The eval drawer says what it is (no "<team> perspective" any more, operator 2026-09-26: the
 * followed team is the one at the FLOOR of the chart and at the BOTTOM of every board, so the side reads by sight);
 * the games drawer keeps the score. The "Match odds: …" line left the games head the same day (the odds live in the
 * Evaluation tile's gutter).
 */
function drawerHead(what, d, t) {
  const names = d.match?.teams ?? [];
  if (what === 'evals') return `<div class="pc-drawerhead"><b>Win-Draw-Lose Model</b> ${helpLinks(HELP.wdl, HELP.wdlLinks, HELP.wdlTitle)} <span class="pc-headspace"></span>${tileButtons('evals')}</div>`;
  const sc = scoreAsOf(d.boards, t);
  const atLatest = V.mode === 'live' && Math.abs(t - (S.T[S.n - 1] ?? 0)) < 60e3;
  return `<div class="pc-drawerhead"><b>${esc(names[0] ?? '')}</b> ${sc[0]} - ${sc[1]} <b>${esc(names[1] ?? '')}</b> <span class="pc-meta">Round ${esc(String(d.round ?? ''))}${atLatest ? '' : ' · as of ' + hms(t)}</span> <span class="pc-headspace"></span>${tileButtons('games')}</div>`;
}
const pc0 = (p) => `${Math.round(100 * p)}%`;
/**
 * The match's W/D/L for `match.teams[0]` from the four boards as resolved at the drawer's instant: a finished board as
 * its result, an open one as its WDL model price, convolved over half-points (the eval chart's match line, at one
 * instant). Null while any open board has no price yet, or once every board is finished (the score says it then).
 */
function matchOddsAt(d, boards) {
  if (boards?.length !== 4) return null;
  let dist = [1], open = 0;
  for (const b of boards) {
    const zeroWhite = b.white_team === 0;
    let tri;
    if (b.done) {
      if (b.result === '1/2-1/2') tri = [0, 1, 0];
      else if (b.result === '1-0' || b.result === '0-1') tri = (b.result === '1-0') === zeroWhite ? [1, 0, 0] : [0, 0, 1];
      else return null;
    } else {
      if (!b.wdl) return null;
      open++;
      tri = zeroWhite ? [b.wdl[0], b.wdl[1], b.wdl[2]] : [b.wdl[2], b.wdl[1], b.wdl[0]];
    }
    const next = new Array(dist.length + 2).fill(0);
    for (let i = 0; i < dist.length; i++) { const v = dist[i]; if (!v) continue; next[i] += v * tri[2]; next[i + 1] += v * tri[1]; next[i + 2] += v * tri[0]; }
    dist = next;
  }
  if (!open) return null;
  let win = 0, loss = 0;
  for (let i = 0; i < dist.length; i++) { if (i > 4) win += dist[i]; else if (i < 4) loss += dist[i]; }
  return { win, draw: dist[4] ?? 0, loss };
}
/** The games drawer: rebuilt whole (four boards), so only when what it would show has changed. */
let lastCardsHtml = null;
function paintCards(d, boards, t) {
  const gHost = $('pc-drawer-games');
  if (!gHost) return;
  const atLatest = V.mode === 'live' && Math.abs(t - (S.T[S.n - 1] ?? 0)) < 60e3;
  const asOf = atLatest ? '' : `&asOf=${encodeURIComponent(new Date(t).toISOString())}`;
  const colours = matchColours(d);
  const html = `<div class="pc-drawerbox">${drawerHead('games', d, t)}<div class="pc-cards" id="pc-cardbody">${boards.map((b) => gameCard(b, d, asOf, colours, t)).join('')}</div></div>`;
  if (html === lastCardsHtml && gHost.firstChild) return;   // nothing a viewer would see has changed: no flash
  lastCardsHtml = html;
  gHost.innerHTML = html;
}
/**
 * The eval drawer, REUSING ITS NODES (operator 2026-09-25: "hovering over the eval question mark creates a bad
 * flickering"). The box, the head, the key row (chips and "?") and a detail's title stay as they are across repaints;
 * only the drawings are swapped in place, every tick of a replay. The head is rewritten when its text changes, the
 * key row when the selection does, and a detail is rebuilt only when a different board is selected. `rebuild` (a new
 * match, or the drawer just opened) starts from scratch.
 */
let evalDrawn = { data: null, key: null, head: null };
function paintEvals(d, boards, t, { rebuild = false } = {}) {
  const eHost = $('pc-drawer-evals');
  if (!eHost) return;
  const sel = V.evalOpen != null && boards[V.evalOpen] ? boards[V.evalOpen] : null;
  // EXPERIMENTAL (2026-09-26, see matchDetail's own comment): the Match view (sel null) now gets a detail panel too,
  // not just a board. `dk` keys it the same way a board's index does, so the diffing below treats a Match<->board
  // switch exactly like a board<->board switch — one rebuild of the panel, not a special case.
  const dk = sel ? V.evalOpen : 'm';
  const detailHtml = () => (sel ? evalDetail(sel, d, dk) : matchDetail(boards, d, dk));
  const keyHtml = evalKey(boards), headHtml = drawerHead('evals', d, t);
  const body = $('pc-evalbody');
  if (!body || evalDrawn.data !== d || (rebuild && !body.isConnected)) {
    // the hover readout (#pc-evaltip) lives in the wrap BESIDE the svg host, never inside it: the host's contents are
    // replaced every tick, and a box inside them was rebuilt and jittered (operator 2026-09-26)
    eHost.innerHTML = `<div class="pc-drawerbox">${headHtml}<div class="pc-evals" id="pc-evalbody">${keyHtml}<div class="pc-evalwrap"><div id="pc-evalsvg">${evalChartSvg(boards, d)}</div><div id="pc-evalcross" class="pc-evalcross"></div><div id="pc-evaltip" class="pc-tip"></div></div>${detailHtml()}</div></div>`;
    evalDrawn = { data: d, key: keyHtml, head: headHtml };
    return;
  }
  if (headHtml !== evalDrawn.head) { const h = eHost.querySelector('.pc-drawerhead'); if (h) h.outerHTML = headHtml; evalDrawn.head = headHtml; }
  if (keyHtml !== evalDrawn.key) { const k = body.querySelector('.pc-evalkey'); if (k) k.outerHTML = keyHtml; evalDrawn.key = keyHtml; }
  const svgHost = $('pc-evalsvg');
  if (svgHost) svgHost.innerHTML = evalChartSvg(boards, d);
  const det = body.querySelector('.pc-evaldetail');
  if (!det || det.dataset.k !== String(dk)) { det?.remove(); body.insertAdjacentHTML('beforeend', detailHtml()); return; }
  const tmp = document.createElement('div');
  tmp.innerHTML = detailHtml();
  // THE OUTER svg of each plot only (operator 2026-09-25, "clocks are still flickering"): `.pc-mini svg` also matched
  // the nested svg that holds the lines, so replacing old[1] (already detached with its parent) MOVED the new lines out
  // of the new plot. Every other repaint drew the clocks and Stockfish empty, and the next one fell back to a full
  // rebuild: the lines blinked at ~6 Hz (measured on 8495: 48 toggles in 4 s).
  const olds = det.querySelectorAll('.pc-mini > svg'), news = tmp.querySelectorAll('.pc-mini > svg');
  if (olds.length === news.length && olds.length) olds.forEach((o, i) => o.replaceWith(news[i]));
  else det.outerHTML = tmp.innerHTML;   // a plot appeared or vanished ("no data in this window"): rebuild once
}

/** Repaint ONLY the eval chart, which carries no boards and so is cheap enough for a replay frame. */

/** The team whose side everything is shown from: the selection, else the last one selected, else the match's first. */
function perspectiveFed(d) {
  const feds = d?.match?.feds ?? [];
  // A STORY MAY FIX THE SIDE (tutorial v2, operator 2026-09-26: "always show USA below, even if the user last clicked on
  // another country"): its `perspective` team reads from the bottom of every match it plays in
  if (STORY && V.story.perspective && feds.includes(V.story.perspective)) return V.story.perspective;
  const sel = S.teams.find((x) => x.id === V.focus)?.fed ?? null;
  if (sel && feds.includes(sel)) return sel;
  // the operator's last choice survives a deselect: clearing the line highlight should not also throw away
  // "the team I am following" (operator 2026-09-23)
  const last = S.teams.find((x) => x.id === V.lastFocus)?.fed ?? null;
  if (last && feds.includes(last)) return last;
  // nothing followed: the HIGHER-SEEDED side of the match (operator 2026-09-26, the tutorial's Germany v USA chapter
  // with nothing selected: "read from usa side without selection"; USA is seed 1, Germany 5), else the first named
  const ranked = feds.map((f) => ({ f, r: S.teams.find((x) => x.fed === f)?.rank ?? Infinity })).sort((a, b) => a.r - b.r);
  return ranked[0]?.f ?? feds[0] ?? null;
}

/**
 * Each side's permanent colour, in `match.teams` order, or null — that side keeps the tile's default — for a team
 * outside the top-10 seeds (its line is the shared grey, and a light-grey federation code on a white card is
 * unreadable) or with no line at all (below the 0.1% floor, so the series does not carry it). Joined by team NAME, which
 * the two payloads share exactly (measured 2026-09-24), never by federation: Uzbekistan, Uzbekistan 2 and
 * Uzbekistan 3 are all UZB.
 */
function matchColours(d) {
  return (d?.match?.teams ?? []).map((name) => ownColour(S.teams.find((x) => x.name === name)) ?? NEUTRAL_TEAM_COLOUR);
}

/**
 * One game card: report/boards_page.mjs's own tile, drawn by report/board_tile.mjs (operator 2026-09-24 — "the boards
 * page already designed everything for us"). Nothing about the board, the player rows or the W/D/L bar is rebuilt here.
 *
 * Three differences from /boards, all asked for:
 *   - no probability lines under the tile ("we don't need the eval bar below... nor the full team probability details")
 *   - each federation is tinted with ITS team's colour from the chart above (D50: both sides, since a colour is now a
 *     team's own and two teams can no longer share one), so a card is tied to its lines by sight
 *   - the link carries ?asOf= so the game page opens at the instant the drawer is showing
 *
 * The POSITION is the feed's current one: a FEN is the only thing a tile can be drawn from, and the only FEN that
 * exists for a game is its latest. Everything else on the card — ply, clock, evaluation, result — is resolved from the
 * tape at the selected instant, so a historical card says `position: live` rather than pretending otherwise.
 */
/** The latest row at or before t that carries a position, or null. */
function posAsOf(rows, t) {
  let out = null;
  for (const r of rows ?? []) { if (r.t > t) break; if (r.fen) out = r; }
  return out;
}

function gameCard(b, d, asOf, colours = [], t = null) {
  const feds = d?.match?.feds ?? [];
  const myFed = perspectiveFed(d);
  // THE FOLLOWED TEAM AT THE BOTTOM (operator 2026-09-26: "select USA -> USA on bottom of both Boards and Evals"): on
  // the eval chart its win chance rises from the floor, so its boards face the same way. A team not in this match
  // (nothing followed) leaves the match's first team on top.
  const mine = feds.indexOf(myFed);
  const top = mine < 0 ? 0 : 1 - mine;
  const tile = { ...(b.tile ?? {}) };
  // the W/D/L bar shows the evaluation AS OF the selected instant, not the feed's latest
  if (b.wdl) tile.wdl = { w: b.wdl[0], d: b.wdl[1], l: b.wdl[2], model: 'v1.3', source: 'chess_model' };
  else if (!b.done) tile.wdl = null;
  // THE RESULT MUST NOT LEAK THE FUTURE (operator 2026-09-24: "don't show match result until the game is over").
  // `b.tile` is the feed's board, so its state and status are the game's LATEST — a game that has since finished
  // would stamp "1-0" over a position from two hours before it ended. Both come from the as-of resolution instead,
  // and the result appears only once the tape says it had arrived.
  if (!b.done) { tile.state = b.row ? 'live' : (tile.state === 'not_started' ? 'not_started' : 'live'); tile.status = '*'; }
  else { tile.state = 'finished'; tile.status = b.result ?? tile.status; }
  // THE PIECES AND CLOCKS AS OF THE SAME INSTANT (operator 2026-09-24: "the boards don't redraw themselves alongside
  // the replay"). The feed's fen is the game's position when the match was fetched; match_data.mjs gives each row its
  // own position, so the card takes the latest one at or before the drawer's clock. A row past the end of the PGN on
  // disk carries none, and the last position that is known is held rather than guessed.
  const at = posAsOf(b.series, drawerT());
  if (at) { tile.fen = at.fen; tile.last_move = at.lm ?? null; }
  // A PRICED GAME BEFORE ITS FIRST PRICED ROW IS AT THE START (operator 2026-09-24: "GER vs UZB Board 1 is showing the
  // end board position at the start"). The feed's fen is the game's LATEST, so before the first row the card was
  // drawing the finished game; a game with a history but no row yet has not started. A board with no history at all
  // still shows the feed's board, as before (as_of: false).
  else if (b.series?.length) { tile.fen = START_FEN; tile.last_move = null; }
  if (b.row) {
    if (b.row.cw != null && tile.white) tile.white = { ...tile.white, clock_cs: Math.round(b.row.cw * 100) };
    if (b.row.cb != null && tile.black) tile.black = { ...tile.black, clock_cs: Math.round(b.row.cb * 100) };
  }
  const href = '';
  // each side in its own team's colour. The 2026-09-24 complaint "its showing both teams the same colour" came from
  // the followed team's colour being put on both rows; with permanent colours two teams cannot share one.
  // newTab (operator 2026-09-24): the game opens beside the chart, never over a running replay
  // no W/D/L bar on the drawer's cards (operator 2026-09-25: "no advantage to it"): the eval drawer carries the odds
  const note = hooks.boardNote?.({ feds, board: b.board, t }) ?? '';   // a story's note beside the board's title; empty elsewhere
  return boardTile(tile, top, [feds[top] ?? '', feds[1 - top] ?? ''], { href, lines: false, bar: false, topColour: colours[top] ?? null, botColour: colours[1 - top] ?? null, newTab: true, note });
}

/**
 * A per-ply series as step points, HOLDING the last observation, ONE POINT PER OBSERVATION AT ITS EXACT X.
 *
 * A game is priced when a move is played, so the raw rows are isolated instants. Drawing them as instants gave a comb
 * of thin marks (operator 2026-09-23: "it should really extend the graph... plotting the last move again if no move
 * was made"), which is also the wrong reading: an evaluation STANDS until the next one replaces it. The first cut
 * held it by re-sampling on a 2-pixel column grid; that quantised every step to the grid at each rebuild, and beside a
 * chart drawn at exact positions it jittered as the window panned (operator 2026-09-25: "the eval bar is STILL
 * jittery"). Now, like the chart above, the value holds until the next observation, and the observation is drawn
 * where it is: a carried-in value enters at the left edge, the last one runs to the result or the right edge.
 *   endAt  stop here (the game's result: after it there is no position to evaluate)
 * → [[x, value] …] left to right, empty before the game's first evaluation.
 */
function holdSamples(rows, pick, { endAt = null } = {}) {
  if (!rows?.length) return [];
  const stop = Math.min(V.t1, endAt ?? Infinity);
  const out = [];
  let cur = null;
  // THE PATH ALWAYS BEGINS AT THE GAME'S FIRST OBSERVATION, off-screen or not (the plot's nested svg clips it). A path
  // that began at the window's left edge began at a different point in the data on every rebuild, so a DASHED line's
  // pattern restarted from a new place twelve times a second and crawled (operator 2026-09-25: "the dashed lines").
  // Starting where the data starts, a rebuild draws the identical path and only the slide moves it.
  for (const r of rows) {
    if (r.t > stop) break;
    const v = pick(r);
    if (v == null) continue;
    out.push([pxOf(r.t), v]); cur = v;
  }
  if (cur != null && stop > (rows[0]?.t ?? Infinity)) out.push([pxOf(stop), cur]);   // held to the end
  return out;
}

/** A stepped polyline through [[x, y]] samples: the value holds, so it is flat then jumps, never a diagonal. */
function stepPts(pts) {
  let d = '', py = null;
  for (const [x, y] of pts) { if (py == null) d += `M${x.toFixed(1)},${y.toFixed(1)}`; else d += `L${x.toFixed(1)},${py.toFixed(1)}L${x.toFixed(1)},${y.toFixed(1)}`; py = y; }
  return d;
}
/** A stepped AREA between two sampled boundaries (same x positions), as one closed path. */
function stepArea(top, bottom) {
  if (top.length < 2) return '';
  let d = stepPts(top);
  let py = null;
  for (let i = bottom.length - 1; i >= 0; i--) {
    const [x, y] = bottom[i];
    if (py == null) d += `L${x.toFixed(1)},${y.toFixed(1)}`;
    else d += `L${x.toFixed(1)},${py.toFixed(1)}L${x.toFixed(1)},${y.toFixed(1)}`;
    py = y;
  }
  return d + 'Z';
}

/**
 * The four boards as ONE graph (operator 2026-09-23: "why don't we just plot W/L as two lines, four boards on the
 * same graph... just plot 0-1 from selected team perspective").
 *
 * This replaces the stacked W/D/B ribbon per board. The ribbon had a real defect — the three stepped areas were built
 * as separate closed polygons over the same columns, so wherever a boundary jumped between two samples the bottom
 * band showed through the one above it as a dark notch — and it was the wrong shape for the question anyway. Two
 * lines per board, both from the SELECTED TEAM's point of view, answer "am I winning this match" directly: win solid,
 * loss dotted, draw is whatever is left between them. No player names: they are on the games cards.
 *
 * With no team selected the perspective is the match's first team, and the heading says whose it is.
 */
/**
 * The match's win and loss chance per pixel column, from the four boards: → [[x, pWin, pLoss] …]. A board still in
 * play contributes its latest W/D/L from the followed side; a board with a result contributes that result; a column
 * where any board has neither is skipped. The score distribution is a convolution over half-points (0, 1/2, 1 per
 * board): the match is won above two points, lost below.
 */
function matchSamples(boards, feds, side) {
  const per = boards.map((b) => {
    const iAmWhite = side != null && feds[b.white_team] === side;
    const rows = (b.series ?? []).filter((r) => r.wdl);
    const res = b.result_at != null ? b.result : null;
    const won = res === '1-0' ? iAmWhite : res === '0-1' ? !iAmWhite : null;
    return { rows, j: 0, cur: null, iAmWhite, resultAt: b.result_at ?? null, outcome: res == null ? null : res === '1/2-1/2' ? [0, 1, 0] : won ? [1, 0, 0] : [0, 0, 1] };
  });
  if (per.length !== 4) return [];
  // the instants at which the match distribution can change: every board's observations and results up to the
  // window's right edge, plus the edge itself (hold), in order — one point each, at its exact x. From the very first
  // observation, not the window's left edge, so a rebuild draws the same path (see holdSamples).
  const times = new Set([V.t1]);
  for (const p of per) { for (const r of p.rows) if (r.t <= V.t1) times.add(r.t); if (p.resultAt != null && p.resultAt <= V.t1) times.add(p.resultAt); }
  const out = [];
  for (const t of [...times].sort((a, b) => a - b)) {
    let dist = [1];
    let ok = true;
    for (const p of per) {
      let tri = null;
      if (p.resultAt != null && p.resultAt <= t) tri = p.outcome;
      else {
        while (p.j < p.rows.length && p.rows[p.j].t <= t) { p.cur = p.rows[p.j]; p.j++; }
        if (p.cur) { const w = p.cur.wdl; tri = p.iAmWhite ? [w[0], w[1], w[2]] : [w[2], w[1], w[0]]; }
      }
      if (!tri) { ok = false; break; }
      const next = new Array(dist.length + 2).fill(0);
      for (let i = 0; i < dist.length; i++) { const v = dist[i]; if (!v) continue; next[i] += v * tri[2]; next[i + 1] += v * tri[1]; next[i + 2] += v * tri[0]; }
      dist = next;
    }
    if (!ok) continue;
    let pw = 0, pl = 0;
    for (let i = 0; i < dist.length; i++) { if (i > 4) pw += dist[i]; else if (i < 4) pl += dist[i]; }
    out.push([pxOf(t), pw, pl]);
  }
  return out;
}

/**
 * The key row: the Match chip, a chip per board, and the "?" (no key text, operator 2026-09-24). Painted once per
 * selection.
 *
 * NO SWATCH ON THE MATCH CHIP (operator 2026-09-26: "wrong colour... TBH we don't need a key"). It used to carry a
 * colour dot meant to match the Match line's colour, computed from V.focus/V.lastFocus — but the line itself is
 * coloured by perspectiveFed(d) (this match's own followed side, which falls back to ITS higher seed when nothing is
 * globally followed), so the two could disagree and the dot lied. Simpler to drop it: every board already draws in
 * the same colour scheme as Match (D "ONE COLOUR FOR ALL FOUR BOARDS"), so a swatch here told you nothing anyway.
 *
 * MATCH READS AS THE DEFAULT (same ask): it is what you see with nothing picked (oddsGutter / evalChartSvg already
 * treat V.evalOpen === null exactly like 'm'), so the chip now lights up in that state too, not only once you have
 * explicitly clicked it — the row always shows something lit, and it is Match unless you chose a board.
 */
function evalKey(boards) {
  const legend = boards.map((b, k) => `<button type="button" class="pc-blegend${V.evalOpen === k ? ' on' : ''}" data-k="${k}">Board ${b.board}${(b.series ?? []).some((r) => r.wdl) ? '' : ' (not priced)'}</button>`);
  // IN A STORY the chip lights only when Match is really chosen (tutorial v2, operator 2026-09-26: "Match is showing as
  // selected even if its not, a bit buggy"): with nothing picked the boards are drawn at full strength beside the match,
  // which is not the Match view, and the tutorial's autoclick on Match must visibly change something
  const matchOn = V.evalOpen === 'm' || (V.evalOpen == null && !STORY);
  return `<div class="pc-evalkey"><button type="button" class="pc-blegend pc-matchchip${matchOn ? ' on' : ''}" data-k="m">Match</button>${legend.join('')}</div>`;
}
/** The key row and a host for the drawing, together (the static timeline pages and the tests). */
function evalChart(boards, d) { return `${evalKey(boards)}<div id="pc-evalsvg">${evalChartSvg(boards, d)}</div>`; }
/**
 * THE ODDS BESIDE THE EVAL CHART (operator 2026-09-25, after several passes: "feel free to do a full refactor"). One
 * set of odds, the selection's (a board's, else the match's), drawn two ways at once:
 *   a vertical BAR just right of the plot, on the chart's own 0-100% scale: the followed side's win rising from the
 *   floor in its colour, the opponent's win hanging from the ceiling in theirs, the draw between (light), so it moves
 *   exactly as the two lines at the right edge do;
 *   a title, "Match Odds" / "Board n Odds", and one label per outcome at the middle of its band, the code and the
 *   figure in the team's colour, Draw in ink, pushed apart so they never overlap.
 *   tri = [win, draw, loss] from the followed side, or null (nothing priced yet)
 */
function oddsGutter({ tri, heading, notPriced = false, yOf, h, side, oppFed, colour, oppColour }) {
  const bx = L + plotW + 4, bw = 8, x0 = bx + bw + 7;
  // in a group a story can spotlight (report/story_client.mjs `odds`)
  let g = `<text x="${x0}" y="11" font-size="10" font-weight="700" fill="${MUTED}">${esc(heading)}</text>`;
  if (!tri) return `<g class="pc-oddsg">${g}${notPriced ? `<text x="${x0}" y="30" font-size="11" fill="${MUTED}">not priced yet</text>` : ''}</g>`;
  const [pw, pd, pl] = tri;
  const y0 = yOf(0), y1 = yOf(1), yW = yOf(pw), yL = yOf(1 - pl);
  const seg = (ya, yb, fill, cls = '') => (yb - ya > 0.05 ? `<rect${cls ? ` class="${cls}"` : ''} x="${bx}" y="${ya.toFixed(1)}" width="${bw}" height="${(yb - ya).toFixed(1)}"${fill ? ` fill="${fill}"` : ''}/>` : '');
  g += seg(y1, yL, oppColour) + seg(yL, yW, null, 'pc-drawseg') + seg(yW, y0, colour) +
    `<rect x="${bx}" y="${y1.toFixed(1)}" width="${bw}" height="${(y0 - y1).toFixed(1)}" fill="none" stroke="#9aa4ae" stroke-width="0.8"/>`;
  const pc = (v) => `${Math.round(100 * v)}%`;
  const labs = [[oppFed, pl, 1 - pl / 2, oppColour], ['Draw', pd, pw + pd / 2, null], [side ?? '', pw, pw / 2, colour]]
    .map(([label, v, at, col]) => ({ label, v, col, y: yOf(at) + 4 })).sort((a, b) => a.y - b.y);
  labs[0].y = Math.max(labs[0].y, 26);   // below the title
  for (let q = 1; q < labs.length; q++) if (labs[q].y - labs[q - 1].y < 13) labs[q].y = labs[q - 1].y + 13;
  const over = Math.max(0, labs[labs.length - 1].y - (h - 16));
  for (const l of labs) {
    const y = Math.max(26, l.y - over).toFixed(1);
    g += `<text x="${x0}" y="${y}" font-size="11" fill="${INK}"${l.col ? ` style="fill:${l.col}"` : ''}>${pc(l.v)} <tspan font-weight="700">${esc(l.label)}</tspan></text>`;   // the odds first (operator 2026-09-25)
  }
  return `<g class="pc-oddsg">${g}</g>`;
}

function evalChartSvg(boards, d) {
  const h = 150;
  const feds = d?.match?.feds ?? [];
  const side = perspectiveFed(d);
  const yOf = (p) => 6 + (h - 20) * (1 - clamp(p, 0, 1));
  let g = '';
  for (const f of [0, 0.5, 1]) {   // 0, 50 and 100% only (operator 2026-09-25: no lines at 25 and 75%)
    const y = yOf(f);
    g += `<line x1="${L}" x2="${L + plotW}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/>` +
      `<text x="${L - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${MUTED}">${(100 * f).toFixed(0)}%</text>`;
  }
  // ONE COLOUR FOR ALL FOUR BOARDS (operator 2026-09-24: "we're not trying to differentiate really, only
  // differentiation comes from selecting a board"): the followed team's own colour; selecting a board dims the others
  const colour = ownColour(S.teams.find((x) => x.fed === side)) ?? '#2a78d6';
  // THE BOARDS' DOTTED (LOSS) LINES IN THE OPPONENT'S COLOUR (operator 2026-09-25): a loss for the followed side is the
  // other team winning (grey for a side outside the top-10 seeds). The MATCH pair stays in the theme's ink, both lines.
  const oppColour = matchColours(d)[1 - Math.max(0, feds.indexOf(side))] ?? NEUTRAL_TEAM_COLOUR;
  // THE MATCH ITSELF, A FIFTH AND HEAVIER PAIR (operator 2026-09-25: "Team WDL as a fifth, more important line"):
  // at every column the four boards' W/D/L from the followed side (a finished board = its result, one-hot) are
  // combined into the distribution of the match score, so P(win the match) rises from the floor and P(lose it)
  // hangs from the ceiling exactly as a board's do. Drawn first, under the boards, thicker, never dimmed.
  // THE DRAWN PATHS SIT IN A PAN GROUP (operator 2026-09-25: "the eval bar is STILL jittery"). The drawings are rebuilt
  // twelve times a second, and beside a chart that moves every frame that reads as a stutter. Between rebuilds the
  // group is slid with a transform by exactly the chart's pan (panEvalPlots), which is smooth at frame rate and
  // costs nothing; a nested svg clips it to the plot. `data-t0` / `data-span` remember the window it was drawn for.
  g += `<svg x="${L}" y="0" width="${plotW}" height="${h - 14}" style="overflow:hidden"><g class="pc-pan" data-t0="${V.t0}" data-span="${V.t1 - V.t0}" data-base="${-L}" transform="translate(${-L},0)">`;
  // in the theme's ink (black on the light page, white on the dark; operator 2026-09-25: "the slight bolding isn't
  // clear"), set by CSS on the class, with a matching swatch on the Match chip
  const match = matchSamples(boards, feds, side);
  // THE LINE STYLES (operator 2026-09-26: "Match shown in team colours, but as a thicker, solid, coloured line. Board
  // shown in dashed line in team colours. No longer win=solid lose=dashed, that's old"): the MATCH pair is solid and
  // heavy, the followed team's win in its colour rising from the floor, its loss (the opponent winning) in the
  // opponent's colour hanging from the ceiling; each BOARD's pair is the same two colours, dashed and light.
  if (match.length > 1) {
    const mOp = typeof V.evalOpen === 'number' ? 0.2 : 1;   // a board selected: the match greys out like the boards
    g += `<path class="pc-evalline pc-match" data-k="m" stroke-opacity="${mOp}" d="${stepPts(match.map(([x, pw]) => [x, yOf(pw)]))}" fill="none" stroke="${colour}" stroke-width="3.2" stroke-linejoin="round"/>` +
      `<path class="pc-evalline pc-match" data-k="m" stroke-opacity="${mOp}" d="${stepPts(match.map(([x, , pl]) => [x, yOf(1 - pl)]))}" fill="none" stroke="${oppColour}" stroke-width="3.2" stroke-linejoin="round"/>`;
  }
  boards.forEach((b, k) => {
    // whose result is a WIN for the side we are following on this board
    const iAmWhite = side != null && feds[b.white_team] === side;
    const rows = (b.series ?? []).filter((r) => r.wdl);
    const opts = { endAt: b.result_at };
    const win = holdSamples(rows, (r) => yOf(iAmWhite ? r.wdl[0] : r.wdl[2]), opts);
    // LOSS IS PLOTTED FROM THE TOP DOWN (operator 2026-09-23: "plotting loss upside down, so it reflects our WDL
    // graph"). Win rises from the floor, loss hangs from the ceiling, and the GAP between the two lines is the draw:
    // the same three bands as the stacked bar, read as lines. A board that is drifting to a draw shows the pair
    // closing on each other, which is exactly what it looks like on the bar.
    const loss = holdSamples(rows, (r) => yOf(1 - (iAmWhite ? r.wdl[2] : r.wdl[0])), opts);
    const lit = V.evalOpen == null || V.evalOpen === k;
    if (win.length > 1) g += `<path class="pc-evalline" data-k="${k}" d="${stepPts(win)}" fill="none" stroke="${colour}" stroke-width="1.4" stroke-dasharray="4 3" stroke-opacity="${lit ? 0.9 : 0.2}"/>`;
    if (loss.length > 1) g += `<path class="pc-evalline" data-k="${k}" d="${stepPts(loss)}" fill="none" stroke="${oppColour}" stroke-width="1.4" stroke-dasharray="4 3" stroke-opacity="${lit ? 0.9 : 0.2}"/>`;
  });
  g += '</g></svg>';
  // what the linked hover reads from (applyEvalHover): the boards as drawn, and the scale
  evalHover = { boards, d, side, feds, yOf, h, colour, oppColour };
  // THE NUMBERS, IN THE RIGHT GUTTER (operator 2026-09-25): the match's Lose / Draw / Win at the instant shown, each at
  // the middle of its band (was: on the 75% / 50% / 25% gridlines), labelled by COUNTRY, the selected board's figure in brackets
  const now = match.length ? match[match.length - 1] : null;
  // ONE SET OF ODDS, FOLLOWING THE SELECTION (operator 2026-09-25: "make match a selectable field... only show one set
  // of odds: Match or Board... have the odds follow whichever match/board you select"): a selected board shows its own
  // W/D/L, Match (or nothing selected) shows the match's; drawn by oddsGutter (the bar, the title, the labels).
  const selK = typeof V.evalOpen === 'number' && boards[V.evalOpen] ? V.evalOpen : null;
  let tri = null, heading = 'Match Odds';
  if (selK != null) {
    const sb = boards[selK];
    heading = `Board ${sb.board} Odds`;
    const r = rowAsOf((sb.series ?? []).filter((x) => x.wdl), Math.min(V.t1, sb.result_at ?? Infinity));
    const iAmWhite = side != null && feds[sb.white_team] === side;
    const done = sb.result_at != null && sb.result_at <= V.t1 ? sb.result : null;
    if (done) tri = done === '1/2-1/2' ? [0, 1, 0] : (done === '1-0') === iAmWhite ? [1, 0, 0] : [0, 0, 1];
    else if (r?.wdl) tri = iAmWhite ? r.wdl : [r.wdl[2], r.wdl[1], r.wdl[0]];
  } else if (now) {
    const [, pw, pl] = now;
    tri = [pw, Math.max(0, 1 - pw - pl), pl];
  }
  g += oddsGutter({ tri, heading, notPriced: !tri && selK != null, yOf, h, side, oppFed: feds[1 - Math.max(0, feds.indexOf(side))] ?? '', colour, oppColour });
  if (hasPlayhead()) { const x = pxOf(effT()); if (x >= L && x <= L + plotW) g += `<line class="pc-head" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${h - 14}" stroke="#b03a2e" stroke-width="1.5"/>`; }
  // THE LINKED HOVER (operator 2026-09-26: "same as the main graph, let's add vertical line and show odds in the top
  // left. These two graphs should be interconnected"): a crosshair, a readout at the top left, and a hit surface;
  // filled in by applyEvalHover from the same mouse x the chart's tooltip uses
  // (the readout itself is an HTML box OUTSIDE this svg, #pc-evaltip in paintEvals: this svg is rebuilt every tick of a
  // replay, and a readout inside it was rebuilt with it and jittered; operator 2026-09-26)
  // (and so is the crosshair, #pc-evalcross: a line inside the svg was hidden by every rebuild and re-shown a frame
  // later, which read as a flicker; operator 2026-09-26, "the vertical hover line on Eval still flickers")
  g += `<rect id="pc-evalhit" class="pc-evalhit" x="${L}" y="${yOf(1).toFixed(1)}" width="${plotW}" height="${(yOf(0) - yOf(1)).toFixed(1)}" fill="transparent"/>`;
  return `<svg viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px;display:block"><rect class="pc-evalbg" x="${L}" y="${yOf(1).toFixed(1)}" width="${plotW}" height="${(yOf(0) - yOf(1)).toFixed(1)}" fill="#fafbfc"/>${g}</svg>`;   // exactly 0-100% (it ran a few units above the 100% line, visible on the dark page)
}
let evalHover = null;
/**
 * The eval chart's crosshair and readout at chart x `mx` (null = hide). ONE set of odds, the selection's (operator
 * 2026-09-26: "if they're not selecting match or board, just show match odds, don't show everything"): a selected
 * board's W/D/L at that instant, else the match's, from the followed side, coloured as the lines are.
 */
function applyEvalHover(mx) {
  const cross = $('pc-evalcross'), out = $('pc-evaltip');
  if (!cross || !out) return;
  const t = mx == null ? null : clamp(tOf(mx), S.x0, Math.max(S.x1, S.now));
  const x = t == null ? null : pxOf(t);
  if (x == null || x < L || x > L + plotW || !evalHover) { cross.style.display = 'none'; out.style.display = 'none'; return; }
  const { boards, d, side, feds, colour, oppColour, yOf } = evalHover;
  // the crosshair is an HTML line over the svg, in the svg's own scale, so a rebuild of the svg never blanks it. The
  // scale is read ONCE per svg (and per window width), not on every mouse move: a layout read after the writes above
  // forced a reflow per move and the pointer stuttered (operator 2026-09-26, "selecting the line the pointer is jittery")
  const svg = $('pc-evalsvg')?.querySelector('svg');
  if (svg && (evalScale.svg !== svg || evalScale.w !== innerWidth)) evalScale = { svg, w: innerWidth, k: svg.getBoundingClientRect().width / W };
  const k = svg ? evalScale.k : 1;
  const crossLeft = `${(x * k).toFixed(1)}px`;
  if (cross.style.left !== crossLeft) cross.style.left = crossLeft;
  if (cross.style.display !== 'block') Object.assign(cross.style, { display: 'block', top: `${(yOf(1) * k).toFixed(1)}px`, height: `${((yOf(0) - yOf(1)) * k).toFixed(1)}px` });
  const opp = feds[1 - Math.max(0, feds.indexOf(side))] ?? '';
  const selK = typeof V.evalOpen === 'number' && boards[V.evalOpen] ? V.evalOpen : null;
  let tri = null, label = 'Match';
  if (selK != null) {
    const sb = boards[selK];
    label = `Board ${sb.board}`;
    const done = sb.result_at != null && sb.result_at <= t ? sb.result : null;
    const iAmWhite = side != null && feds[sb.white_team] === side;
    const r = rowAsOf((sb.series ?? []).filter((q) => q.wdl), Math.min(t, sb.result_at ?? Infinity));
    if (done) tri = done === '1/2-1/2' ? [0, 1, 0] : (done === '1-0') === iAmWhite ? [1, 0, 0] : [0, 0, 1];
    else if (r?.wdl) tri = iAmWhite ? r.wdl : [r.wdl[2], r.wdl[1], r.wdl[0]];
  } else {
    const o = d?.boards?.length === 4 ? matchOddsAt(d, resolvedBoards(d, t)) : null;
    if (o) tri = side === feds[1] ? [o.loss, o.draw, o.win] : [o.win, o.draw, o.loss];
  }
  const pc = (v) => `${Math.round(100 * v)}%`;
  // a little vertical box like the forecast's (operator 2026-09-26): the time, then a row per outcome with a swatch.
  // ALL TEAM TEXT IN TEAM COLOUR, same word as the forecast's own hover-over: Draw stays neutral (it is not a team)
  const html = `<b>${esc(hms(t))}</b><div class="pc-meta">${esc(label)}</div>` + (tri
    ? `<div style="color:${colour}">${swatch(colour)}${esc(side ?? '')} <b>${pc(tri[0])}</b></div><div>${swatch('#9aa4ae')}Draw <b>${pc(tri[1])}</b></div><div style="color:${oppColour}">${swatch(oppColour)}${esc(opp)} <b>${pc(tri[2])}</b></div>`
    : '<div class="pc-meta">no odds yet</div>');
  if (out.innerHTML !== html) out.innerHTML = html;   // only a real change is written
  // the plot's top left, in the svg's own scale (the box sits in the wrap beside the svg, so it survives every rebuild)
  const left = `${Math.round((L + 6) * k)}px`, top = `${Math.round((yOf(1) + 6) * k)}px`;
  if (out.style.left !== left) out.style.left = left;
  if (out.style.top !== top) out.style.top = top;
  if (out.style.display !== 'block') out.style.display = 'block';
}
let evalScale = { svg: null, w: 0, k: 1 };

/**
 * Between rebuilds, slide every pan group in the eval drawer by the chart's pan since it was drawn: the plots share
 * the chart's x scale, so a pan is a pure horizontal shift in viewBox units. A group drawn for a different window
 * WIDTH cannot be slid (a zoom), and asks for a rebuild instead. → whether a rebuild is needed
 */
function panEvalPlots() {
  let stale = false;
  for (const g of document.querySelectorAll('#pc-drawer-evals .pc-pan')) {
    const t0 = Number(g.dataset.t0), span = Number(g.dataset.span), base = Number(g.dataset.base);
    if (Math.abs(span - (V.t1 - V.t0)) > 1) { stale = true; continue; }
    const dx = -((V.t0 - t0) / span) * plotW;
    g.setAttribute('transform', `translate(${(base + dx).toFixed(2)},0)`);
  }
  return stale;
}


/**
 * A small plot on the CHART's x scale (operator 2026-09-23: "these should match the horizontal scale"). Used for the
 * three detail panels, so a spike in the clock lines up with the ply that caused it on the chart above.
 *   series [{ label, colour, pts: [[x, v] …], dash }]
 */
/**
 * A "?" beside a title: the explanation opens on hover or keyboard focus (operator 2026-09-24: "put little question
 * marks next to different things"). The Forecast page and a story share it. Text only; the CSS is in prob_css.mjs.
 */
const help = (text) => `<span class="pc-hq" tabindex="0" role="note" aria-label="${esc(text)}">?<span class="pc-hqtip">${esc(text)}</span></span>`;
// exported since 2026-09-26 (D60): a story chapter's `info` button opens HELP.<key> (and HELP.<key>Links) in a popup
export const HELP = {
  // the operator's own words (2026-09-24)
  // the operator's own words (2026-09-25); two spellings fixed: 'Sonnen-berger' -> Sonneborn-Berger, 'Points(MP)' -> 'Points (MP)'
  // (2026-09-25, later: "Official standings." removed and the Rating sentence added, both on his word)
  // the title's "?" is the tournament in very short (operator 2026-09-26: "The Standings ... can explain the tournament
  // in very short - look at About section and simplify heavy"); the About page's rules section, cut to five lines
  standings: '11 rounds, one match per team per round. A match is four games at once; the team with more game points wins it: 2 Match Points (MP) for a win, 1 for a draw. Swiss system: each round pairs teams on the same score, so the leaders meet late. Most MP after round 11 wins the Olympiad; ties go to Sonneborn-Berger (SB), then Game Points (GP).',
  // one "?" per column (operator 2026-09-26); his 2026-09-25 wording kept where it applies
  // his words (2026-09-26): "Ranking based on MP, then SB, then GP" and "206 teams in total."
  rank: 'Ranking based on MP, then SB, then GP',
  team: '206 teams in total.',
  rating: 'The team\'s average FIDE rating: its four highest-rated players, as Chess-Results lists them.',
  mp: '2 Match Points (MP) for a win, 1MP draw. The standings are ranked on these.',
  sb: 'Sonneborn-Berger (SB), the first tiebreaker: roughly the sum of the scores of the teams you beat, so beating strong teams is worth more.',
  gp: 'Game Points (GP), the second tiebreaker: 1 per game won, half per draw, over all boards.',
  stockfish: 'This is the Stockfish pure engine eval. +1 means the engine wins against itself half the time. +2 is "objectively" winning.',
  // the agent's draft, for the operator to rewrite (the on-page <ai placeholder text> tag was removed on his word, 2026-09-25)
  clocks: 'Time remaining on each side’s clock. The time control is 90 minutes for the first 40 moves, then 30 more minutes for the rest of the game, with 30 seconds added after every move. A player whose clock runs out loses.',
  // the operator's own words (2026-09-26, moved here from the tutorial: "Move this from the tutorial, to the WDL Eval
  // info"); the two links are his "(link)" notes. Read through helpHtml, so the links are live.
  // his rewrite of 2026-09-26 (D60), verbatim: three sentences, the "360 boards" sentence dropped with it
  // 2026-09-28 (operator: "the question about the WDL model should be more like the about page"): his /how sentences, no
  // engine named and no recipe. The previous text, his D60 rewrite, named Lc0 "producing WDL ratios based on the position
  // and player strength": that was the recipe, on every tutorial visitor's screen.
  wdl: 'Chess engines evaluate the board. The WDL model forecasts how humans might convert. After every move, it returns win, draw and loss probabilities for the top 48 boards. The model was tested on over 40 different parameters, from engine evaluations, clocks, pressure, sharpness & volatility metrics, player metrics, opening theory, endgame conversion, and more; the parameters which had notable effects were selected for the production model.',
  wdlLinks: [],
  // the heading above it (tutorial v2, operator 2026-09-26: the old chapter's title moves here)
  wdlTitle: 'How does one price a chess game?',
  // the operator's own words (2026-09-26, D60), two slips mended on his "minor wording, grammar changes as you see fit"
  // (tutorial v2): "Monte-Carlo" -> "Monte Carlo", "basis player elo" -> "based on player Elo". Since tutorial v2 it is
  // the "?" beside the Favourites / Contenders / Longshots buttons, on the Forecast page and in the tutorial.
  tournament: 'To estimate a team\'s winning chances, I model the tournament using a Monte Carlo simulation - simulating from latest tournament standings to the end of the tournament. Initially, game odds are estimated based on player Elo (strength) alone - but as the boards evolve, our WDL model feeds us better estimates in real time.',
  tournamentLinks: [],
  tournamentTitle: 'How is the tournament modelled?',
};
/** A "?" whose tip carries links (they stay clickable: the tip takes the pointer while hovered). */
const helpLinks = (text, links, title = null) => `<span class="pc-hq" tabindex="0" role="note" aria-label="${esc(title ? `${title} ${text}` : text)}">?<span class="pc-hqtip pc-hqlinks">${title ? `<b>${esc(title)}</b><br>` : ''}${esc(text)}${links.map(([href, label]) => `<br><a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)} &#8594;</a>`).join('')}</span></span>`;

function miniPlot({ title, series, h = 62, fmt = (v) => String(Math.round(v)), zero = false, fromZero = false, fixed = null, ticks = null, helpText = null, right = null, kind = null, noKey = false }) {
  const vals = series.flatMap((s) => s.pts.map(([, v]) => v));
  // `kind` names the plot for a story's spotlight (report/story_client.mjs `clocks`)
  const open = `<div class="pc-mini"${kind ? ` data-plot="${esc(kind)}"` : ''}>`;
  if (!vals.length) return `${open}<div class="pc-evallabel">${esc(title)}${helpText ? ' ' + help(helpText) : ''} <span class="pc-meta">no data in this window</span></div></div>`;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (zero) { const m = Math.max(Math.abs(lo), Math.abs(hi), 1); lo = -m; hi = m; }
  // SCALED FROM ZERO (operator 2026-09-24, the clocks: "otherwise time disparities are overstated")
  if (fromZero) lo = 0;
  if (hi - lo < 1e-9) { hi = lo + 1; }
  const pad = (hi - lo) * 0.1;
  if (!fromZero) lo -= pad;
  hi += pad;
  // a FIXED axis (operator 2026-09-24, Stockfish: "scale from 0-2"): the range is the meaning, not the data
  if (fixed) { [lo, hi] = fixed; }
  const y = (v) => 4 + (h - 8) * (1 - (clamp(v, lo, hi) - lo) / (hi - lo));
  let g = `<rect class="pc-evalbg" x="${L}" y="0" width="${plotW}" height="${h}" fill="#fafbfc"/>`;
  for (const v of ticks ?? [0, 0.5, 1].map((f) => lo + f * (hi - lo))) {
    g += `<line x1="${L}" x2="${L + plotW}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${GRID}"/>` +
      `<text x="${L - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="${MUTED}">${esc(fmt(v))}</text>`;
  }
  if (zero) g += `<line x1="${L}" x2="${L + plotW}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#9aa4ae" stroke-dasharray="2 2"/>`;
  // the lines in a pan group, slid between rebuilds (see panEvalPlots)
  g += `<svg x="${L}" y="0" width="${plotW}" height="${h}" style="overflow:hidden"><g class="pc-pan" data-t0="${V.t0}" data-span="${V.t1 - V.t0}" data-base="${-L}" transform="translate(${-L},0)">`;
  for (const s of series) {
    const d = stepPts(s.pts.map(([x, v]) => [x, y(v)]));
    // a series with a class takes its colour from the CSS (light and dark), not from an attribute. `opacity`
    // (experimental, 2026-09-26: several boards' lines overlaid in one plot) lets overlapping lines read as a band —
    // deeper where boards agree, thin and spread where they don't — rather than an opaque tangle.
    if (d) g += `<path${s.cls ? ` class="${s.cls}"` : ''} d="${d}" fill="none" stroke="${s.colour}" stroke-width="1.4"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${s.opacity != null ? ` stroke-opacity="${s.opacity}"` : ''}/>`;
  }
  g += '</g></svg>';
  // THE VALUE AT THE INSTANT SHOWN, in the right gutter beside where its line ends (operator 2026-09-25: "show the
  // clock time in team colour to the right of the clock graph", "show stockfish rating to the right of the graph").
  // `right` = [{ v, text, colour }]; two labels closer than a line apart are pushed apart, the order kept.
  if (right?.length) {
    const labs = right.filter((r) => r.v != null).map((r) => ({ ...r, y: y(r.v) + 4 })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 12) labs[i].y = labs[i - 1].y + 12;
    const over = labs.length ? Math.max(0, labs[labs.length - 1].y - (h - 1)) : 0;
    for (const l of labs) g += `<text x="${L + plotW + 8}" y="${Math.max(10, l.y - over).toFixed(1)}" font-size="11" font-weight="700" fill="${l.colour}"${l.cls ? ` class="${l.cls}"` : ''} style="font-variant-numeric:tabular-nums">${esc(l.text)}</text>`;
  }
  if (hasPlayhead()) { const x = pxOf(effT()); if (x >= L && x <= L + plotW) g += `<line class="pc-head" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${h}" stroke="#b03a2e" stroke-width="1.5"/>`; }
  // `noKey` (matchDetail): a per-board legend of 8+12 entries would be its own clutter — the title already says
  // what the colours mean ("team colour" / "every board").
  const key = noKey ? '' : series.map((s) => `<span class="pc-key"><span class="pc-sw${s.cls ? ' ' + s.cls + '-sw' : ''}" style="background:${s.colour}"></span>${esc(s.label)}</span>`).join('');
  return `${open}<div class="pc-evallabel">${esc(title)}${helpText ? ' ' + help(helpText) : ''} ${key}</div>
<svg viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px;display:block">${g}</svg></div>`;
}

/**
 * The detail for one board, on the chart's own x scale so a spike lines up with the ply that caused it.
 *
 * Trimmed to what is NOT already on screen (operator 2026-09-23). The position is in the games drawer, the model's
 * own price IS the chart this panel hangs off, and the per-ply numbers are on the cards above: repeating any of them
 * here just made the panel long. What is left is the two things nothing else plots - the clocks, and the engine.
 */
/** The value a held series stands at on its right end (the instant shown), or null. */
const lastV = (pts) => (pts?.length ? pts[pts.length - 1][1] : null);
/** Seconds as the game cards print a clock: 1:05:09, or 37:31 under an hour. */
function clockHms(s) {
  if (s == null) return '';
  const x = Math.max(0, Math.round(s)), h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), sec = x % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(sec).padStart(2, '0')}`;
}
/** Stockfish in pawns from the followed side, as the engine gives it (+1.25, -0.40); a mate reads M. */
function sfText(row, sign) {
  if (!row || row.sfc == null) return '';
  const v = sign * row.sfc;
  if (Math.abs(v) >= 9000) return v > 0 ? '+M' : '-M';
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v / 100).toFixed(2)}`;
}
/** Axis tick text shared by evalDetail and matchDetail: whole minutes remaining, and pawns to a whole number. */
const clk = (s) => `${Math.floor(Math.max(0, s) / 60)}m`;
const pawnsTick = (v) => `${v > 0 ? '+' : ''}${(v / 100).toFixed(0)}`;

function evalDetail(b, d = null, k = null) {
  if (!b) return '';
  const rows = b.series ?? [];
  const opts = { endAt: b.result_at };
  const nm = (s) => String(s ?? '').split(',')[0];
  // THE CLOCKS BY TEAM, IN THE TEAMS' COLOURS (operator 2026-09-24: "don't show White/Black. Show team name, and use
  // team colour for the plot"), and scaled from zero. A side outside the top-10 seeds has no colour of its own and
  // takes a neutral one.
  const names = d?.match?.teams ?? [], fedsAll = d?.match?.feds ?? [], colours = matchColours(d);
  const wi = b.white_team ?? 0, bi = 1 - wi;
  // the key uses the three-letter codes (operator 2026-09-25)
  const wName = fedsAll[wi] ?? names[wi] ?? 'White', bName = fedsAll[bi] ?? names[bi] ?? 'Black';
  const wCol = colours[wi] ?? NEUTRAL_TEAM_COLOUR, bCol = colours[bi] ?? NEUTRAL_TEAM_COLOUR;
  const cw = holdSamples(rows.filter((r) => r.cw != null), (r) => r.cw, opts);
  const cb = holdSamples(rows.filter((r) => r.cb != null), (r) => r.cb, opts);
  // STOCKFISH, BACK AS THE OBJECTIVE MEASURE (operator 2026-09-24), from the followed team's side: the sign flips
  // when that team has Black, so "up" is good for them here as it is on the chart above. Pawns, on a FIXED -2..+2
  // axis ("scale from 0-2": +1 is a half-point edge between engines, +2 is objectively winning; beyond that is
  // pinned to the edge). The line's colour is the theme's ink, set in CSS, so it shows on the dark page too.
  const side = perspectiveFed(d), feds = d?.match?.feds ?? [];
  const sign = side != null && feds[bi] === side ? -1 : 1;
  const sf = holdSamples(rows.filter((r) => r.sfc != null), (r) => clamp(sign * r.sfc, -200, 200), opts);
  const sideName = side != null ? names[feds.indexOf(side)] ?? side : (names[0] ?? 'the first team');

  return `<div class="pc-evaldetail"${k != null ? ` data-k="${k}"` : ''}>
<div class="pc-evalhead"><span class="pc-meta">Board ${b.board} · ${esc(nm(b.white))} v ${esc(nm(b.black))}</span></div>
${miniPlot({ title: 'Clocks, time remaining', kind: 'clocks', h: 62, fmt: clk, fixed: [0, 7200], ticks: [0, 1800, 3600, 5400, 7200], helpText: HELP.clocks, series: [
    { label: wName, colour: wCol, pts: cw },
    { label: bName, colour: bCol, pts: cb },
  ], right: [
    { v: lastV(cw), text: clockHms(lastV(cw)), colour: wCol },
    { v: lastV(cb), text: clockHms(lastV(cb)), colour: bCol },
  ] })}
${miniPlot({ kind: 'sf', title: `Stockfish, pawns, ${sideName} perspective${rows.some((r) => r.sfr) ? ' (replay re-analysis)' : ''}`, h: 62, zero: true, fixed: [-200, 200], ticks: [-200, -100, 0, 100, 200], fmt: pawnsTick, helpText: HELP.stockfish, series: [
    { label: 'Stockfish', colour: INK, cls: 'pc-sfline', pts: sf },
  ], right: [
    // the value itself, not the pinned-at-the-edge one: the axis stops at ±2, the number does not
    { v: lastV(sf), text: sfText(rowAsOf(rows.filter((r) => r.sfc != null), Math.min(V.t1, b.result_at ?? Infinity)), sign), colour: INK, cls: 'pc-sfval' },
  ] })}
</div>`;
}

/**
 * EXPERIMENTAL (operator 2026-09-26: "plot all the clocks on one graph without it looking awful. Same with SF. Let's
 * test it, maybe we revert."). The Match view (no board picked) used to show no clocks/Stockfish at all — you had to
 * pick a board first. This overlays every board's pair on one chart instead: clocks in TEAM colour (not per board,
 * since the point is the team's overall time situation, not telling the four boards apart) and Stockfish in ink, all
 * thin and translucent so overlapping lines read as a band — deeper where boards agree, spread where they don't — and
 * a board that finished just stops, rather than fighting for one already-crowded line's space. If this reads as a
 * tangle rather than a band, it's the first thing to revert (drop this function, restore the `!sel` early-return in
 * paintEvals below it used to have).
 */
function matchDetail(boards, d, k) {
  const feds = d?.match?.feds ?? [], colours = matchColours(d), side = perspectiveFed(d);
  const clockSeries = [], sfSeries = [];
  let anySfr = false;
  for (const b of boards) {
    const rows = b.series ?? [], opts = { endAt: b.result_at };
    const wi = b.white_team ?? 0, bi = 1 - wi;
    const wCol = colours[wi] ?? NEUTRAL_TEAM_COLOUR, bCol = colours[bi] ?? NEUTRAL_TEAM_COLOUR;
    const cw = holdSamples(rows.filter((r) => r.cw != null), (r) => r.cw, opts);
    const cb = holdSamples(rows.filter((r) => r.cb != null), (r) => r.cb, opts);
    if (cw.length > 1) clockSeries.push({ label: `Board ${b.board} · White`, colour: wCol, pts: cw, opacity: 0.6 });
    if (cb.length > 1) clockSeries.push({ label: `Board ${b.board} · Black`, colour: bCol, pts: cb, opacity: 0.6 });
    const sign = side != null && feds[bi] === side ? -1 : 1;
    if (rows.some((r) => r.sfr)) anySfr = true;
    const sf = holdSamples(rows.filter((r) => r.sfc != null), (r) => clamp(sign * r.sfc, -200, 200), opts);
    if (sf.length > 1) sfSeries.push({ label: `Board ${b.board}`, colour: INK, cls: 'pc-sfline', pts: sf, opacity: 0.55 });
  }
  return `<div class="pc-evaldetail"${k != null ? ` data-k="${k}"` : ''}>
<div class="pc-evalhead"><span class="pc-meta">All four boards</span></div>
${miniPlot({ title: 'Clocks, time remaining, every board, team colour', kind: 'clocks', h: 62, fmt: clk, fixed: [0, 7200], ticks: [0, 1800, 3600, 5400, 7200], helpText: HELP.clocks, noKey: true, series: clockSeries })}
${miniPlot({ kind: 'sf', title: `Stockfish, pawns, every board, followed side${anySfr ? ' (replay re-analysis)' : ''}`, h: 62, zero: true, fixed: [-200, 200], ticks: [-200, -100, 0, 100, 200], fmt: pawnsTick, helpText: HELP.stockfish, noKey: true, series: sfSeries })}
</div>`;
}

/* ── live refresh ───────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * The page is pushed at over Server-Sent Events whenever the loop publishes or the market moves. A full payload is
 * half a megabyte, so a push fetches only `since=` the last point we hold, and the market (which needs coverage
 * reasoning the client does not have) is refreshed on a slower clock.
 */
function setBadge(cls, txt) {
  const b = document.getElementById('live-badge');
  if (b) { b.className = 'live-badge ' + cls; b.textContent = txt; }
}


async function refresh({ full = false } = {}) {
  if (!S) return;
  const withMarket = full || Date.now() - lastMarketFetch > 30e3;
  const u = full ? `${API}/series${SERIES_Q ? '?' + SERIES_Q : ''}` : `${API}/series?since=${Math.round(S.T[S.n - 1] ?? 0)}${withMarket ? '&market=1' : ''}${SERIES_Q ? '&' + SERIES_Q : ''}`;
  try {
    const raw = await (await fetch(u)).json();
    if (raw.error) throw new Error(raw.error);
    if (withMarket) lastMarketFetch = Date.now();
    // "following" = the viewport is sitting at the live edge, so it should keep up; a user who panned away is left alone
    // the live edge is the later of the model's last point and "now", which a market push also moves (applyTops)
    const edge = () => Math.max(S.T[S.n - 1] ?? 0, S.now ?? 0);
    const following = V.mode === 'live' && !V.pan.active && V.t1 >= edge() - 5 * 60e3;
    const w = V.t1 - V.t0, pushedNow = S.now;
    S = full ? decode(raw) : appendDelta(S, raw);
    if (!(S.now >= pushedNow)) S.now = pushedNow;   // never step "now" back behind a market push already shown
    if (following) { const e = edge(); setView(e - w, e); }
    if (V.pan.playing) renderFast(); else render();
    if (S.ended) setBadge('', 'final'); else setBadge('on', 'live · ' + hms(Date.now()));
  } catch (e) { setBadge('warn', 'refresh failed — retrying'); }
}

/**
 * The server pushes `model` when the loop publishes and `market` when a best bid/ask moves. Both are coalesced into
 * one delta fetch: a busy book fires several times a second and the page must not chase it.
 */
function connect() {
  if (!window.EventSource) { setInterval(() => refresh(), 15000); setBadge('warn', 'polling every 15 s'); return; }
  const nudge = (ms) => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => refresh(), ms); };
  const es = new EventSource('/events');
  es.onopen = () => { streamOpen = true; if (S?.ended) setBadge('', 'final'); else setBadge('on', 'live'); };
  es.onerror = () => { streamOpen = false; setBadge('warn', 'reconnecting…'); };
  es.addEventListener('market', (ev) => { try { applyTops(JSON.parse(ev.data).tops); } catch { /* an old server sends no tops */ } });
  es.addEventListener('model', () => nudge(800));
  es.addEventListener('market', () => nudge(3000));
  es.addEventListener('clock', () => nudge(500));
}

/* ── boot ───────────────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * THE VIEW FROM A LINK (operator 2026-09-27, the tutorial's "See the full Forecast": "the exact Tutorial forecast state
 * is replicated in the forecast"): `?view=<t0>,<t1>` (ms), `tiers=fav,mid,long` (the ones drawn), `y=delta`, `pm=1`
 * (Toggle PM mid), `pin0=` / `pin1=` (a locked slider edge, ms); `team=` is read above. Anything malformed is ignored,
 * and setView keeps the window inside the data, so a hand-edited link can do no more than a drag could.
 */
function applyViewParams() {
  let q; try { q = new URLSearchParams(location.search); } catch { return; }
  const ms = (k) => { const v = Number(q.get(k)); return q.has(k) && Number.isFinite(v) ? v : null; };
  const view = String(q.get('view') ?? '').split(',').map(Number);
  if (view.length === 2 && view.every(Number.isFinite) && view[1] > view[0]) setView(view[0], view[1]);
  if (q.has('tiers')) { const on = new Set(String(q.get('tiers')).split(',')); for (const k of Object.keys(V.tiers)) V.tiers[k] = on.has(k); }
  if (q.get('y') === 'delta') V.y = 'delta';
  if (q.get('pm') === '1') V.show = 'both';
  const lo = S.x0, hi = Math.max(S.x1, S.now);
  const p0 = ms('pin0'), p1 = ms('pin1');
  if (p0 != null && p0 >= lo && p0 <= hi) V.pin0 = p0;
  if (p1 != null && p1 >= lo && p1 <= hi) V.pin1 = p1;
}
async function boot() {
  root = $('prob');
  if (!root) return;
  root.innerHTML = '<p class="pc-meta">loading the series…</p>';
  // a story page says where its data is and how far the first chapter reveals it (D53)
  API = root.dataset.api || '/api';
  STORY = root.dataset.story || null;
  EMBED = STORY && ['chart', 'match'].includes(root.dataset.embed) ? root.dataset.embed : null;
  try {
    const qs = [STORY && root.dataset.until ? 'until=' + encodeURIComponent(root.dataset.until) : '', STORY ? '' : SERIES_Q].filter(Boolean).join('&');
    const raw = await (await fetch(`${API}/series${qs ? '?' + qs : ''}`)).json();
    if (raw.error) throw new Error(raw.error);
    S = decode(raw);
  } catch (e) {
    root.innerHTML = `<p class="pc-meta">could not load /api/series: ${esc(e.message ?? e)}</p>`;
    return;
  }
  if (!S.n) { root.innerHTML = '<p class="pc-meta">no model observations on disk yet.</p>'; return; }
  lastMarketFetch = Date.now();
  // ?team= survives a reload and a shared link
  const want = new URLSearchParams(location.search).get('team');
  if (want) { const t = S.teams.find((x) => x.fed === want); if (t) V.focus = t.id; }
  installDrag();   // ONCE: see the note on DRAG
  // a phone turned sideways, a window resized across NARROW: lay out again (only when the geometry really changes)
  window.addEventListener('resize', () => { if (root && S && layout(root.clientWidth)) render(); });
  // open on the whole tournament (the brief's default), which is also the one view that needs no explanation
  setView(S.x0, Math.max(S.x1, S.now));
  if (!STORY || EMBED) applyViewParams();
  if (EMBED) {
    V.pan.active = true;
    V.drawers = { games: EMBED === 'match', evals: EMBED === 'match', standings: false };
    render();
    return;
  }
  if (STORY) {
    // no live plumbing: the director (report/story_client.mjs) takes over once the chart is up
    V.pan.active = true;
    render();
    document.dispatchEvent(new CustomEvent('prob:ready', { detail: { story: STORY } }));
    return;
  }
  render();
  connect();
  setInterval(() => { if (V.mode === 'live') refresh(); }, 30000); // a belt for a dropped SSE connection
}

/**
 * The seam a story's director drives (D53). Everything here already exists for the page's own controls; this only
 * names it. State-setting calls re-render, so the director never touches the DOM the chart owns.
 */
export const director = {
  get S() { return S; },
  V,
  hooks,
  setView: (a, b) => setView(a, b),
  render: () => render(),
  renderFast: () => renderFast(),
  /** Follow a team by federation (null = none). Renders. */
  focusFed(fed) { const t = fed == null ? null : S?.teams.find((x) => x.fed === fed); V.focus = t ? t.id : null; if (t) V.lastFocus = t.id; render(); },
  /** Open the playback controls with the window's right edge at `right`, and play from there. */
  startReplay: (right) => startReplay(right),
  play() { V.pan.dir = 1; playPan(); render(); },
  pause() { V.pan.playing = false; render(); },
  /** Append a `since=` delta (a story reveals its next chapter this way). */
  append(raw) { S = appendDelta(S, raw); return S; },
  /** Replace the series outright (a story going BACK to an earlier gate un-reveals this way). The viewport is re-clamped on the next setView. */
  replace(raw) { S = decode(raw); setView(V.t0, V.t1); return S; },
  panEnd: () => panEnd(),
  effT: () => effT(),
  drawerT: () => drawerT(),
  roundAt: (t) => roundAt(S, t),
  teamColour,
  groups: () => groups(),   // the tiers at the moment shown (a story spotlights a tier's lines)
  SPEEDS,                   // the page's speeds, for a story's own speed chips
  isLog: () => yLog,        // whether the axis is logarithmic right now
  /** A team's model P(win) at `t` (NaN when it has none). */
  modelAt: (id, t) => { const a = S?.vals.get(id); const i = S ? idxAt(S, t) : -1; return a && i >= 0 ? a[i] : NaN; },
  /** Its Polymarket mid at `t`, or null (the quote standing then). */
  midAt: (id, t) => { const bk = bookAt(id, t); return bk ? (bk.ask + bk.bid) / 2 : null; },
  /** The match the drawers show (the /api/match payload), or null before it has loaded. */
  match: () => drawerCache.data ?? null,
};

// In a browser this is the entry point. In Node (tools/prob_selftest.mjs) there is no document, the module simply
// loads, and the tests drive the pure half through `__test` below.
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
}

/**
 * The seam the tests use. Everything here is pure or state-setting: no test touches the DOM, and no browser path
 * goes through `setState`. Exported from the same file the browser loads, so a test cannot drift from what ships.
 */
export const __test = {
  decode, appendDelta, idxAt, niceMax, xTicks, pathFor, groups, visible, effT, drawerT, roundAt, setView, fitY,
  renderChart, renderOverview, statusBar, roundBar, toolbar, replayBar, drawerBar, goLive,
  advancePan, panTo, startReplay, act, teamColour, matchColours, TEAM_COLOURS,
  pxOf, tOf, pyOf, yTicks, yDp, midAt, bookAt, pct1, hms, dmy,
  segsFor, bookStale, ensureBook, getBook: () => book, renderDrawer, applyTops, liveTail, gameCard, posAsOf, setStreamOpen(v) { streamOpen = v; },
  setStory(id) { STORY = id; API = id ? `/api/story/${id}` : '/api'; },   // story mode (D53), for the tests
  getApi: () => API,
  setBook(v) { book = v; },   // the fine /api/book copy, so the tests can stand in for a fetch
  DRAG,
  V,
  setState(series, view = {}) { S = series; Object.assign(V, view); },
  getState: () => S,
  reset() {
    S = null;
    book = { id: null, t0: 0, t1: 0, segs: null };   // the fetched copy must not leak between tests
    bookCache.clear();
    bookPending = false;
    Object.assign(V, {
      t0: 0, t1: 0, ov0: null, ov1: null, pin0: null, pin1: null, mode: 'live', asOfT: null,
      pan: { active: false, playing: false, speed: DEFAULT_SPEED, lastReal: 0, dir: 1 },
      focus: null, lastFocus: null, hoverTeam: null, pickMode: false,
      tiers: { fav: true, mid: true, long: false }, show: 'model', y: 'level', drawers: { games: true, evals: true, standings: false }, evalOpen: null, wheelZoom: true,
      tiles: ['evals', 'games', 'standings'], standingsMore: 0,
      story: { cap: null, clock: null, anchorT0: null, stripLock: false, dragLock: false, perspective: null },
    });
  },
  manualView,
  moveTileUp, tileButtons, drawerHead, STANDINGS_STEP,
  // a getter: the geometry is the CURRENT layout's (a phone's differs; story_client places its hands with it)
  get constants() { return { W, H, L, R, T, B, plotW, plotH, SPEEDS, DEFAULT_SPEED, TIER_FAV, TIER_LONG, TIER_HOLD_MS, LOG_LADDER, MIN_SPAN_MS }; },
  layout,
};
