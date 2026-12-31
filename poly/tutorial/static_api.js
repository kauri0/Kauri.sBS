(function(){
function seriesFor(pinned, { since = null, until = null, withMarket = true, nowMs = Date.now() } = {}) {
  const { obsT, obsP, obsR = null, obsSt = [], obsCr = [], teams, rounds, x0, window } = pinned;
  const cap = until == null ? window.t1 : Math.min(until, window.t1);
  const idx = [];
  for (let i = 0; i < obsT.length; i++) if (obsT[i] <= cap && (since == null || obsT[i] > since)) idx.push(i);
  const ts = idx.map((i) => obsT[i]);
  const tEnc = ts.map((t, i) => (i === 0 ? t : t - ts[i - 1]));
  const p = {};
  for (const [id, arr] of Object.entries(obsP)) {
    const flat = [];
    let last; let started = false;
    idx.forEach((i, k) => {
      const v = arr[i] ?? null;
      if (started && v === last) return;
      flat.push(k, v); last = v; started = true;
    });
    if (flat.length) p[id] = flat;
  }
  const pos = new Map(idx.map((i, k) => [i, k]));
  const out = {
    generated: nowMs, now: cap, x0, x1: cap, since: since ?? null,
    t: tEnc, p, r: idx.map((i) => (obsR ? obsR[i] ?? 0 : 0)), st: obsSt.filter(([i]) => pos.has(i)).map(([i, key, label]) => [pos.get(i), key, label]),
    bf: [], cr: obsCr.filter((i) => pos.has(i)).map((i) => pos.get(i)), n: idx.length,
    teams, rounds, states: pinned.states ?? [], live: null,
    // the standings after each completed round, up to the cap: the table in force at any revealed instant
    standings: (pinned.standings ?? []).filter((s) => s.t <= cap),
  };
  if (withMarket) {
    const mk = {};
    for (const [id, rows] of Object.entries(pinned.marketCoarse ?? {})) { const seg = rows.filter((r) => r[0] <= cap); if (seg.length) mk[id] = [seg]; }
    out.market = mk;
  }
  return out;
}
const bookRows = (pinned, id) => (pinned.book && Object.hasOwn(pinned.book, String(id)) && Array.isArray(pinned.book[String(id)]) ? pinned.book[String(id)] : null);
function bookFor(pinned, id, t0, t1) {
  const rows = bookRows(pinned, id) ?? [];
  const inside = rows.filter((r) => r[0] >= t0 && r[0] <= t1);
  const before = rows.filter((r) => r[0] < t0).pop();
  const after = rows.find((r) => r[0] > t1);
  const seg = [...(before ? [[t0, before[1], before[2]]] : []), ...inside, ...(after ? [after] : [])];
  return { id: Number(id), t0, t1, segs: seg.length ? [seg] : [] };
}
const asOfRow = (rows, t) => { let out = null; for (const r of rows ?? []) { if (r.t > t) break; out = r; } return out; };
function matchFor(pinned, { t = null, team = null } = {}) {
  const at = Number.isFinite(Number(t)) && t != null ? Number(t) : pinned.window.t1;
  const key = team ? (pinned.matchOf && Object.hasOwn(pinned.matchOf, team) ? pinned.matchOf[team] : null) : pinned.defaultMatch;
  const m = typeof key === 'string' && pinned.matches && Object.hasOwn(pinned.matches, key) ? pinned.matches[key] : null;
  if (!m) return { error: team ? `no match pinned for ${team} in this tutorial` : 'no match pinned', t: at, round: pinned.round ?? null };
  const boards = m.boards.map((b) => {
    const row = asOfRow(b.series, at);
    const finished = b.result_at != null && b.result_at <= at ? b.result : null;
    return { ...b, as_of: !!row, status: finished ?? (row ? 'in play' : 'not started'), ply: row?.ply ?? null, clock: row?.clock ?? null, wdl: row?.wdl ?? null, route: row?.route ?? null };
  });
  return { ...m, t: at, picked_by_team: !!team, boards };
}
const real = window.fetch.bind(window);
let pinned = null;
const load = () => pinned ?? (pinned = real('/poly/tutorial/data.json').then((r) => r.json()));
const reply = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
window.fetch = async function (input, init) {
  const u = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href);
  const m = /^\/api\/story\/r5\/(chapters|series|book|match)$/.exec(u.pathname);
  if (!m) return real(input, init);
  if (m[1] === 'chapters') return real('/poly/tutorial/chapters.json');
  const d = await load(), q = u.searchParams;
  const num = (k) => { const v = q.get(k); return v == null || v === '' ? null : Number(v); };
  if (m[1] === 'series') { const since = num('since'); return reply(seriesFor(d, { since, until: num('until'), withMarket: since == null || q.get('market') === '1' })); }
  if (m[1] === 'book') return reply(bookFor(d, q.get('id'), num('t0'), num('t1')));
  return reply(matchFor(d, { t: num('t'), team: q.get('team') }));
};
})();
