/* report/story_client.mjs — the director of a story page, /tutorial/<id> (D53, tutorial v2 D61). T0, zero deps, no build.
 *
 * The chart, the drawers, the auto-pan and every control are report/prob_client.mjs's: this file tells them what to do
 * through the `director` seam that module exports, and listens through its `hooks`. What it adds is the narration box
 * beside the chart and the idea of a CHAPTER: reveal the pinned series up to the chapter's gate (the same append the
 * live page does for a delta), move the camera, set the tiles, play, and stop at the gate. Inside a chapter a CUE CHAIN
 * runs in order: the tutorial CLICKS a control (a ghost arrow and a ripple), SPOTLIGHTS something with a note, or puts
 * a HAND where the reader should click. When the chain is done the chapter's question shows and its buttons go green.
 *
 * THE GATE IS THE LIVE EDGE. The series in the browser ends at the current gate, so the page's own rules keep the
 * reader inside it: the pan stops there, a drag clamps there, the strip ends there.
 *
 * THE VOCABULARY (VOCAB below) is the one list of what a config may name: targets, conditions, clicks, locks, hidden
 * plots. The server's validator (report/story_data.mjs) imports it from here, so the two cannot drift apart.
 *
 * NOTHING A READER CAN CLICK IS REPLACED PER FRAME (the D48 point-17 trap): the controls are rebuilt only when the
 * phase or the chapter changes, never from the per-frame hook.
 *
 * No keyboard controls (operator 2026-09-27: "remove all keyboard controls"): the reader uses the buttons.
 */
import { director, hooks, __test as chart } from './prob_client.mjs';   // `chart`: the pure x scale and constants, for the hands

const BROWSER = typeof document !== 'undefined';   // the server imports this module for VOCAB only
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the vocabulary ────────────────────────────────────────────────────────────────────────────────────────── */
const FED = '[A-Z0-9]{2,4}';
const COLS = '(?:Ranking|Team|Rating|MP|SB|GP)';
/**
 * Each entry: `re` = the name as the config writes it; the browser half (`sel`, `test`, `effect`) is only ever called
 * in the browser, with `x` = the live page (see X below). `shape` = how a spotlight's rectangle is drawn from the
 * matched elements (partRect). `toggle` = a click that takes `to: false`.
 */
export const VOCAB = {
  // what a spotlight may light (parts joined with "+"), where a hand may point, where an autoclick lands
  targets: [
    { re: /^board:([1-4])$/, sel: (m) => `#pc-cardbody > :nth-child(${m[1]})` },                     // one board card
    { re: /^board:selected$/, sel: (m, x) => (typeof x.V.evalOpen === 'number' ? `#pc-cardbody > :nth-child(${x.V.evalOpen + 1})` : null) },   // the card of the open board detail
    { re: /^boards$/, sel: () => '#pc-cardbody' },                                                    // the four cards, without the tile's head
    { re: /^(games|evals|standings)$/, sel: (m) => `#pc-drawer-${m[1]} .pc-drawerbox` },            // a whole tile
    { re: /^button:(games|evals|standings|pm|tier:(?:fav|mid|long)|y:(?:level|delta))$/, sel: (m) => `.pc-tools [data-act="${m[1]}"]` },
    { re: /^chip:m$/, sel: () => '.pc-evalkey .pc-matchchip' },                                       // the Match chip
    { re: /^pin:left$/, sel: () => '#pc-h0' },                                                        // the slider's left handle
    { re: /^chart$/, sel: () => '#pc-svg' },
    { re: /^clock$/, sel: () => '.pc-status' },
    { re: /^yaxis$/, sel: () => '#pc-hit', shape: 'yaxis' },                                       // the chart's probability axis, the plot's full height                                                     // the Replay date and time above the chart
    { re: /^xaxis$/, sel: () => '#pc-hit', shape: 'xaxis' },                                       // the chart's time axis: the plot's width, the labels' height
    // the right ~38% of the plot at full height: a FIXED light for a note read while the round plays (the end labels
    // restack every frame, so a light fitted to them moved)
    { re: /^plot:right$/, sel: () => '#pc-hit', shape: 'plotRight' },
    // the followed team across the whole plot: its line, its market band and book lines, its labels
    { re: /^focus:range$/, sel: (m, x) => (x.V.focus == null ? null : `#pc-svg .pc-line[data-team="${x.V.focus}"], #pc-svg .pc-band, #pc-svg .pc-bookline, .pc-end[data-team="${x.V.focus}"], .pc-endbook`), shape: 'range' },
    { re: /^odds:wide$/, sel: () => '#pc-drawer-evals .pc-oddsg', shape: 'oddsWide' },               // the odds gutter and 30% of the eval plot
    { re: /^tier:(fav|mid|long)$/, sel: (m, x) => { const ids = (x.groups()?.[m[1]] ?? []).map((t) => `.pc-end[data-team="${t.id}"]`); return ids.length ? ids.join(', ') : null; }, shape: 'endLabels' },
    { re: new RegExp(`^team:(${FED})$`), sel: (m, x) => { const id = x.teamId(m[1]); return id != null ? `.pc-end[data-team="${id}"]` : null; }, shape: 'endLabels' },
    { re: /^tiers$/, sel: () => '.pc-tools > .pc-group:first-child' },                              // Favourites / Contenders / Longshots and its "?"
    { re: /^help:tournament$/, sel: () => '.pc-tools .pc-tourhelp .pc-hq' },
    { re: /^help:wdl$/, sel: () => '#pc-drawer-evals .pc-drawerhead > b, #pc-drawer-evals .pc-drawerhead > .pc-hq' },
    { re: /^head:standings$/, sel: () => '#pc-drawer-standings .pc-drawerhead > b' },
    { re: new RegExp(`^columns:(${COLS}(?:,${COLS})*)$`), sel: (m) => m[1].split(',').map((c) => `#pc-drawer-standings th[data-col="${c}"]`).join(', ') },   // headings only, not the rows
    // on the graph itself, for a HAND: a team's line (the fingertip on it), the empty space under the lowest line
    { re: new RegExp(`^line:(${FED})$`), sel: (m, x) => { const id = x.teamId(m[1]); return id != null ? `#pc-svg path.pc-line[data-team="${id}"]` : null; } },
    { re: /^chart:below$/, sel: () => '#pc-hit' },
  ],
  // conditions: a spot's or a hand's `until`, a story trigger's `on`
  conditions: [
    { re: /^open:(games|evals|standings)$/, test: (m, x) => !!x.V.drawers[m[1]] },
    { re: /^focus:any$/, test: (m, x) => x.V.focus != null },
    { re: /^focus:none$/, test: (m, x) => x.V.focus == null },
    // a team is followed that is NOT the one whose games the drawers showed when the note appeared (operator 2026-09-27,
    // 3 of 8: "Select a different team to see their games."); the baseline is taken as the cue starts (startCue)
    { re: /^focus:other$/, test: (m, x) => x.V.focus != null && x.V.focus !== x.focusBase() },
    { re: new RegExp(`^focus:(${FED}(?:,${FED})*)$`), test: (m, x) => m[1].split(',').includes(x.fed()) },
    { re: /^detail:any$/, test: (m, x) => typeof x.V.evalOpen === 'number' },   // a board's detail is open (the Match chip is 'm')
    { re: /^detail:none$/, test: (m, x) => typeof x.V.evalOpen !== 'number' },
    { re: /^detail:([1-4])$/, test: (m, x) => x.V.evalOpen === Number(m[1]) - 1 },
    { re: /^tier:(fav|mid|long)$/, test: (m, x) => !!x.V.tiers[m[1]] },
    { re: /^y:(level|delta)$/, test: (m, x) => (x.V.y === 'delta') === (m[1] === 'delta') },
    { re: /^pm:on$/, test: (m, x) => x.V.show !== 'model' },
    { re: /^chain:done$/, test: (m, x) => x.chainOver() },
    { re: /^at:(.+)$/, ok: (m) => Number.isFinite(Date.parse(m[1])), test: (m, x) => x.clock() >= Date.parse(m[1]) },   // the story clock has reached it
  ],
  // what the tutorial may click for the reader; `effect` → the state change, or null when it would change nothing
  clicks: [
    { re: /^button:(games|evals|standings)$/, toggle: true, effect: (m, x, to) => (!!x.V.drawers[m[1]] === to ? null : () => { x.V.drawers[m[1]] = to; }) },
    { re: /^button:tier:(fav|mid|long)$/, toggle: true, effect: (m, x, to) => (!!x.V.tiers[m[1]] === to ? null : () => { x.V.tiers[m[1]] = to; }) },
    { re: /^button:y:(level|delta)$/, effect: (m, x) => ((x.V.y === 'delta') === (m[1] === 'delta') ? null : () => { x.V.y = m[1]; }) },
    { re: /^button:pm$/, effect: (m, x) => (x.V.show !== 'model' ? null : () => { x.V.show = 'both'; }) },
    { re: /^chip:m$/, effect: (m, x) => (x.V.evalOpen === 'm' ? null : () => { x.V.evalOpen = 'm'; }) },
    { re: new RegExp(`^team:(${FED})$`), effect: (m, x) => (x.fed() === m[1] ? null : () => x.focusFed(m[1])) },
    { re: /^field$/, effect: (m, x) => (x.V.focus == null ? null : () => x.focusFed(null)) },   // click the empty chart: follow nobody
    // a RIGHT-click on the slider's left handle pins that edge (operator 2026-09-26: "animate right-clicking the slider to lock")
    { re: /^pin:left$/, right: true, effect: (m, x) => (x.V.pin0 != null ? null : () => { x.V.pin0 = x.V.t0; }) },
  ],
  // a chapter's `lock`: greyed and dead while it is on, and switched OFF on entry
  lockable: ['tier:fav', 'tier:mid', 'tier:long', 'y:level', 'y:delta', 'games', 'evals', 'standings', 'strip', 'drag', 'pm'],
  // the story's `hide`: Evaluation-tile plots the tutorial leaves out ("no clock or stockfish shown for the Tutorial")
  hide: ['clocks', 'sf'],
  // what the tutorial may DRAG for the reader: a slider handle, to an instant (operator 2026-09-27: "when zooming out, show
  // the mouse dragging the slider")
  // `chart` = the forecast graph itself, panned like a reader's drag (drag_to: an instant for its LEFT edge, or "now":
  // back to the front, the right edge at the story clock)
  drags: [{ re: /^handle:(left|right)$/ }, { re: /^chart$/, now: true }],
  // words filled in when a note shows, from the team the reader picked (operator 2026-09-27: "Whoever they click, we can
  // see our model prices [Team Name], [higher/lower]"): {{team}}, {{team:vs}} (higher / lower than Polymarket at the
  // story clock), {{others}} (the other Favourites), {{opponent}} (the team's opponent in this round)
  tokens: ['team', 'team:vs', 'others', 'opponent'],
};
/** The vocabulary entry a name matches, with its match: [entry, m], or null. */
export function vocabFind(list, v) {
  for (const e of list) { const m = e.re.exec(String(v ?? '')); if (m && (!e.ok || e.ok(m))) return [e, m]; }
  return null;
}

/* ── the live page, as the vocabulary sees it ──────────────────────────────────────────────────────────────── */
const fedFollowed = () => director.S?.teams.find((t) => t.id === director.V.focus)?.fed ?? null;
const X = {
  get V() { return director.V; },
  fed: fedFollowed,
  teamId: (fed) => director.S?.teams.find((t) => t.fed === fed)?.id ?? null,
  groups: () => director.groups?.(),
  chainOver: () => chainDone || !(CH[k]?.cues ?? []).length,
  clock: () => storyClock(),
  focusFed: (fed) => director.focusFed(fed),
  focusBase: () => focusBase,
};
let focusBase = null;   // the drawers' team when a cue waiting on focus:other started
const selectorFor = (target) => { const f = vocabFind(VOCAB.targets, target); return f ? f[0].sel(f[1], X) : null; };
const condMet = (u) => { const f = vocabFind(VOCAB.conditions, u); return f ? f[0].test(f[1], X) : false; };
/**
 * THE WORDS FILLED IN WHEN A NOTE SHOWS (VOCAB.tokens). "The team" is the one the reader follows, else the one they last
 * followed (a chapter's question shows after they have gone back to the whole field), else the story's perspective team.
 */
const SHORT_NAME = { USA: 'the USA' };   // "prices the USA higher", "the odds of the USA beating Germany"
const teamName = (id) => { const t = director.S?.teams.find((x) => x.id === id); return t ? SHORT_NAME[t.fed] ?? t.name : null; };
const chosenTeam = () => director.V.focus ?? director.V.lastFocus ?? X.teamId(director.V.story.perspective);
const TOKENS = {
  team: () => teamName(chosenTeam()) ?? 'the team',
  // the model against the Polymarket mid at the story clock: "prices India higher than Polymarket does" (the comparison
  // word carries its own "than" / "as", so "the same as Polymarket does" reads too)
  'team:vs': () => {
    const id = chosenTeam(), t = storyClock(), m = director.modelAt(id, t), k = director.midAt(id, t);
    if (!Number.isFinite(m) || k == null) return 'differently from how';
    return m > k + 0.0005 ? 'higher than' : m < k - 0.0005 ? 'lower than' : 'the same as';
  },
  // the other Favourites on the chart now: "What about India and Uzbekistan?"
  others: () => {
    const id = chosenTeam(), names = (director.groups?.()?.fav ?? []).filter((t) => t.id !== id).map((t) => teamName(t.id)).filter(Boolean);
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'the others';
  },
  // the chosen team's opponent in the match the drawers show
  opponent: () => {
    const d = director.match(), feds = d?.match?.feds ?? [], fed = director.S?.teams.find((t) => t.id === chosenTeam())?.fed;
    const other = feds.find((f) => f !== fed);
    return (other && teamName(X.teamId(other))) ?? 'their opponent';
  },
};

/* ── prose ─────────────────────────────────────────────────────────────────────────────────────────────────── */
// Local time, no zone (fleet dashboard style): a {{ISO}} token becomes the READER's clock, so a note and the axis agree
const two = (n) => String(n).padStart(2, '0');
const hm = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const hms = (t) => `${hm(t)}:${two(new Date(t).getSeconds())}`;
const prose = (line) => esc(line)
  .replace(/\{\{(team|team:vs|others|opponent)\}\}/g, (m, name) => esc(TOKENS[name]()))
  .replace(/\{\{([^}|]+)(?:\|(s))?\}\}/g, (m, iso, sec) => { const t = Date.parse(iso.trim()); return Number.isFinite(t) ? (sec ? hms(t) : hm(t)) : m; })
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  // a same-site link, [text](/path), opened beside the story so the tutorial is not lost; never //elsewhere
  .replace(/\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/\n/g, '<br>');
// a line starting ❓ is the chapter's QUESTION, set apart, its team names in their chart colours
const para = (line) => (/^\s*❓/u.test(String(line)) ? `<p class="st-q">${teamInk(prose(line))}</p>` : `<p>${prose(line)}</p>`);
/**
 * TEAM NAMES IN THEIR COLOURS in the questions (operator 2026-09-26: "Who is China (in purple) up against?"), matched AS
 * WRITTEN, capitals and all (2026-09-27: "team colouring only for capitalisation"): "USA" and "India" are teams, "and",
 * "nor" or "arm" in a sentence are not (AND, NOR, ARM are federation codes). Text inside tags is left alone.
 */
let teamRe = null; const teamCol = new Map();
function teamInk(html) {
  if (!teamRe) {
    const S = director.S; if (!S?.teams?.length) return html;
    for (const t of S.teams) { const c = director.teamColour(t); for (const n of [t.fed, t.name]) teamCol.set(String(n), c); }
    const alt = [...teamCol.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    teamRe = new RegExp(`\\b(${alt.join('|')})\\b`, 'g');
  }
  return html.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(teamRe, (m) => `<span class="st-team" style="color:${teamCol.get(m)}">${m}</span>`))).join('');
}
// the board page's worked example, offered before a reader leaves the tutorial for a game (operator 2026-09-24)
const CASE_STUDY = { href: '/game/f2hUGYqU?round=QPxrBgKF&replay=1&ply=0', label: 'Ding v Keymer, Round 6' };

/* ── state ─────────────────────────────────────────────────────────────────────────────────────────────────── */
let API = '', CH = [], k = -1, phase = 'idle', built = false, unlocked = 0;
// phase: idle (booting) · moving (entering a chapter) · ready · playing · paused · ended · error (a fetch failed)
let NOTES = [];            // the story's board notes: a label beside one board's title, its explanation on hover
let STORY_TRIGGERS = [];   // watched in every chapter, each fired once per visit (the board-chip and Standings notes)
let chainDone = false;     // the chapter's cue chain has run to its end: its question shows, its buttons go green
let cueTimers = [], hands = new Map(), pausedView = null, ffOn = false;
let ffEnded = false;       // the chapter reached its end fast-forwarding: the next one starts by itself (see autoNext)
let cue = { list: [], i: -1, active: null };   // the running cue chain
let entry = 0;             // bumped by every chapter entry: an older entry still awaiting a fetch or a camera move stops
let loadFailed = null;     // { i, opts } of the entry whose data could not be fetched: Try again re-runs it
const fired = new Set();   // story triggers already fired this visit

if (BROWSER) {
  document.addEventListener('prob:ready', () => { boot().catch((e) => fail(e)); });
  // for the checks (tools/page_check.mjs --eval, tools/story_walk.mjs): where the director is, read-only
  window.__story = () => ({ k, phase, cue: cue.i, active: cue.active, timers: cueTimers.length, hands: [...hands.keys()], spot: spot.on ? spot.target : null, queued: spotQueue.map((s) => s.spot),
    fired: [...fired], chainDone, clicking: !!clickBusy, view: [director.V.t0, director.V.t1], clock: director.V.story.clock, cap: director.V.story.cap, playing: !!director.V.pan.playing,
    locks: { strip: !!director.V.story.stripLock, drag: !!director.V.story.dragLock, wheel: !!director.V.wheelZoom }, error: !!loadFailed });
  window.addEventListener('scroll', () => { if (hands.size) applyMarks(); }, { passive: true });
  setInterval(() => { if (built) checkTriggers(); }, 300);   // a static chapter renders nothing, so its triggers are polled
}

function fail(e) {
  const host = $('story');
  if (host) host.innerHTML = `<div class="st-panel"><p class="pc-meta">the tutorial could not be loaded: ${esc(e?.message ?? e)}</p></div>`;
  console.warn('story:', e);
}

/** GET a JSON endpoint of the story API, three tries (a phone on a train drops requests). */
async function getJson(url) {
  let last = null;
  for (const wait of [0, 700, 2000]) {
    if (wait) await sleep(wait);
    try { const j = await (await fetch(url)).json(); if (j?.error) throw new Error(j.error); return j; } catch (e) { last = e; }
  }
  throw last;
}

async function boot() {
  const root = $('prob'), host = $('story');
  if (!root || !host) return;
  API = root.dataset.api;
  const cfg = await getJson(`${API}/chapters`);
  CH = cfg.chapters ?? [];
  if (!CH.length) throw new Error('no chapters');
  hooks.afterRender = onRender;
  hooks.onEnd = () => sync(true);
  director.V.wheelZoom = false;   // "really disorienting" in a story (operator 2026-09-25); a chapter may turn it on
  // the story-level fields (the payload's own, or chapter 0's copy from a dashboard started before they existed)
  const st = CH[0]?.story ?? {};
  STORY_TRIGGERS = cfg.triggers ?? st.triggers ?? [];
  // BOARD NOTES (operator 2026-09-27, back: "why isn't this board moving?" on IND v NED board 1, hover for the answer)
  NOTES = cfg.boardNotes ?? st.boardNotes ?? [];
  hooks.boardNote = ({ feds = [], board, t }) => {
    const i = NOTES.findIndex((n) => n.board === board && n.match.every((f) => feds.includes(f)) && (n.until == null || t == null || t < n.until));
    return i < 0 ? '' : ` <span class="st-bnote" data-bnote="${i}" tabindex="0">${esc(NOTES[i].label)}<span class="pc-hqtip">${prose(NOTES[i].text)}</span></span>`;
  };
  director.V.story.perspective = cfg.perspective ?? st.perspective ?? null;
  const hide = new Set(cfg.hide ?? st.hide ?? []);
  document.body.classList.toggle('st-hide-clocks', hide.has('clocks'));
  document.body.classList.toggle('st-hide-sf', hide.has('sf'));
  buildPanel(host);
  // THE PHONE'S BOTTOM STRIP covers the foot of the page: pad the page by its height, kept in step as it grows and shrinks
  const pad = () => { document.body.style.paddingBottom = getComputedStyle(host).position === 'fixed' ? `${host.offsetHeight + 8}px` : ''; };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(pad).observe(host);
  window.addEventListener('resize', pad);
  pad();
  wireBoards();
  const h = /^#c(\d+)$/.exec(location.hash);
  await enter(h ? Math.max(0, Math.min(CH.length - 1, Number(h[1]))) : 0, { play: false });
}

/* ── chapters ──────────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * Reveal the series up to `gate`: the live page's own delta append, capped at the gate. Going BACK to an earlier gate
 * replaces the series, so nothing past it stays in the browser. A reply that lands after a newer chapter entry has
 * started is thrown away (`live()` false): it belongs to a chapter the reader has already left.
 */
async function reveal(gate, live) {
  const S = director.S;
  const last = S.T[S.n - 1] ?? 0;
  if (S.now > gate + 1000 || last > gate + 1000) {
    const raw = await getJson(`${API}/series?until=${Math.round(gate)}`);
    if (live()) director.replace(raw);
    return;
  }
  if (gate <= last && S.now >= gate) return;
  const raw = await getJson(`${API}/series?since=${Math.round(last)}&until=${Math.round(gate)}&market=1`);
  if (live()) director.append(raw);
}

/** The width a chapter is meant to be seen at: its own `view`, else the last chapter before it that set one. */
function intendedWidth(i) {
  for (let j = i; j >= 0; j--) {
    const v = CH[j].view;
    if (v?.width_ms) return v.width_ms;
    if (v?.t0 != null) return v.t1 - v.t0;
  }
  return director.V.t1 - director.V.t0;
}
/**
 * The camera a chapter asks for, as [t0, t1]: its `view`, else where the previous chapter's gate left the story at the
 * intended width; with `anchor_left` the left edge is that instant instead (the window widens as the chapter plays).
 */
function target(ch, i) {
  if (ch.view?.t0 != null) return [ch.view.t0, Math.min(ch.view.t1, ch.gate)];
  const right = Math.min(ch.view?.right ?? CH[i - 1]?.gate ?? director.V.t1, ch.gate);
  if (ch.anchor_left != null && ch.anchor_left < right) return [ch.anchor_left, right];
  return [right - intendedWidth(i), right];
}

/**
 * Slide the viewport to [a, b] over `ms` through the same renderFast a drag uses. `ease` "inout" settles; "in" starts
 * slowly and accelerates (operator 2026-09-26: "Zoom in slower, accelerating"). A move cut short by a newer one
 * resolves at once, so whoever awaited it can see it has been superseded.
 */
let tween = null;
function moveCamera(a, b, ms, { ease: kind = 'inout' } = {}) {
  cancelTween();
  const V = director.V, s0 = V.t0, s1 = V.t1;
  if (!(ms > 0) || (Math.abs(a - s0) < 1000 && Math.abs(b - s1) < 1000)) { director.setView(a, b); director.render(); return Promise.resolve(); }
  return new Promise((done) => {
    const t0 = performance.now();
    const ease = kind === 'in' ? (p) => p * p * p : (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / ms), f = ease(p);
      director.setView(s0 + (a - s0) * f, s1 + (b - s1) * f);
      if (p < 1) { director.renderFast(); tween.raf = requestAnimationFrame(step); } else { tween = null; director.render(); done(); }
    };
    tween = { raf: requestAnimationFrame(step), done };
  });
}
function cancelTween() { if (tween) { cancelAnimationFrame(tween.raf); const d = tween.done; tween = null; d(); } }

/**
 * Enter chapter i. Every entry takes a new number, and after each wait (the data, the camera) an entry that is no
 * longer the newest stops: clicking the last dot and then the first one quickly used to leave the first chapter showing
 * the last one's camera, data and notes (review 2026-09-27). A fetch that fails three times shows Try again.
 */
async function enter(i, opts = {}) {
  const ch = CH[i]; if (!ch) return;
  const my = ++entry, live = () => my === entry;
  k = i; unlocked = Math.max(unlocked, i);
  cancelTween(); clearCues(); closePopup(); loadFailed = null;
  const V = director.V;
  // THE FIRST CHAPTER IS A FRESH START (operator 2026-09-26: "reset everything the user could have configured")
  if (i === 0) {
    Object.assign(V, { focus: null, lastFocus: null, evalOpen: null, y: 'level', standingsMore: 0 });
    V.pan.speed = 30;
    fired.clear(); unlocked = 0;
  }
  V.pan.playing = false; V.story.clock = null; pausedView = null; ffOn = false; ffEnded = false;
  if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  phase = 'moving'; paint();
  try { await reveal(ch.gate, live); } catch (e) {
    if (!live()) return;
    console.warn('story: chapter data could not be fetched', e);
    loadFailed = { i, opts }; phase = 'error'; paint();
    return;
  }
  if (!live()) return;
  if (ch.tiers) Object.assign(V.tiers, ch.tiers);
  // A LOCKED CONTROL IS SWITCHED OFF on entry (operator 2026-09-26): Back into a chapter that locks Contenders must not
  // leave them drawn from a later chapter, nor the Change view on
  for (const l of ch.lock) {
    let m;
    if ((m = /^tier:(mid|long)$/.exec(l))) V.tiers[m[1]] = false;
    else if (l === 'y:delta') V.y = 'level';
    else if (l === 'pm') V.show = 'model';
    else if (l === 'games' || l === 'evals' || l === 'standings') V.drawers[l] = false;
  }
  // `focus: "keep"` keeps exactly what the reader selected, possibly nothing ("we should never autoselect a team")
  const fed = ch.focus === 'keep' ? fedFollowed() : (ch.focus ?? null);
  if (ch.drawers) Object.assign(V.drawers, ch.drawers);   // a chapter changes only the tiles it names
  V.wheelZoom = ch.wheel === true;
  if (ch.speed) V.pan.speed = ch.speed;
  V.story.anchorT0 = ch.anchor_left ?? null;
  // both pins are cleared and a `pin_left` chapter's own is set once its camera has landed (a pin set before the move
  // would hold the left edge still and kill the zoom); `anchor_left` widens without pinning (operator 2026-09-27: "i'm
  // not sure why we pinned the slider to 10am")
  V.pin0 = null; V.pin1 = null;
  if (fed !== fedFollowed()) director.focusFed(fed);
  const [a, b] = target(ch, i);
  const play = opts.play ?? ch.play;
  // a playing chapter's future is not scrollable: the cap sits at its start until the pan moves it on
  V.story.cap = ch.play ? b : null;
  // the cues are armed as the camera STARTS moving (a chapter that does not play runs its cues from entry); a chapter
  // entered stopped (a dot, Back) arms them when Play is pressed
  if (play || !ch.play) armCues(ch, ch.tween_ms ?? 900);
  await moveCamera(a, b, ch.tween_ms ?? 900, { ease: ch.ease ?? 'inout' });
  if (!live()) return;
  if (ch.pin_left) { V.pin0 = V.t0; director.render(); }
  if (play) startPlaying(ch, b, { arm: false }); else phase = 'ready';
  paint();
  try { history.replaceState(null, '', `#c${i}`); } catch { /* fine */ }
}
function startPlaying(ch, right = null, { arm = true } = {}) {
  // a chapter entered stopped has no story clock yet: it starts where the window is, so the cap and anchor_left hold
  if (right == null && director.V.story.clock == null) right = director.V.t1;
  if (right != null) director.startReplay(right); else director.play();
  phase = 'playing';
  if (arm) armCues(ch, 0);
}

/** The story's clock: the replay's own clock while a chapter plays (D60), else the window's right edge. */
const storyClock = () => director.V.story.clock ?? director.V.t1;
/** Has the story clock reached the chapter's gate (the end of the revealed data)? */
const atGate = () => storyClock() >= director.panEnd() - 1000;

/** Derive the phase from the page's own state; repaint the controls only when it changed. */
function sync(force = false) {
  if (phase === 'moving' || phase === 'idle' || phase === 'error') return;
  const V = director.V;
  // READY holds until the reader acts (a chapter that has not started is not "ended" for sitting at its gate)
  const p = V.pan.playing ? 'playing' : phase === 'ready' && !force ? 'ready' : atGate() ? 'ended' : 'paused';
  if (p === phase) return;
  if (p === 'paused') pausedView = [V.t0, V.t1];   // Resume goes back here first
  // the cue chain is NOT cut at the gate: a chapter's notes may outlast its round
  if (p === 'ended') { if (ffOn) ffEnded = true; restoreSpeed(); }
  phase = p; paint();
  autoNext();
}
/**
 * FAST FORWARD RUNS ON INTO THE NEXT CHAPTER (operator 2026-09-27: "If I fast forward, don't make me click Continue when
 * I reach the next step; autoplay instead"): a chapter that ENDED fast-forwarding enters the next one, playing, as soon
 * as its own steps are done (a note still waiting for Next is read first). SEAMLESS (same day: "it shows the continue
 * button as green then clicks itself"; then "it now stutters when you fast forward"): no pause at the end (the 2.5 s beat
 * that let the question show read as a stall), and until then the buttons stay the fast-forward ones (Pause, Skip to
 * next), never Continue; Pause here stays on the finished chapter instead.
 */
const AUTO_NEXT_MS = 0;   // the next tick: out of the render that noticed the end, at once to the eye
let autoTimer = null;
function autoNext() {
  if (!ffEnded || autoTimer || phase !== 'ended' || !X.chainOver() || k >= CH.length - 1) return;
  const at = k, my = entry;
  autoTimer = setTimeout(() => { autoTimer = null; if (k === at && entry === my && phase === 'ended' && ffEnded) enter(k + 1); }, AUTO_NEXT_MS);
}
/** Pause while a fast-forwarded chapter is about to run on: stay here, with the ordinary Continue. */
function holdHere() { ffEnded = false; if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } paint(); }
function onRender() {
  sync();
  // NO SCROLLING INTO THE CHAPTER'S FUTURE: the cap IS the story clock while it plays, lifted once the chapter has ended
  const V = director.V;
  if (phase === 'playing') V.story.cap = V.story.clock ?? Math.max(V.story.cap ?? 0, V.t1);
  else if (phase === 'ended') V.story.cap = null;
  checkCues();
  checkTriggers();
  applyMarks();
}

/**
 * Fast forward (operator 2026-09-25): the chapter plays on at 600x to its gate, where the speed goes back to the
 * chapter's own. Already fast-forwarding, the same button reads Skip to next.
 */
function fastForward() {
  if (phase === 'moving' || phase === 'ended' || phase === 'error') return;
  ffOn = true;
  director.V.pan.speed = 600;
  if (!director.V.pan.playing) { director.play(); phase = 'playing'; } else director.render();
  paint();
}
function restoreSpeed() {
  if (!ffOn) return;
  ffOn = false;
  director.V.pan.speed = CH[k]?.speed ?? 30;
  director.render();
}
/** Resume: back to where the view was when the reader paused, then play on (operator 2026-09-24). */
async function resume() {
  const view = pausedView; pausedView = null;
  const my = entry;
  phase = 'moving'; paint();
  if (view) await moveCamera(view[0], view[1], 700);
  if (my !== entry) return;
  director.play();
  phase = 'playing'; paint();
}
function primary() {
  const ch = CH[k];
  if (phase === 'moving') return;
  if (phase === 'error') return retry();
  if (phase === 'ended') { if (k < CH.length - 1) enter(k + 1); return; }
  if (phase === 'playing') { director.pause(); return; }   // → sync → paused
  if (phase === 'paused') return resume();
  // ready: a static chapter's button leads on; a playing chapter's starts it
  if (!ch.play) { if (k < CH.length - 1) enter(k + 1); return; }
  startPlaying(ch); paint();
}
function retry() { if (loadFailed) enter(loadFailed.i, loadFailed.opts); }

/* ── the spotlight: everything dims but the target, and a note beside it ─────────────────────────────────── */
/**
 * THE SPOTLIGHT (operator 2026-09-26: "dim everything except the current target ... an animation of say 1 second"):
 * an svg mask with a hole per lit area (a target may be several areas joined with "+"); the holes close in on their
 * targets and follow them every frame (the drawers repaint under a replay, the page scrolls), and the note sits at the
 * light's bottom-right with its button ("train the user to look rightwards"). The dimming takes no pointer events, so
 * the reader can still click what is lit, or anything else. The narration box stays above the dimming.
 */
const spot = { on: false, onDone: null, until: null, target: null, raf: null, last: null, root: null, bubble: null };
/**
 * THE QUEUE: spotlights come from the cue chain and from story triggers, and may be asked for while one is lit; each
 * waits its turn, and for its target to be on the page (at most 15 s: a target that never comes, because the reader
 * closed its tile, is dropped rather than blocking the rest).
 */
let spotQueue = [], spotPump = null;
function enqueueSpot(item) { spotQueue.push({ ...item, since: performance.now() }); pumpSpots(); }
function pumpSpots() {
  if (spotPump) { clearTimeout(spotPump); spotPump = null; }
  if (spot.on || !spotQueue.length) return;
  const it = spotQueue[0];
  if (!spotEls(it.spot).length) {
    if (performance.now() - it.since > 15000) { spotQueue.shift(); it.onDone?.(); return pumpSpots(); }   // dropped, not read
    spotPump = setTimeout(pumpSpots, 250);
    return;
  }
  spotQueue.shift();
  showSpot(it);
}
const partsOf = (target) => String(target ?? '').split('+').filter(Boolean);
function spotEls(target) { return partsOf(target).flatMap((p) => { const sel = selectorFor(p); return sel ? [...document.querySelectorAll(sel)] : []; }); }
/** One padded rectangle per part that is on screen, in the parts' order. */
function spotRects(target) { return partsOf(target).map(partRect).filter(Boolean); }
/** One part's rectangle, shaped and padded; null when nothing of it is on screen. */
function partRect(target) {
  const f = vocabFind(VOCAB.targets, target);
  const sel = f ? f[0].sel(f[1], X) : null;
  const els = sel ? [...document.querySelectorAll(sel)] : [];
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const el of els) {
    const q = el.getBoundingClientRect();
    if (!(q.width > 0 && q.height > 0)) continue;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  }
  if (!Number.isFinite(l)) return null;
  let pad = 8;
  const shape = f[0].shape;
  const svg = () => $('pc-svg')?.getBoundingClientRect(), hit = () => $('pc-hit')?.getBoundingClientRect();
  if (shape === 'endLabels') {   // the end labels and the last ~30% of the plot to their left
    const s = svg(); if (s) l = Math.max(s.left, l - 0.3 * s.width);
    pad = 22;
  } else if (shape === 'plotRight') {
    const h = hit(), s = svg(); if (!h || !s) return null;
    return { left: h.left + h.width * 0.62 - 10, top: s.top - 4, width: s.right - (h.left + h.width * 0.62) + 20, height: s.height + 8 };
  } else if (shape === 'range') {   // across the whole plot, clamped to its height
    const h = hit();
    if (h) { l = h.left; t = Math.max(t, h.top); b = Math.min(b, h.bottom); if (!(b > t)) { t = h.top; b = h.bottom; } }
    pad = 12;
  } else if (shape === 'yaxis') {   // left of the plot, the axis labels, the plot's full height
    const h = hit(), s = svg(); if (!h || !s) return null;
    return { left: s.left, top: h.top - 10, width: h.left - s.left + 6, height: h.height + 20 };
  } else if (shape === 'xaxis') {   // under the plot, from its left edge to the end labels, as tall as the axis labels
    const h = hit(), s = svg(); if (!h || !s) return null;
    return { left: h.left - 10, top: h.bottom + 2, width: s.right - h.left + 10, height: s.bottom - h.bottom + 2 };
  } else if (shape === 'oddsWide') {   // the gutter and the last 30% of the eval plot beside it
    const s = document.querySelector('#pc-evalsvg > svg')?.getBoundingClientRect();
    if (s) l = Math.max(s.left, l - 0.3 * s.width);
    pad = 14;
  }
  return { left: l - pad, top: t - pad, width: r - l + 2 * pad, height: b - t + 2 * pad };
}
const union = (rs) => {
  const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
  return { left: l, top: t, width: Math.max(...rs.map((q) => q.left + q.width)) - l, height: Math.max(...rs.map((q) => q.top + q.height)) - t };
};
/** `{ spot, text, button, until, onDone }`: light the target, show the note; `onDone` runs when it ends. */
function showSpot(c) {
  hideSpot(false);
  const root = document.createElement('div');
  root.id = 'st-spot'; root.className = 'st-spot';
  // NOT LITERALLY #fff / #000: report/theme.mjs recolours svg elements carrying exactly those fills for dark mode, which
  // inverted this mask (the "spotlight in dark mode appears inverted" bug); #fefefe / #010101 are the same mask keys
  root.innerHTML = `<svg class="st-dim" width="100%" height="100%"><defs><mask id="st-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fefefe"/></mask></defs><rect class="st-dimrect" width="100%" height="100%" mask="url(#st-mask)"/></svg><div class="st-hole"></div>`;
  // the note is a BODY child at z 32, above the dimming (30), which covers the narration box too: a fixed layer is its own
  // stacking context, so a note inside it could never be drawn above it
  const bubble = document.createElement('div');
  bubble.className = 'st-bubble';
  bubble.innerHTML = `<p>${prose(c.text ?? '')}</p><div class="st-nav"><button type="button" class="st-btn primary" data-act="spot-ok">${esc(c.button ?? 'Dismiss')}</button></div>`;
  bubble.querySelector('[data-act="spot-ok"]').addEventListener('click', (ev) => { ev.preventDefault(); dismissSpot(); });
  document.body.appendChild(root);
  document.body.appendChild(bubble);
  Object.assign(spot, { on: true, onDone: c.onDone ?? null, until: c.until ?? null, target: c.spot, root, bubble, last: null });
  // frame 1: the hole is the whole viewport (nothing dimmed); frame 2: it closes in on the target, transitioned
  Object.assign(root.querySelector('.st-hole').style, { left: '0px', top: '0px', width: `${innerWidth}px`, height: `${innerHeight}px` });
  scrollToFirst(c.spot);
  requestAnimationFrame(() => requestAnimationFrame(() => { root.classList.add('on'); bubble.classList.add('on'); trackSpot(); }));
}
function scrollToFirst(target) { bringIntoView(spotEls(target)[0]); }
/** The bottom of the page a reader can see: the top of the narration strip on a phone (it is fixed over the page), else the window's. */
function viewBottom() {
  const s = $('story');
  return s && getComputedStyle(s).position === 'fixed' ? s.getBoundingClientRect().top : innerHeight;
}
/** Scroll `el` to the middle of what the reader can see, when any of it is out of view. → whether it scrolled */
function bringIntoView(el) {
  if (!el) return false;
  const q = el.getBoundingClientRect(), bottom = viewBottom();
  if (q.top >= 0 && q.bottom <= bottom) return false;
  window.scrollBy({ top: q.top + q.height / 2 - bottom / 2, behavior: 'smooth' });
  return true;
}
/** Every frame: the target's rectangles → the holes and the note. Only a real change is written (a write retargets the transition). */
function trackSpot() {
  if (!spot.on) return;
  if (spot.until && condMet(spot.until)) return dismissSpot();   // the reader has done the thing the note waits for
  const rects = spotRects(spot.target);
  if (rects.length) {
    const rect = union(rects), mask = spot.root.querySelector('#st-mask');
    let holes = [...mask.querySelectorAll('.st-holerect')];
    while (holes.length < rects.length) {
      const h = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      for (const [a, v] of Object.entries({ class: 'st-holerect', fill: '#010101', rx: '6', x: '0', y: '0', width: String(innerWidth), height: String(innerHeight) })) h.setAttribute(a, v);
      mask.appendChild(h); holes.push(h);
    }
    while (holes.length > rects.length) holes.pop().remove();
    rects.forEach((r, i) => { for (const [a, v] of Object.entries({ x: r.left.toFixed(1), y: r.top.toFixed(1), width: r.width.toFixed(1), height: r.height.toFixed(1) })) if (holes[i].getAttribute(a) !== v) holes[i].setAttribute(a, v); });
    const L = spot.last;
    if (!L || Math.abs(L.left - rect.left) > 0.5 || Math.abs(L.top - rect.top) > 0.5 || Math.abs(L.width - rect.width) > 0.5 || Math.abs(L.height - rect.height) > 0.5) {
      Object.assign(spot.root.querySelector('.st-hole').style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      placeBubble(rect);
      spot.last = rect;
    }
    spot.root.classList.remove('lost');
  } else spot.root.classList.add('lost');   // the target has gone (a tile closed): the note stays, the dimming lifts
  spot.raf = requestAnimationFrame(trackSpot);
}
/** The note at the light's bottom-right (above it when there is no room), never over the narration box, never off screen. */
function placeBubble(rect) {
  const bubble = spot.bubble, bw = bubble.offsetWidth || 300, bh = bubble.offsetHeight || 80;
  const side = document.querySelector('#story.st-side')?.getBoundingClientRect();
  const hits = (l, t) => side && side.width > 0 && l < side.right && l + bw > side.left && t < side.bottom && t + bh > side.top;
  let left = Math.max(8, Math.min(rect.left + rect.width - bw, innerWidth - bw - 8));
  let top = rect.top + rect.height + 10;
  if (top + bh > viewBottom() - 8) top = Math.max(8, rect.top - bh - 10);
  // off the narration box: to its left on a wide screen, above it when it is the phone's bottom strip
  if (hits(left, top)) { if (side.left - bw - 8 >= 8) left = side.left - bw - 8; else top = Math.max(8, side.top - bh - 10); }
  Object.assign(bubble.style, { left: `${left}px`, top: `${top}px` });
}
/**
 * The note's button (or its `until` coming true): whoever asked is told FIRST, so a chain whose next note follows at
 * once (after_s 0) has queued it; the light then MOVES to it rather than opening out and closing in again.
 */
function dismissSpot() {
  const done = spot.onDone;
  spot.onDone = null;
  done?.();
  const next = spotQueue[0];
  if (spot.on && next && spotEls(next.spot).length) { spotQueue.shift(); morphSpot(next); return; }
  hideSpot(true);
  spotPump = setTimeout(pumpSpots, 400);
}
/** Retarget the lit spotlight in place: the holes and the note slide to the new target, the words change. */
function morphSpot(c) {
  Object.assign(spot, { target: c.spot, onDone: c.onDone ?? null, until: c.until ?? null, last: null });
  spot.bubble.querySelector('p').innerHTML = prose(c.text ?? '');
  spot.bubble.querySelector('[data-act="spot-ok"]').textContent = c.button ?? 'Dismiss';
  scrollToFirst(c.spot);
}
function hideSpot(animate) {
  if (spot.raf) cancelAnimationFrame(spot.raf);
  const root = spot.root, bubble = spot.bubble;
  Object.assign(spot, { on: false, onDone: null, until: null, target: null, raf: null, last: null, root: null, bubble: null });
  if (!root) return;
  if (!animate) { root.remove(); bubble?.remove(); return; }
  root.id = '';   // the fading light is no longer THE spotlight: the next may appear before this one is gone
  root.classList.remove('on'); root.classList.add('off'); bubble?.classList.remove('on'); bubble?.classList.add('off');
  Object.assign(root.querySelector('.st-hole').style, { left: '0px', top: '0px', width: `${innerWidth}px`, height: `${innerHeight}px` });
  for (const h of root.querySelectorAll('.st-holerect')) for (const [a, v] of Object.entries({ x: '0', y: '0', width: String(innerWidth), height: String(innerHeight) })) h.setAttribute(a, v);   // the light opens back out
  setTimeout(() => { root.remove(); bubble?.remove(); }, 1000);
}

/* ── marks: the locks, the lit box, the hands ──────────────────────────────────────────────────────────────── */
/** Per render, and IDEMPOTENT: a class or attribute is written only where it differs, so no animation restarts. */
function applyMarks() {
  const ch = CH[k];
  const lock = new Set(ch?.lock ?? []);
  for (const b of document.querySelectorAll('.pc-tools [data-act]')) { const on = lock.has(b.dataset.act); if (b.disabled !== on) b.disabled = on; b.classList.toggle('st-locked', on); }
  const V = director.V;
  V.story.stripLock = lock.has('strip');
  V.story.dragLock = lock.has('drag');
  const ov = $('pc-ov');
  if (ov && ov.classList.contains('st-locked') !== V.story.stripLock) ov.classList.toggle('st-locked', V.story.stripLock);
  $('story')?.querySelector('.st-panel')?.classList.toggle('lit', phase === 'ready' || phase === 'paused' || phase === 'ended');
  const want = [];
  for (const t of hands.keys()) { const sel = selectorFor(t); if (sel) for (const el of document.querySelectorAll(sel)) want.push([el, t]); }
  paintHands(want);
}
/**
 * HANDS (operator 2026-09-26: "a hand = you do this, the arrow = I'm doing it for you"): a bobbing hand drawn in its
 * own fixed layer, never touching the target, so the target keeps its size and stays clickable. On a line it points AT
 * the line; under the lowest line it sits in the empty space; on anything else it sits under it. Reused between
 * renders (only its position is written), so the bob never restarts.
 */
let handEls = [];
function paintHands(want) {
  let layer = $('st-pointers');
  if (!want.length) { layer?.remove(); handEls = []; return; }
  if (!layer) { layer = document.createElement('div'); layer.id = 'st-pointers'; document.body.appendChild(layer); handEls = []; }
  const list = want.slice(0, 8);
  while (handEls.length < list.length) { const p = document.createElement('div'); p.className = 'st-ptr tap'; p.textContent = '\u{1F446}'; layer.appendChild(p); handEls.push(p); }
  while (handEls.length > list.length) handEls.pop().remove();
  list.forEach(([el, target], i) => {
    const p = handEls[i], r = el.getBoundingClientRect(), at = handPoint(target, el);
    const left = `${Math.round((at ? at.x : r.left + r.width / 2) - 11)}px`, top = `${Math.round(at ? at.y + 2 : r.bottom + 2)}px`;
    if (p.style.left !== left) p.style.left = left;
    if (p.style.top !== top) p.style.top = top;
  });
}
/** The y of a step path (absolute M/L/H/V) at path x: the last vertex at or before x. */
function pathYAt(d, x) {
  const tok = String(d).match(/[MLHVZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let cmd = null, cx = 0, cy = 0, y = null, i = 0;
  while (i < tok.length) {
    const t = tok[i];
    if (/^[MLHVZ]$/i.test(t)) { cmd = t.toUpperCase(); i++; continue; }
    if (cmd === 'M' || cmd === 'L') { cx = Number(tok[i]); cy = Number(tok[i + 1]); i += 2; }
    else if (cmd === 'H') { cx = Number(tok[i]); i++; }
    else if (cmd === 'V') { cy = Number(tok[i]); i++; }
    else { i++; continue; }
    if (y == null) y = cy;
    if (cx <= x) y = cy; else break;
  }
  return y;
}
/**
 * Where a hand on the GRAPH points, in screen pixels, or null for an ordinary target (the hand goes under it). At the
 * cue's `hand_at` instant when it has one (operator 2026-09-26: "put it to the right at like 9.30pm 18/09"), else 60%
 * of the way across; `line:<FED>` on that line, `chart:below` in the empty space under the lowest line.
 */
function handPoint(target, el) {
  const line = /^line:/.test(target), below = target === 'chart:below';
  if (!line && !below) return null;
  const hit = $('pc-hit')?.getBoundingClientRect(), svg = $('pc-svg')?.getBoundingClientRect();
  if (!hit || !(hit.width > 0)) return null;
  const atT = hands.get(target);
  const sx = atT != null && svg ? Math.max(hit.left + 4, Math.min(hit.right - 4, svg.left + chart.pxOf(atT) * (svg.width / chart.constants.W))) : hit.left + hit.width * 0.6;
  const yOn = (path) => {
    const ctm = path.getScreenCTM(); if (!ctm) return null;
    const local = new DOMPoint(sx, 0).matrixTransform(ctm.inverse());
    const y = pathYAt(path.getAttribute('d'), local.x);
    return y == null ? null : new DOMPoint(local.x, y).matrixTransform(ctm).y;
  };
  if (line) { const y = yOn(el); return y == null ? null : { x: sx, y }; }
  const ys = [...document.querySelectorAll('#pc-svg path.pc-line')].map(yOn).filter((y) => y != null && y > hit.top && y < hit.bottom);
  const low = ys.length ? Math.max(...ys) : hit.top;
  return { x: sx, y: (low + hit.bottom) / 2 - 14 };
}

/* ── the cue chain ─────────────────────────────────────────────────────────────────────────────────────────── */
/**
 * A chapter's cues run IN ORDER. The first is timed from the moment play begins (`playInMs` ahead when armed as the
 * camera starts moving); each next one `after_s` after the previous completes, and a SPOT with after_s 0 straight away,
 * so the light moves to it. A cue may wait for the story clock (`not_before`), so a note is true when it shows.
 *   click   the tutorial presses a control           spot   a spotlight and its note, until its button (or `until`)
 *   hand    a hand where the reader should click, until the reader has done it (`until`)
 */
function armCues(ch, playInMs = 0) {
  clearCues();
  cue = { list: ch.cues ?? [], i: -1, active: null };
  chainDone = !cue.list.length;
  if (cue.list.length) scheduleCue(0, playInMs + (cue.list[0].after_s ?? 2) * 1000);
}
function scheduleCue(i, delayMs) { cueTimers.push(setTimeout(() => startCue(i), Math.max(0, delayMs))); }
function startCue(i) {
  const c = cue.list[i]; if (!c) return;
  cue.i = i; cue.active = c;
  if (c.not_before != null && storyClock() < c.not_before) { cueTimers.push(setTimeout(() => { if (cue.active === c) startCue(i); }, 250)); return; }
  if (c.until === 'focus:other') focusBase = chosenTeam() ?? null;   // followed, else last followed, else the perspective team
  if (c.click) return autoClick(c).then(() => completeCue(i));
  if (c.drag) return autoDrag(c).then(() => completeCue(i));
  if (c.spot) return enqueueSpot({ spot: c.spot, text: c.text, button: c.button, until: c.until, onDone: () => completeCue(i) });
  if (condMet(c.until)) return completeCue(i);   // a hand whose job is already done
  hands.set(c.hand, c.hand_at ?? null);
  applyMarks();
}
function completeCue(i) {
  const c = cue.list[i]; if (!c || cue.i !== i || cue.active !== c) return;
  if (c.hand) hands.delete(c.hand);
  cue.active = null;
  const next = cue.list[i + 1];
  // a HAND whose job is already done is passed at once, not after its after_s (operator 2026-09-27, 2 of 8: the reader
  // picks a Favourite, so the "click a line" hand has nothing to point at): a spot with after_s 0 behind it then still
  // finds the light on, and the light MOVES to it instead of opening out and closing in again
  if (next && next.hand && next.until && next.not_before == null && condMet(next.until)) startCue(i + 1);
  else if (next && next.spot && next.after_s === 0) startCue(i + 1);
  else if (next) scheduleCue(i + 1, (next.after_s ?? 1) * 1000);
  else { chainDone = true; paint(); autoNext(); }   // the question comes in, the buttons go green
  applyMarks();
}
/** Per render: a hand completes the moment the reader has done what it asks. */
function checkCues() { if (cue.active?.hand && condMet(cue.active.until)) completeCue(cue.i); }
function clearCues() {
  for (const t of cueTimers) clearTimeout(t);
  cueTimers = []; hands.clear(); cue = { list: [], i: -1, active: null };
  chainDone = false; ghost?.classList.remove('on');
  spotQueue = [];
  if (spot.on) hideSpot(true);
  applyMarks();
}

/* ── autoclick: the tutorial presses a control for the reader ──────────────────────────────────────────────── */
/**
 * "THE TUTORIAL DOES THE CLICKING" (operator 2026-09-26: "too much clicking, too much reading"). A click cue sets the
 * same state the reader's own click would, and LOOKS like a click: an arrow cursor glides to the control, one ring
 * ripples out, the control shows pressed, the view changes. A click that would change nothing completes at once.
 */
let clickBusy = null, ghost = null, ghostXY = null;
const clickEffect = (c) => { const f = vocabFind(VOCAB.clicks, c.click); return f ? f[0].effect(f[1], X, c.to !== false) : null; };
/** Where the cursor lands: the control's centre; for `field` an empty spot in the plot's left third. */
function clickPoint(c) {
  if (c.click === 'field') {
    const r = $('pc-hit')?.getBoundingClientRect() ?? $('pc-svg')?.getBoundingClientRect();
    return r ? { el: null, x: r.left + r.width * 0.3, y: r.top + r.height * 0.5 } : null;
  }
  const sel = selectorFor(c.click), el = sel ? document.querySelector(sel) : null;
  if (!el) return null;
  const q = el.getBoundingClientRect();
  return q.width > 0 && q.height > 0 ? { el, x: q.left + q.width / 2, y: q.top + q.height / 2 } : null;
}
function autoClick(c) {
  if (!clickEffect(c)) return Promise.resolve();
  const run = async () => {
    // the control may not be on the page yet (a tile still opening): wait up to 3 s, then click without the animation
    let p = clickPoint(c);
    for (let w = 0; !p && w < 12; w++) { await sleep(250); p = clickPoint(c); }
    if (p?.el && bringIntoView(p.el)) { await sleep(400); p = clickPoint(c) ?? p; }
    if (p) await ghostTo({ ...p, right: !!vocabFind(VOCAB.clicks, c.click)?.[0].right });
    // the reader may have moved on while the cursor travelled: the click belonged to that chapter
    if (cue.active === c) { const fx = clickEffect(c); if (fx) fx(); director.render(); }
    clickBusy = null;
    setTimeout(() => { if (!clickBusy) ghost?.classList.remove('on'); }, 900);
  };
  clickBusy = run();
  return clickBusy;
}
/**
 * AUTODRAG: the arrow takes hold of something and pulls it over `ms` while the round plays on.
 *   chart          the forecast graph itself, as a reader drags it (operator 2026-09-27, 7 of 8: "drag the forecast
 *                  graph itself back to 11:00 ... right click the slider ... drag the forecast back to the front
 *                  again"): `drag_to` an instant = pan until the window's LEFT edge is there; "now" = pan forward until
 *                  the right edge is back at the story clock (with the left edge locked, that forward drag widens the
 *                  window, which is the zoom-out). The cursor moves across the plot with the drag.
 *   handle:<side>  a slider handle, pulled to `drag_to`; only that edge moves.
 */
function autoDrag(c) {
  const chartDrag = c.drag === 'chart', left = c.drag === 'handle:left', id = chartDrag ? 'pc-hit' : left ? 'pc-h0' : 'pc-h1';
  const run = async () => {
    const box = () => { const r = $(id)?.getBoundingClientRect(); return r && r.width > 0 ? r : null; };
    let h = box();
    for (let w = 0; !h && w < 12; w++) { await sleep(250); h = box(); }
    const V = director.V, back = chartDrag && c.drag_to !== 'now';
    // where the cursor takes hold, and where it lets go: across the plot, rightwards to go back in time, leftwards to come forward
    const grab = (r, f) => (chartDrag ? { x: r.left + r.width * (back ? 0.25 + 0.6 * f : 0.8 - 0.6 * f), y: r.top + r.height * 0.55 } : { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    if (h) { if (bringIntoView($(id))) { await sleep(400); h = box() ?? h; } await ghostTo({ el: null, ...grab(h, 0) }); }
    if (cue.active !== c) { clickBusy = null; return; }
    const a0 = V.t0, b0 = V.t1, ms = c.ms ?? 2500;
    await new Promise((done) => {
      const t0 = performance.now();
      const step = () => {
        if (cue.active !== c) return done();
        const p = Math.min(1, (performance.now() - t0) / ms), f = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        if (chartDrag && back) director.setView(a0 + (c.drag_to - a0) * f, b0 + (c.drag_to - a0) * f);
        else if (chartDrag) { const clock = storyClock(); director.setView(director.V.t0, b0 + (clock - b0) * f); }   // chases the clock, which moves on
        else if (left) director.setView(a0 + (c.drag_to - a0) * f, director.V.t1);
        else director.setView(director.V.t0, Math.min(b0 + (c.drag_to - b0) * f, director.V.story.cap ?? Infinity));
        director.renderFast();
        const r = box();
        if (r && ghost) { ghost.style.transition = 'none'; ghostXY = grab(r, f); ghost.style.transform = `translate(${ghostXY.x}px, ${ghostXY.y}px)`; }
        if (p < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    if (cue.active === c) {
      if (chartDrag && !back) director.setView(director.V.t0, storyClock());   // exactly at the front: the window follows the clock again
      if (left) director.V.story.anchorT0 = director.V.t0;   // a pulled-out left edge holds while the round plays
    }
    director.render();
    clickBusy = null;
    setTimeout(() => { if (!clickBusy) ghost?.classList.remove('on'); }, 900);
  };
  clickBusy = run();
  return clickBusy;
}
/** The arrow cursor glides from where it last was (or the narration box) to the point, then clicks there. */
function ghostTo(p) {
  if (!ghost) {
    ghost = document.createElement('div');
    ghost.className = 'st-ghost';
    // a plain arrow pointer, white with a dark edge so it reads on the light and the dark page alike
    ghost.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M1 1 L1 23 L7 17.5 L11.5 28 L15.5 26.3 L11 16 L19 16 Z" fill="#fff" stroke="#15181c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(ghost);
  }
  const box = $('st-nav')?.getBoundingClientRect();
  const from = ghostXY ?? (box ? { x: box.left + 30, y: box.top + 12 } : { x: innerWidth - 60, y: 80 });
  return new Promise((done) => {
    ghost.style.transition = 'none';
    ghost.style.transform = `translate(${from.x}px, ${from.y}px)`;
    ghost.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      ghost.style.transition = 'transform .7s cubic-bezier(.35,.1,.25,1), opacity .3s';
      ghost.style.transform = `translate(${p.x}px, ${p.y}px)`;
      setTimeout(() => {
        const rip = document.createElement('div');
        rip.className = p.right ? 'st-ripple right' : 'st-ripple';
        // a RIGHT-click says so: a small tag beside the cursor, and the ripple in the pinned handle's red
        if (p.right) { const tag = document.createElement('div'); tag.className = 'st-rtag'; tag.textContent = 'right click to lock'; Object.assign(tag.style, { left: `${p.x + 16}px`, top: `${p.y + 18}px` }); document.body.appendChild(tag); setTimeout(() => tag.remove(), 1600); }
        Object.assign(rip.style, { left: `${p.x}px`, top: `${p.y}px` });
        document.body.appendChild(rip);
        setTimeout(() => rip.remove(), 700);
        p.el?.classList.add('st-pressed');
        ghostXY = { x: p.x, y: p.y };
        setTimeout(() => { p.el?.classList.remove('st-pressed'); done(); }, 260);
      }, 720);
    }));
  });
}

/* ── story triggers: notes that follow what the reader does, in any chapter ─────────────────────────────────── */
/** Each fires ONCE per visit, the first time its condition holds (the board-chip note, the Standings notes). */
function checkTriggers() {
  if (phase === 'moving' || phase === 'idle' || phase === 'error') return;
  STORY_TRIGGERS.forEach((t, j) => {
    const key = `g:${j}`;
    if (fired.has(key) || !condMet(t.on)) return;
    fired.add(key);
    for (const s of t.spots) enqueueSpot({ spot: s.spot, text: s.text, button: s.button, until: s.until });
  });
}

/* ── a board card in a story: ask before leaving ─────────────────────────────────────────────────────────────── */
/**
 * A card opens the game page in a new tab everywhere. In a tutorial that is a jump into another model mid-sentence
 * (operator 2026-09-24: "it could be jarring"), so the click first offers the worked example, then Enter. The round
 * pauses meanwhile.
 */
function wireBoards() {
  document.addEventListener('click', (ev) => {
    // a board note sits INSIDE the card's link: a tap shows its explanation (focus), never opens the game
    const note = ev.target.closest?.('[data-bnote]');
    if (note) { ev.preventDefault(); ev.stopPropagation(); note.focus(); return; }
    const a = ev.target.closest?.('#pc-drawer-games a.bd');
    // no href = a card that opens nothing (the public showcase serves no game page, D66): no "entering" popup either
    if (!a || !a.hasAttribute('href')) return;
    ev.preventDefault(); ev.stopPropagation();
    showPopup(a.href);
  }, true);
}
function showPopup(href) {
  closePopup();
  if (phase === 'playing') director.pause();
  const el = document.createElement('div');
  el.id = 'st-popup'; el.className = 'st-popup';
  el.innerHTML = `<div class="box"><p style="margin-top:0"><b>You are entering the game analysis model.</b></p>

<div class="st-nav"><button type="button" class="st-btn primary" data-act="enter">Enter &#8594;</button><button type="button" class="st-btn" data-act="stay">Stay</button></div></div>`;
  el.addEventListener('click', (ev) => {
    if (ev.target.closest('a')) { closePopup(); return; }   // the example opens in its own tab; the popup goes too
    const b = ev.target.closest('[data-act]');
    if (b?.dataset.act === 'enter') { window.open(href, '_blank', 'noopener'); closePopup(); }
    else if (b?.dataset.act === 'stay' || ev.target === el) closePopup();
  });
  document.body.appendChild(el);
}
function closePopup() { $('st-popup')?.remove(); }

/* ── the narration box ─────────────────────────────────────────────────────────────────────────────────────── */
/**
 * Every chapter's text is rendered once and all but the current one hidden, so the box sizes to the chapter on
 * screen. Top to bottom: the chapter's lines, its question (once the chain is done), its links and footer (the last
 * chapter's closing box), the buttons, the speed chips, the dots.
 */
function buildPanel(host) {
  const layers = (key) => CH.map((c, i) => `<div class="st-layer off" data-k="${i}">${(c[key] ?? []).map(para).join('')}</div>`).join('');
  host.innerHTML = `<div class="st-panel">
<div class="st-head"><span id="st-n"></span></div>
<div class="st-head"><b id="st-title"></b></div>
<div class="st-text" id="st-text">${layers('lines')}</div>
<div class="st-text st-asks" id="st-ask">${layers('after_notes')}</div>
<div class="st-links" id="st-links"></div>
<div class="st-text" id="st-foot">${layers('footer')}</div>
<div class="st-nav" id="st-nav"></div>
<div class="st-speed" id="st-speed"></div>
<div class="st-dots" id="st-dots">${CH.map((c, i) => `<button type="button" class="st-dot" data-k="${i}" title="${esc(c.title)}"></button>`).join('')}</div>
</div>`;
  $('st-nav').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    ev.preventDefault();
    const a = b.dataset.act;
    if (a === 'primary') primary();
    else if (a === 'retry') retry();
    else if (a === 'back') { if (k > 0) enter(k - 1, { play: false }); }
    else if (a === 'ff') fastForward();
    else if (a === 'next') { if (k < CH.length - 1) enter(k + 1); }   // the next chapter plays on entry
    else if (a === 'hold') holdHere();
  });
  $('st-dots').addEventListener('click', (ev) => { const b = ev.target.closest('.st-dot'); if (b) enter(Number(b.dataset.k), { play: false }); });
  // THE FORECAST, AS THE TUTORIAL LEFT IT (operator 2026-09-27: "when the user clicks it, the exact Tutorial forecast
  // state is replicated in the forecast"): the link to the Forecast page carries the view at the moment of the click
  $('st-links').addEventListener('click', (ev) => {
    const a = ev.target.closest('a'); if (!a) return;
    if (new URL(a.href, location.href).pathname === '/') a.href = forecastUrl();
  });
  // THE SPEED, in the box (operator 2026-09-26): the chart's own speeds, no Rewind, no second Play
  $('st-speed').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-speed]'); if (!b) return;
    ev.preventDefault();
    director.V.pan.speed = Number(b.dataset.speed); ffOn = false;
    director.render(); paint();
  });
  built = true;
}
/** The Forecast page's address for the view on screen now: its window, tiers, axis, Toggle PM mid, pins and team (prob_client applyViewParams). */
function forecastUrl() {
  const V = director.V, q = new URLSearchParams();
  q.set('view', `${Math.round(V.t0)},${Math.round(V.t1)}`);
  q.set('tiers', Object.keys(V.tiers).filter((t) => V.tiers[t]).join(','));
  if (V.y === 'delta') q.set('y', 'delta');
  if (V.show !== 'model') q.set('pm', '1');
  if (V.pin0 != null) q.set('pin0', String(Math.round(V.pin0)));
  if (V.pin1 != null) q.set('pin1', String(Math.round(V.pin1)));
  const fed = fedFollowed(); if (fed) q.set('team', fed);
  return `/?${q}`;
}
function paintSpeed() {
  const el = $('st-speed'); if (!el) return;
  if (!CH[k]?.play) { el.innerHTML = ''; return; }   // a static chapter has nothing to speed up
  const cur = director.V.pan.speed;
  el.innerHTML = `<span class="st-speedlabel">Speed</span>${director.SPEEDS.map((s) => `<button type="button" class="st-chip${s === cur ? ' on' : ''}" data-speed="${s}">${s}x</button>`).join('')}`;
}
function paint() {
  if (!built) return;
  const ch = CH[k]; if (!ch) return;
  const last = k === CH.length - 1;
  $('st-n').textContent = `${k + 1} of ${CH.length}`;
  $('st-title').textContent = ch.title;
  const chainOver = X.chainOver();
  const show = (sel, on) => { for (const el of document.querySelectorAll(sel)) el.classList.toggle('off', !(Number(el.dataset.k) === k && on)); };
  show('#st-text .st-layer', true);
  // the question is written when it shows, so a {{team}} in it is the team the reader picked
  const askEl = document.querySelector(`#st-ask .st-layer[data-k="${k}"]`);
  if (askEl && chainOver && /\{\{/.test((ch.after_notes ?? []).join(''))) { const html = ch.after_notes.map(para).join(''); if (askEl.dataset.html !== html) { askEl.innerHTML = html; askEl.dataset.html = html; } }
  show('#st-ask .st-layer', chainOver && phase !== 'moving');   // the chapter's question, once its chain is done
  // the last chapter's links come with its closing words (tutorial v2), and its footer under them (2026-09-27)
  const linksOn = phase === 'ended' || (last && chainOver && (ch.after_notes ?? []).length > 0);
  // every link opens in a new tab (operator 2026-09-27), so the tutorial stays where the reader left it
  const linksHtml = linksOn ? ch.links.map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} &#8594;</a>`).join('') : '';
  if ($('st-links').dataset.html !== linksHtml) { $('st-links').innerHTML = linksHtml; $('st-links').dataset.html = linksHtml; }
  show('#st-foot .st-layer', linksOn);
  const btn = (act, label, cls = '', off = false) => `<button type="button" class="st-btn${cls ? ' ' + cls : ''}" data-act="${act}"${off ? ' disabled' : ''}>${label}</button>`;
  const back = k > 0 ? btn('back', '&#8592; Back') : '';
  // GREEN = THE CHAPTER'S STEPS ARE DONE (operator 2026-09-26: "Fast forward should only green once all steps done");
  // Play and Resume stay green: they are the only way on
  const done = chainOver ? 'primary' : '';
  let nav = '';
  if (phase === 'moving') nav = btn('primary', '&#8230;', '', true);
  else if (phase === 'error') nav = back + btn('retry', 'Try again', 'primary') + '<span class="st-err">This part of the round did not load.</span>';
  else if (phase === 'ready') nav = back + (ch.play ? btn('primary', 'Play &#9654;', 'primary') : (last ? '' : btn('primary', esc(ch.cta ?? 'Continue') + ' &#9654;', done)));
  else if (phase === 'playing') nav = back + btn('primary', '&#10074;&#10074; Pause') + (ffOn ? (last ? '' : btn('next', '&#9197; Skip to next', done)) : btn('ff', '&#9193; Fast forward', done));
  else if (phase === 'paused') nav = back + btn('primary', 'Resume &#9654;', 'primary') + btn('ff', '&#9193; Fast forward', done);
  else if (phase === 'ended' && ffEnded && !last) nav = back + btn('hold', '&#10074;&#10074; Pause') + btn('next', '&#9197; Skip to next', done);   // running on (autoNext)
  else if (phase === 'ended') nav = back + (last ? '' : btn('primary', 'Continue &#9654;', done));
  // written only when it changed: a button replaced between a press and its release loses the click
  const navEl = $('st-nav');
  if (navEl.dataset.html !== nav) { navEl.innerHTML = nav; navEl.dataset.html = nav; }
  paintSpeed();
  for (const d of document.querySelectorAll('.st-dot')) { const i = Number(d.dataset.k); d.classList.toggle('on', i === k); d.classList.toggle('seen', i < k || (i <= unlocked && i !== k)); }
  applyMarks();
}
