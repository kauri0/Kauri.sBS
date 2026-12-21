/* Pemberton Cup live standings, shared by terminal.html and leaderboard.html.
   Her balance comes from localStorage (written by the terminal), so a second tab stays in sync.
   - Every team starts at $100,000 when trading opens (seed.t0; the terminal resets it for a new session).
   - Each rival follows its own seeded random path: a drift (some good, some bad), noise, and the odd big win or loss,
     so she can climb past them by making money.
   - Leverage is the only way up (operator 2026-12-22): the two best rivals stay 5-15% above her (pulling further away over time) "plain" balance (P&L from positions
     under 5x, written by the terminal as cup_plain) and the others stay just below it, so all-in at 1x she sits about 4th;
     only leveraged gains take her past them, and leveraged losses drop her down the table.
   - Dr. Pemberton's Nephew stays 20-100% ahead of whoever is highest, her included (the margin drifts slowly).
   - After the crash, "[UNKNOWN ACTOR]" (later "THE RUGPULLERS") appears at the top and she is disqualified. */
window.Board = (function () {
  var START = 100000;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  var TEAMS = [['The Leveraged Llamas', 'Lincoln University'], ['Lehman Sisters', 'Massey University'], ['Sharpe Dressed Men', 'Victoria University of Wellington'],
    ['Debit Suisse', 'University of Otago'], ['Synergy Overload', 'Auckland Institute of Technology'], ['Margin Callers', 'University of Waikato'],
    ['The Fiduciary Duties', 'University of Canterbury'], ['Goldman Sacks (of Potatoes)', 'Lincoln University'], ['Soil & Trouble', 'UoA Soil and Water Sciences']];
  /* drift in % per minute, handed out to the teams at random each session: a few strong, most middling, some losing */
  var DRIFTS = [1.5, 1.1, 0.8, 0.5, 0.3, 0.15, 0, -0.15, -0.3];

  var seed = null, paths = [];
  function load() { try { seed = JSON.parse(ls('cup_seed') || 'null'); } catch (e) { seed = null; } if (!seed || !seed.s) reset(Date.now()); paths = []; }
  function reset(t0) { seed = { t0: t0, s: Math.floor(Math.random() * 1e9) }; ls('cup_seed', JSON.stringify(seed)); paths = []; }
  load();

  function team(i) {
    if (paths[i]) return paths[i];
    var R = mulberry(seed.s + i * 7919), order = DRIFTS.slice(), S2 = mulberry(seed.s);
    for (var k = order.length - 1; k > 0; k--) { var j = Math.floor(S2() * (k + 1)), t = order[k]; order[k] = order[j]; order[j] = t; }
    return (paths[i] = { R: R, dr: order[i] / 100, vol: .004 + R() * .006, v: [0] });
  }
  /* log-return of team i after `mins` minutes, generated one minute at a time and interpolated inside the minute */
  function logAt(i, mins) {
    var p = team(i), R = p.R;
    while (p.v.length <= Math.floor(mins) + 1) {
      var z = (R() + R() + R() + R() - 2) * 1.7, jump = R() < .04 ? (R() - .45) * .3 : 0;      // the odd big win or blow-up
      p.v.push(p.v[p.v.length - 1] + p.dr + z * p.vol + jump);
    }
    var k2 = Math.floor(mins), f = mins - k2; return p.v[k2] * (1 - f) + p.v[k2 + 1] * f;
  }
  function rows() {
    if (seed.t0 !== (JSON.parse(ls('cup_seed') || '{}').t0)) load();   // another tab started a new session
    var eq = +(ls('cup_equity') || START), peak = Math.max(START, +(ls('cup_peak') || START)), rugged = ls('cup_rugged') === '1';
    var name = ls('cup_team') || 'Your team', mins = Math.max(0, (Date.now() - seed.t0) / 60000);
    var out = TEAMS.map(function (t, i) { return { name: t[0], school: t[1], score: START * Math.exp(logAt(i, mins)) }; });
    var plain = +(ls('cup_plain') || eq), ramp2 = Math.min(1, mins / 2);
    out.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (r, k) {
      var w = Math.sin(mins / 5 + k * 2.1 + seed.s % 5);                                     // a slow wobble so they do not move in lockstep
      var pull = Math.min(.5, mins * .006);                                                    // and they pull away over time: about +6% per 10 min, up to +50% (operator 2026-12-22)
      if (k === 0) r.score = Math.max(r.score, plain * (1 + (.12 + .03 * w + pull) * ramp2));
      else if (k === 1) r.score = Math.max(r.score, plain * (1 + (.06 + .02 * w + pull * .8) * ramp2));
      else r.score = Math.min(r.score, plain * (1 - (.015 + .012 * k - .006 * w) * ramp2));
    });
    var best = Math.max(rugged ? peak : eq, Math.max.apply(null, out.map(function (r) { return r.score; })));
    /* the Nephew: 20-100% ahead, wandering slowly; everyone starts level, so the lead opens over the first 3 minutes */
    var lead = 1.6 + .4 * Math.sin(mins / 6 + seed.s % 7) * Math.cos(mins / 17 + seed.s % 3), ramp = Math.min(1, mins / 3);
    var nephew = best * (1 + (lead - 1) * ramp);
    out.unshift({ name: "Dr. Pemberton's Nephew", school: '(not enrolled)', score: nephew });
    if (rugged) out.push({ name: ls('cup_actor') ? 'THE RUGPULLERS' : '[UNKNOWN ACTOR]', school: '[REDACTED]', score: nephew * 1.7, rp: true });
    out.push({ name: name, school: 'University of Auckland', score: eq, me: true, dq: rugged });
    out.sort(function (a, b) { if (a.dq) return 1; if (b.dq) return -1; return b.score - a.score; });
    out.forEach(function (r, i) { r.rank = i + 1; });
    return out;
  }
  function money(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function summary() {
    var rs = rows(), me = rs.filter(function (r) { return r.me; })[0];
    var top = rs.slice(0, 3).map(function (r) { return r.rank + '. ' + r.name + ' ' + money(r.score); }).join('; ');
    return 'Scoreboard right now: ' + top + '. Your team "' + me.name + '" is ' + (me.dq ? 'DISQUALIFIED' : 'number ' + me.rank + ' of ' + rs.length + ' with ' + money(me.score) + ', ' + money(rs[0].score - me.score) + ' behind first') + '.';
  }
  function report(equity, rugged, team, plain) {
    ls('cup_equity', String(equity)); if (plain !== undefined) ls('cup_plain', String(plain));
    if (equity > +(ls('cup_peak') || 0)) ls('cup_peak', String(equity));
    if (rugged) ls('cup_rugged', '1');
    if (team) ls('cup_team', team);
  }
  return { rows: rows, summary: summary, report: report, money: money, reset: reset };
})();
