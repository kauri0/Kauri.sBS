/* report/board_tile.mjs — ONE board tile, shared by every page that draws one (operator 2026-09-24). Browser module.
 *
 * This is `report/boards_page.mjs`'s tile, lifted out of its client string unchanged so there is exactly one copy of
 * it. /boards imports it; the game cards in page 1's drawer import it. The operator's complaint that produced this
 * file was fair: the drawer had a second, hand-built tile that looked like a different application, when the boards
 * page "already designed everything for us".
 *
 * WHAT IT DRAWS, given one board from /api/boards (or the same shape from /api/match):
 *   the board number, the two player rows (federation, rating, title, name, clock), the W/D/L bar down the left of
 *   the position, the position itself from its FEN, and the result over the board when the game is over.
 *
 * `opts.lines` adds the two probability lines UNDER the tile (positions priced, and the W/D/L numbers). /boards wants
 * them; the drawer does not (operator 2026-09-24: "we don't need the eval bar below... we don't need the full team
 * probability details"), so they are off by default.
 *
 * `opts.topColour` / `opts.botColour` tint that row's federation. The drawer passes each side's PERMANENT team colour
 * (prob_client.mjs teamColour, D50), so a card is tied to its lines on the chart above by sight; a side outside the
 * top-10 seeds gets null. /boards passes neither and both keep the default blue.
 *
 * It renders a FEN it is handed and computes nothing. Whoever calls it decides WHICH position that is.
 */
export const ROLE = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

export const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function clock(cs) {
  if (cs == null) return '';
  const s = Math.max(0, Math.round(cs / 100)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' : '') + (h && m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
}
export const pc = (p) => Math.round(100 * p) + '%';
const sqIndex = (n) => (8 - Number(n.charAt(1))) * 8 + (n.charCodeAt(0) - 97);

/** The 8x8 position from a FEN, flipped when `flip`, with the last move's two squares highlighted. */
export function grid(fen, lastMove, flip) {
  const rows = String(fen || '').split(' ')[0].split('/'), cells = [];
  for (let i = 0; i < 8; i++) {
    const row = rows[i] || '8';
    for (let j = 0; j < row.length; j++) {
      const c = row.charAt(j);
      if (c >= '1' && c <= '8') { for (let k = 0; k < Number(c); k++) cells.push(''); } else cells.push(c);
    }
  }
  const lm = {};
  if (lastMove && lastMove.length >= 4) { lm[sqIndex(lastMove.substr(0, 2))] = 1; lm[sqIndex(lastMove.substr(2, 2))] = 1; }
  let h = '';
  for (let n = 0; n < 64; n++) {
    const i = flip ? 63 - n : n, dark = ((i >> 3) + (i & 7)) % 2 === 1, p = cells[i] || '';
    h += `<div class='sq ${dark ? 'd' : 'l'}${lm[i] ? ' lm' : ''}'>` +
      (p ? `<span class='pc ${p === p.toUpperCase() ? 'white' : 'black'} ${ROLE[p.toLowerCase()]}'></span>` : '') + '</div>';
  }
  return `<div class='grid8'>${h}</div>`;
}

/** One player line: federation, title, name, rating, and the clock (highlighted when it is their move). */
export function playerRow(p, toMove, won, colour) {
  const full = (p.fed || '') + ' ' + (p.title ? p.title + ' ' : '') + (p.name || '') + (p.rating ? ' (' + p.rating + ')' : '');
  return `<div class='pl${won ? ' won' : ''}'><span class='nm' title='${esc(full).replace(/'/g, '&#39;')}'>` +
    `<span class='fed'${colour ? ` style='color:${colour}'` : ''}>${esc(p.fed || '')}</span>` +
    // the rating BEFORE the name (operator 2026-09-25)
    (p.rating ? `<span class='rt'>${p.rating}</span>` : '') +
    (p.title ? `<span class='ttl'>${esc(p.title)}</span>` : '') + esc(p.name) + '</span>' +
    (p.clock_cs != null ? `<span class='clk${toMove ? ' move' : ''}'>${clock(p.clock_cs)}</span>` : '') + '</div>';
}

/** The W/D/L bar down the left of the position. A finished game with no price shows its result as a full bar. */
export function evalBar(b, topW, feds) {
  let x = b.wdl;
  if (!x && b.state === 'finished') x = b.status === '1-0' ? { w: 1, d: 0, l: 0 } : b.status === '0-1' ? { w: 0, d: 0, l: 1 } : { w: 0, d: 1, l: 0 };
  if (!x) return `<div class='ev' title='no WDL model price for this board'></div>`;
  const t = topW ? x.w : x.l, u = topW ? x.l : x.w;
  return `<div class='ev ${x.source || ''}' title='${esc(feds[0])} wins ${pc(t)} / draw ${pc(x.d)} / ${esc(feds[1])} wins ${pc(u)}'>` +
    `<i class='${topW ? 'w' : 'l'}' style='flex:${t}'></i><i class='d' style='flex:${x.d}'></i><i class='${topW ? 'l' : 'w'}' style='flex:${u}'></i></div>`;
}

/** The W/D/L numbers under the tile (/boards only). */
export function wdlLine(b, topW, feds) {
  const x = b.wdl;
  if (!x) return `<div class='wdl'><span class='none'>${b.state === 'live' ? 'not priced by the WDL model' : ' '}</span></div>`;
  // no model version on the tile (operator 2026-09-23); a price that is NOT the live model still says what it is
  const src = (x.model || x.source === 'chess_model') ? '' : 'ratings, pre-game';
  return `<div class='wdl'>${src ? `<span class='src'>${src}</span> · ` : ''}${esc(feds[0])} <b>${pc(topW ? x.w : x.l)}</b> · draw <b>${pc(x.d)}</b> · ${esc(feds[1])} <b>${pc(topW ? x.l : x.w)}</b></div>`;
}

/** The price path over the game, under the tile (/boards only). */
export function evalLine(b, topW, feds) {
  const e = b.eval;
  if (!e) return '';
  const src = (e.source === 'replay' ? 'replay' : '') + (e.pricer === 'cheap' ? (e.source === 'replay' ? ' · ' : '') + 'cheap pricer' : '');
  const line = `<div class='wdl'>${src ? `<span class='src'>${src}</span> · ` : ''}${e.priced} positions priced${e.refusals ? ` · <span class='note'>${e.refusals} refused</span>` : ''}</div>`;
  const s = e.series;
  if (!s || s.length < 2) return line;
  const W = 208, H = 36, p0 = s[0][0], span = Math.max(1, s[s.length - 1][0] - p0);
  const topFill = topW ? '#fff' : '#2b2b2b', botFill = topW ? '#2b2b2b' : '#fff';
  const f = (p) => (topW ? [p[1], p[3]] : [p[3], p[1]]);
  let top = '0,0';
  for (let i = 0; i < s.length; i++) top += ' ' + ((s[i][0] - p0) / span * W).toFixed(1) + ',' + (f(s[i])[0] * H).toFixed(1);
  top += ' ' + W + ',0';
  let botPts = '';
  for (let i = s.length - 1; i >= 0; i--) botPts += ' ' + ((s[i][0] - p0) / span * W).toFixed(1) + ',' + ((1 - f(s[i])[1]) * H).toFixed(1);
  const bot = '0,' + H + ' ' + W + ',' + H + botPts;
  const first = f(s[0]), last = f(s[s.length - 1]), fd = s[0][2], ld = s[s.length - 1][2];
  const txt = `${esc(feds[0])} ${pc(first[0])} / draw ${pc(fd)} / ${esc(feds[1])} ${pc(first[1])}  →  ${pc(last[0])} / ${pc(ld)} / ${pc(last[1])} (ply ${s[s.length - 1][0]})`;
  return line + `<div style='padding-left:16px' title='${txt}'><svg width='${W}' height='${H}' viewBox='0 0 ${W} ${H}' style='display:block;border:1px solid #9aa4ae;background:#9aa0a6'>` +
    `<polygon points='${top}' fill='${topFill}'/><polygon points='${bot}' fill='${botFill}'/></svg><div class='wdl' style='padding-left:0'>${txt}</div></div>`;
}

/**
 * The tile. `top` is the team index shown on top; `feds` are the two federations in that order.
 *   round    appended to the /game/<id> link, so the board opens in the round it belongs to
 *   href     overrides that link entirely (the drawer adds an ?asOf=)
 *   lines    the two probability lines under the tile (/boards: true; the drawer: false)
 *   topColour / botColour   tint each federation, so a card matches its lines on the chart above
 */
// note: HTML placed beside the "Board n" title (a story's board note, D60; empty everywhere else)
export function boardTile(b, top, feds, { round = '', href = null, lines = true, bar = true, topColour = null, botColour = null, newTab = false, note = '' } = {}) {
  const live = b.state === 'live', fin = b.state === 'finished', stm = (String(b.fen || '').split(' ')[1] || 'w');
  const topW = b.white_team === top, tp = topW ? b.white : b.black, bp = topW ? b.black : b.white;
  const ww = b.status === '1-0', bw = b.status === '0-1';
  let res = '';
  if (fin) { const who = ww ? b.white : bw ? b.black : null; res = `<div class='res'><b>${esc(b.status)}</b>${who ? `${esc(who.name)} (${esc(who.fed || '')}) won` : 'Draw'}</div>`; }
  const link = href || null;
  const tag = link ? 'a' : 'div';
  // newTab: the drawer's cards open the game beside the chart, not over it (operator 2026-09-24)
  const open = link ? `<a class='bd' title='open this board: moves + WDL model price per ply' href='${link}'${newTab ? ` target='_blank' rel='noopener'` : ''}>` : `<div class='bd'>`;
  return open +
    // `bar: false` (the eval drawer's cards, 2026-09-25): no W/D/L bar, and the rows lose the indent that lined up with it
    // a note sits WITH the label (one flex item), and the row lets its hover tip out (D60)
    (note ? `<div class='pl' style='color:#777;padding-left:${bar ? 17 : 1}px;overflow:visible;white-space:normal'><span>Board ${b.board}${note}</span></div>`
      : `<div class='pl' style='color:#777;padding-left:${bar ? 17 : 1}px'>Board ${b.board}</div>`) +
    `<div style='padding-left:${bar ? 16 : 0}px'>${playerRow(tp, live && (stm === 'w') === topW, topW ? ww : bw, topColour)}</div>` +
    `<div class='row'>${bar ? evalBar(b, topW, feds) : ''}<div class='frame ${b.state}'>${grid(b.fen, b.last_move, topW)}${res}</div></div>` +
    `<div style='padding-left:${bar ? 16 : 0}px'>${playerRow(bp, live && (stm === 'w') !== topW, topW ? bw : ww, botColour)}</div>` +
    (lines ? wdlLine(b, topW, feds) + evalLine(b, topW, feds) : '') +
    (b.caption ? `<div class='cap' title='${esc(b.caption)}'>${esc(b.caption)}</div>` : '') +
    `</${tag}>`;
}

/**
 * The tile's styles, so any page that draws one gets the same board. The square colours come from the --sq-* variables
 * in report/charts.mjs PAGE_CSS, which every page already loads.
 */
export const TILE_CSS = `
.bd{width:230px}.row{display:flex;gap:4px;align-items:stretch}
.ev{width:12px;flex:0 0 12px;display:flex;flex-direction:column;border:1px solid #9aa4ae;border-radius:2px;overflow:hidden;background:repeating-linear-gradient(45deg,#f1f3f5,#f1f3f5 3px,#e3e7eb 3px,#e3e7eb 6px)}
.ev i{display:block}.ev .l{background:#2b2b2b}.ev .d{background:#9aa0a6}.ev .w{background:#fff}
.ev.ratings{opacity:.55}
.wdl{font-size:11px;color:#555;padding:1px 1px 0 17px;font-variant-numeric:tabular-nums;white-space:nowrap}.wdl b{color:#222}.wdl .src{color:#1f4e79}.wdl .none{color:#aaa}
.pl{display:flex;justify-content:space-between;gap:6px;font-size:12px;line-height:1.35;padding:2px 1px;white-space:nowrap;overflow:hidden}
.pl .nm{overflow:hidden;text-overflow:ellipsis}.pl .fed{color:#1f4e79;font-weight:600;margin-right:4px}
/* the title reads as a rank, not a warning (operator 2026-09-24): the same blue as the federation, not ochre */
.pl .ttl{color:#1f4e79;margin-right:3px}
.pl .rt{color:#777;margin-right:5px;font-variant-numeric:tabular-nums}
.pl .clk{font-variant-numeric:tabular-nums;color:#555;padding:0 4px;border-radius:3px}.pl .clk.move{background:#222;color:#fff}
.pl.won .nm{font-weight:700}
.cap{font-size:11px;color:#777;padding:0 1px 0 17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.frame{position:relative;border:4px solid #c9d1da;border-radius:3px}
.frame.finished{border-color:#8a949e}
.grid8{display:grid;grid-template-columns:repeat(8,26px);grid-template-rows:repeat(8,26px)}
.sq{width:26px;height:26px;position:relative;user-select:none}
.sq.l{background:var(--sq-light)}.sq.d{background:var(--sq-dark)}.sq.lm.l{background:var(--sq-lm-light)}.sq.lm.d{background:var(--sq-lm-dark)}
.pc{position:absolute;inset:0;background-size:contain;background-repeat:no-repeat;background-position:center}
.frame.finished .grid8{opacity:.55}
.res{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;background:rgba(20,24,28,.86);color:#fff;padding:7px 4px;font-size:13px}
.res b{display:block;font-size:19px;letter-spacing:1px}
a.bd{display:block;color:inherit;text-decoration:none;cursor:pointer}a.bd:hover .frame{border-color:#1f4e79}a.bd:hover .pl .nm{text-decoration:underline}
html[data-theme="dark"] .pl .fed,html[data-theme="dark"] .pl .ttl{color:#8ab4e8}
html[data-theme="dark"] .pl .rt,html[data-theme="dark"] .pl .clk,html[data-theme="dark"] .wdl{color:#9aa4ae}
`;
