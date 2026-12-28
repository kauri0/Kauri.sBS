/* Jeffrey, the member the committee adds to her team (Member 2 to 5, after the names she registered): an instant-messenger teammate on the case page.
   - Hidden until her first answer; then "got ur number frm the professor" and a reaction to it.
   - Once per page he speaks on his own: when she presses Continue he reacts to her answer and may add one line
     about the new page. After that he is silent until she writes to him.
   - Her messages always go first; if she types while he is mid-burst, he stops and answers her.
   - Each IM shakes the screen a little (the old MSN "buzz").
   - The server gets the page she is on, so he only talks about that page.
   - No memory between runs: every run he meets her for the first time. Within a run the chat carries over to the
     trading terminal (sessionStorage 'jeffrey'); there the window starts minimised and he only answers when she writes.
   - Replies come from /api/chat (serve.mjs -> OpenRouter); without the server he uses canned lines.
   - After LEAVE_AFTER replies to HER he goes away: first to the toilet, later with a random excuse. He comes back after AWAY_MS
     and the count starts again. */
window.Jeffrey = (function () {
  var desk = window.HamishDesk || null;                // set by terminal.html: a one-line summary of her trading desk
  var mirror = !!window.HAMISH_MIRROR;                 // set by jmail.html: a live copy of the chat; the case or terminal tab runs him
  var LEAVE_AFTER = desk ? 12 : 6, MAX_PARTS = 2, AWAY_MS = 180000, lines = [];
  var EXCUSES = ['brb my mum is ringing and she will not stop', 'gotta move my car before the warden gets it, brb', 'the lab is kicking everyone off this computer, gimme 5',
    'brb queue for the microwave in the common room just cleared', 'my flatmate locked himself out again. brb', 'someone thinks i jammed the library printer. i did. brb',
    'uni wifi keeps dropping, gonna reconnect. brb', 'tutorial starts in 2 min, back after', 'brb theres free pizza in the quad'];
  var excuse = 'back in a bit i gotta take a shit', trips = 0, awayTimer = null;
  var history = [], replies = 0, away = false, busy = false, section = 0, shown = false;
  var inbox = [], stage = null, pendingSub = null, reacted = {};
  var name = 'Jade'; try { name = sessionStorage.getItem('captain') || 'Jade'; } catch (e) {}
  var buddy = 'Jeffrey E.', mates = [];
  try { mates = JSON.parse(sessionStorage.getItem('members') || 'null') || (sessionStorage.getItem('member2') ? [sessionStorage.getItem('member2')] : []); } catch (e) {}
  mates = mates.slice(0, 3); var num = mates.length + 2;   // his member number
  function save() { try { sessionStorage.setItem('jeffrey', JSON.stringify({ history: history.slice(-30), lines: lines.slice(-40) })); } catch (e) {} }
  var saved = null;
  try { if (desk) saved = JSON.parse(sessionStorage.getItem('jeffrey') || 'null'); else sessionStorage.removeItem('jeffrey'); } catch (e) {}

  var css = document.createElement('style');
  css.textContent =
    '#im{position:fixed;left:16px;bottom:16px;width:300px;z-index:20;background:#c0c0c0;border:2px outset #fff;box-shadow:2px 2px 0 #000;font:12px Tahoma,"MS Sans Serif",Arial,sans-serif;color:#000}' +
    '#im .tb{background:linear-gradient(90deg,#000080,#1084d0);color:#fff;font-weight:bold;padding:3px 6px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;user-select:none}' +
    '#im .tb i{font-style:normal;background:#c0c0c0;color:#000;border:2px outset #fff;width:16px;height:14px;line-height:10px;text-align:center;font-size:11px}' +
    '#im .st{padding:3px 6px;display:flex;align-items:center;gap:6px;border-bottom:1px solid #808080}' +
    '#im .dot{width:9px;height:9px;border-radius:50%;background:#0c0;border:1px solid #060}#im.away .dot{background:#fc0;border-color:#960}' +
    '#im .log{height:220px;overflow-y:auto;background:#fff;border:2px inset #fff;margin:4px;padding:5px 6px;font:13px/1.4 Arial,sans-serif}' +
    '#im .log p{margin:0 0 5px}#im .h{color:#c00;font-weight:bold}#im .j{color:#00c;font-weight:bold}#im .sys{color:#808080;font-style:italic;font-size:12px}' +
    '#im form{display:flex;gap:4px;margin:0 4px 4px}#im input{flex:1;font:13px Arial;border:2px inset #fff;padding:3px}' +
    '#im button{font:12px Tahoma;border:2px outset #fff;background:#c0c0c0;padding:2px 10px;cursor:pointer}' +
    '#im.min .st,#im.min .log,#im.min form,#im.min .typing{display:none}' +
    '#im .typing{color:#808080;font-size:11px;height:14px;margin:0 6px}' +
    '@keyframes imblink{50%{background:#c00}}#im.min.unr .tb{animation:imblink 1s step-end infinite}' +
    '@keyframes imbuzz{0%,100%{transform:translate(0,0)}15%{transform:translate(-7px,3px)}30%{transform:translate(6px,-4px)}45%{transform:translate(-5px,-2px)}60%{transform:translate(5px,3px)}75%{transform:translate(-3px,1px)}90%{transform:translate(2px,-1px)}}' +
    '.imbuzz{animation:imbuzz .45s linear}' +
    (desk ? '#im{left:auto;right:16px;bottom:30px}' : '') + (mirror ? '#im{left:auto;right:16px;bottom:16px}' : '') +
    '@media(max-width:700px){#im{left:6px;right:6px;bottom:6px;width:auto}#im .log{height:170px}body{padding-bottom:300px}}';
  document.head.appendChild(css);

  var box = document.createElement('div'); box.id = 'im'; box.className = 'min'; box.style.display = 'none';
  box.innerHTML = '<div class="tb"><span>' + buddy + ' - Instant Message</span><i>_</i></div>' +
    '<div class="st"><span class="dot"></span><span id="imst">' + buddy + ' (Member ' + num + ') is Online</span></div>' +
    '<div class="log" id="imlog"></div><div class="typing" id="imty"></div>' +
    '<form id="imf"><input id="imin" autocomplete="off" placeholder="Type a message..."><button>Send</button></form>';
  document.body.appendChild(box);
  var log = box.querySelector('#imlog'), ty = box.querySelector('#imty');
  /* the title bar: drag to move the window anywhere (remembered for the run), click to minimise */
  var tb = box.querySelector('.tb'), drag = null;
  function place(x, y) {
    x = Math.max(0, Math.min(innerWidth - box.offsetWidth, x)); y = Math.max(0, Math.min(innerHeight - 24, y));
    box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto'; box.style.width = box.offsetWidth + 'px';
  }
  var pos = null; try { pos = JSON.parse(sessionStorage.getItem('hamish_pos') || 'null'); } catch (e) {}
  function restorePos() { if (pos) place(pos.x, pos.y); }   // called when the window first appears
  tb.style.touchAction = 'none';
  tb.addEventListener('pointerdown', function (e) { var r = box.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false }; try { tb.setPointerCapture(e.pointerId); } catch (x) {} });
  tb.addEventListener('pointermove', function (e) {
    if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    drag.moved = true; tb.style.cursor = 'move'; place(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  tb.addEventListener('pointerup', function () {
    if (!drag) return; var moved = drag.moved; drag = null; tb.style.cursor = '';
    if (moved) { pos = { x: box.offsetLeft, y: box.offsetTop }; try { sessionStorage.setItem('hamish_pos', JSON.stringify(pos)); } catch (e) {} return; }
    box.classList.toggle('min'); userMin = box.classList.contains('min'); box.classList.remove('unr');
    try { sessionStorage.setItem('jeffrey_min', userMin ? '1' : ''); } catch (e) {}
    if (!userMin) box.querySelector('#imin').focus();
  });
  addEventListener('resize', function () { if (box.style.top) place(box.offsetLeft, box.offsetTop); });

  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  var total = 0;                                       // lines ever written in this run (other tabs use it to spot new ones)
  function line(cls, who, text, quiet) {
    if (!quiet) { lines.push([cls, who, text]); total++; save(); share(); }
    var p = document.createElement('p');
    p.innerHTML = who ? '<span class="' + cls + '">' + esc(who) + ':</span> ' + esc(text) : '<span class="sys">' + esc(text) + '</span>';
    log.appendChild(p); log.scrollTop = log.scrollHeight;
  }
  /* once she minimises him, he stays minimised and his title bar blinks on a new message (operator 2026-12-21); force opens it anyway */
  var userMin = false; try { userMin = sessionStorage.getItem('jeffrey_min') === '1'; } catch (e) {}
  function open(force) {
    if (userMin && !force) { box.classList.add('unr'); return; }
    box.classList.remove('min'); box.classList.remove('unr');
    if (force) { userMin = false; try { sessionStorage.setItem('jeffrey_min', ''); } catch (e) {} }
  }
  function uhoh() {
    try { var ac = new (window.AudioContext || window.webkitAudioContext)(), t = ac.currentTime, g = ac.createGain(); g.gain.value = .08; g.connect(ac.destination);
      [[620, 0], [470, .16]].forEach(function (f) { var o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f[0], t + f[1]); o.connect(g); o.start(t + f[1]); o.stop(t + f[1] + .13); });
    } catch (e) {}
  }
  /* each IM shakes his window (only his window) */
  function buzz() { box.classList.remove('imbuzz'); void box.offsetWidth; box.classList.add('imbuzz'); setTimeout(function () { box.classList.remove('imbuzz'); }, 500); }
  function hamishLine(text) { line('h', buddy, text); uhoh(); buzz(); }

  /* ---- other tabs. The case or terminal tab writes localStorage "hamish_live" (the log, his status, typing, a heartbeat);
     Jmail renders it and sends what she types there back through "hamish_in". ---- */
  function share() {
    if (mirror) return;
    try { localStorage.setItem('hamish_live', JSON.stringify({ on: !!(signedOn || (desk && shown)), n: total, lines: lines.slice(-40), away: away, num: num,
      ty: ty.textContent, beat: Date.now() })); } catch (e) {}
  }
  if (mirror) {
    var seenN = 0, beat = 0, first = true;
    var render = function (v) {
      var st = null; try { st = JSON.parse(v || 'null'); } catch (e) {}
      if (!st || !st.on) { box.style.display = 'none'; log.innerHTML = ''; seenN = 0; return; }
      if (box.style.display === 'none') { box.style.display = ''; restorePos(); }
      beat = st.beat || 0; num = st.num || num;
      var L = st.lines || [], fresh = st.n - seenN;
      if (fresh < 0 || fresh > L.length) { log.innerHTML = ''; fresh = L.length; }
      L.slice(L.length - fresh).forEach(function (l) { line(l[0], l[1], l[2], true); if (l[0] === 'h' && !first) { open(); uhoh(); buzz(); } });
      seenN = st.n; first = false;
      ty.textContent = st.ty || '';
      box.classList.toggle('away', !!st.away);
      box.querySelector('#imst').textContent = st.away ? buddy + ' is Away' : buddy + ' (Member ' + num + ') is Online';
    };
    addEventListener('storage', function (e) { if (e.key === 'hamish_live') render(e.newValue); });
    render(localStorage.getItem('hamish_live'));
    box.querySelector('#imf').onsubmit = function (e) {
      e.preventDefault(); var inp = box.querySelector('#imin'), t = inp.value.trim(); if (!t) return;
      inp.value = '';
      if (Date.now() - beat > 10000) return line('sys', '', buddy + ' is offline. Open the case materials to reach him.', true);
      try { localStorage.setItem('hamish_in', JSON.stringify({ id: Date.now() + Math.random(), text: t })); } catch (x) {}
    };
    var nop = function () {};
    return { submit: nop, enter: nop, memoSent: nop, judged: nop, blocked: nop, granted: nop, activity: nop, firstTrade: nop, inRed: nop, fiveTrades: nop };
  }
  /* what she types in another tab arrives here as if typed in this one */
  addEventListener('storage', function (e) {
    if (e.key !== 'hamish_in' || !e.newValue) return;
    var m; try { m = JSON.parse(e.newValue); } catch (x) { return; }
    if (!m || !m.text) return;
    line('j', name, String(m.text).slice(0, 500));
    if (ghost()) return;
    if (away) return autoReply();
    inbox.push(String(m.text).slice(0, 500)); pump();
  });
  setInterval(share, 1500);

  /* which page she is on, in words, for the stage direction (the server holds the full description) */
  var PAGE = ['Section 1 (Task 1)', 'Section 2 (Exhibit A and Task 2, the reserve)', 'Section 3 (the equity screen, pick up to three stocks)',
              'Section 4 (the memo to the board)', 'Section 5: the judges have just announced that the team ADVANCED to the live trading round'];

  var canned = {
    mad: ['ARE YOU SERIOUS. that is BLANK. the judges are going to READ this', 'i blocked out my whole saturday for this and you give me THAT??', 'dr pemberton is going to cry. i am going to cry. my MUM is going to cry'],
    ok: ['ok thats a real point. but canterbury is sunny and still flat, so whats going on there?', 'mean, didnt think of that. ok next bit'],
    chat: ['ha. yeah', 'sorry lab computer froze. what were u saying']
  };

  /* after the crash (the 1000x loss): the next time she messages him he says this and is gone for good (operator 2026-12-22) */
  var SHIT = 'brb i gotta take a shit';
  function crashed() { try { return localStorage.getItem('cup_rugged') === '1'; } catch (e) { return false; } }
  function gone() { try { return localStorage.getItem('jeffrey_gone') === '1'; } catch (e) { return false; } }
  function ghost() {                             // true when her message is handled here
    if (!crashed()) return false;
    excuse = SHIT; inbox = []; stage = null;
    if (gone() || away) { try { localStorage.setItem('jeffrey_gone', '1'); } catch (e) {} clearTimeout(awayTimer); autoReply(); return true; }
    try { localStorage.setItem('jeffrey_gone', '1'); } catch (e) {}
    setTimeout(function () { hamishLine(SHIT); history.push({ role: 'assistant', content: SHIT }); save(); goAway(); clearTimeout(awayTimer); }, 1800);
    return true;
  }
  function goAway() {
    away = true; box.classList.add('away'); inbox = []; stage = null; trips++; setTimeout(share, 0);
    box.querySelector('#imst').textContent = buddy + ' is Away';
    setTimeout(function () { line('sys', '', buddy + ' has set status to Away'); }, 600);
    awayTimer = setTimeout(comeBack, AWAY_MS);
  }
  /* back after AWAY_MS: online again, a short "back" line, and the next time he leaves it is another excuse */
  function comeBack(extra, extraCanned) {   // after AWAY_MS, or sooner when she moves on to the next page (extra = his reaction to that)
    if (!away || gone()) return; clearTimeout(awayTimer);
    var was = excuse;
    away = false; replies = 0; box.classList.remove('away');
    box.querySelector('#imst').textContent = buddy + ' (Member ' + num + ') is Online';
    line('sys', '', buddy + ' is back Online');
    excuse = EXCUSES[Math.floor(Math.random() * EXCUSES.length)];
    stage = { text: '[Stage direction: You are back at the computer after a few minutes away (you had said: "' + was + '"). ' +
      (extra ? 'Say you are back in a few words, then catch up on what she did while you were gone (below). At most 2 short IMs in total.]\n' + extra
             : 'Say you are back in one short IM, maybe one detail about where you went, and ask what you missed. Do not apologise much.]'),
      canned: extraCanned || (trips === 1 ? 'ok back. what did i miss' : 'back. sorry. what did i miss') };
    pump();
  }

  /* Pacing: he types fast, and waits until she has had time to read before a second IM */
  function typeMs(t) { return 500 + Math.min(1200, t.length * 10); }
  function readMs(t) { return 1200 + Math.min(6000, t.length * 45); }

  /* a reply with blank lines arrives as at most MAX_PARTS IMs; if she writes meanwhile, he stops and answers her */
  function hamishSays(text, counts, done) {
    if (counts) replies++;
    var parts = text.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) parts = ['...'];
    if (parts.length > MAX_PARTS) parts = parts.slice(0, MAX_PARTS - 1).concat(parts.slice(MAX_PARTS - 1).join(' '));
    var k = 0;
    (function next() {
      var said = parts[k]; hamishLine(said); k++;
      if (k < parts.length) {
        setTimeout(function () {
          if (inbox.length) return done();
          ty.textContent = buddy + ' is typing...';
          setTimeout(function () { ty.textContent = ''; if (inbox.length) return done(); next(); }, typeMs(parts[k]));
        }, readMs(said));
        return;
      }
      if (counts && replies === LEAVE_AFTER) setTimeout(function () { hamishLine(excuse); goAway(); done(); }, readMs(said));
      else setTimeout(done, 400);
    })();
  }

  /* one request at a time. Her messages go first; a page reaction waiting behind them is merged in. */
  function pump() {
    if (busy || away) return;
    var parts = [], counts = false, cannedLine;
    if (stage) { parts.push(stage.text); cannedLine = stage.canned; stage = null; }
    if (inbox.length) { parts.push(inbox.join('\n')); inbox = []; counts = true; cannedLine = cannedLine || canned.chat[Math.floor(Math.random() * canned.chat.length)]; }
    if (!parts.length) return;
    busy = true; ty.textContent = buddy + ' is typing...'; share();
    history.push({ role: 'user', content: parts.join('\n') });
    var start = Date.now();
    fetch((window.API_BASE || '') + 'api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: name, mates: mates, page: section, desk: desk ? desk() : undefined, messages: history }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { if (!j.reply) throw 0; return j.reply; })
      .catch(function () { return cannedLine || canned.ok[0]; })
      .then(function (reply) {
        var first = reply.split(/\n\s*\n/)[0];
        setTimeout(function () {
          ty.textContent = '';
          history.push({ role: 'assistant', content: reply }); save();
          hamishSays(reply, counts, function () { busy = false; pump(); });
        }, Math.max(0, typeMs(first) - (Date.now() - start)));
      });
  }

  function autoReply() { setTimeout(function () { line('sys', '', 'Auto-reply from ' + buddy + ': ' + excuse); }, 500); }

  if (!mirror && gone()) { away = true; excuse = SHIT; box.classList.add('away'); box.querySelector('#imst').textContent = buddy + ' is Away'; setTimeout(share, 0); }   // he never came back
  /* her own chat messages */
  box.querySelector('#imf').onsubmit = function (e) {
    e.preventDefault(); var inp = box.querySelector('#imin'), t = inp.value.trim(); if (!t) return;
    inp.value = ''; line('j', name, t);
    if (ghost()) return;
    if (away) return autoReply();
    inbox.push(t); pump();
  };

  /* case page: she pressed Continue on a section. He reacts once per section; enter() sends it with the new page. */
  var INTRO = 'hey its jeffrey. ' + (!mates.length ? 'u signed up with no team so the committee stuck me on as member 2' :
    mates.length >= 3 ? 'ur team was already full but the committee stuck me on anyway as member 5' : 'i signed up alone so the committee stuck me on ur team as member ' + num) + '. got ur number frm the professor';
  var OPENER = '[Stage direction: You have just sent her your first message: "' + 'INTRO_HERE' + '". She is on Section 1, reading the background, with Task 1 in front of her. ' +
    'Send ONE short opener after it: ask what she reckons so far about the South Island. Do not hint at an answer yet; you play it cool. Do not greet her or say your name again.]';
  var signedOn = false, signTimer = null;
  /* he signs on: the window appears, his intro, then the first thing he says (stage) */
  function signOn(st) {
    clearTimeout(signTimer); if (signedOn) return; signedOn = shown = true;
    box.style.display = ''; open(); restorePos(); uhoh();
    line('sys', '', buddy + ' (Member ' + num + ') has signed on');
    setTimeout(function () { hamishLine(INTRO); stage = st; setTimeout(pump, 1500); }, 1400);
  }
  function submit(sec, task, answer) {
    var a = (answer || '').trim();
    if (reacted[sec]) return;                                       // back and Continue again: he already said his piece
    reacted[sec] = true;
    var msg = '[SUBMITTED ' + sec + ' - ' + task + ']\n' + (a || '(left completely blank)');
    if (!a) msg += '\n[Stage direction: the box was EMPTY. She submitted nothing at all. Do not praise it; get properly, theatrically mad.]';
    pendingSub = { sec: sec, msg: msg, canned: a ? canned.ok[shown ? 1 : 0] : canned.mad[Math.floor(Math.random() * canned.mad.length)] };
  }

  /* case page: a new page is on screen (0-based index) */
  function enter(k) {
    section = k;
    if (k === 0 && !signedOn && !signTimer && !desk)                  // first page: he signs on after a few seconds and opens once
      signTimer = setTimeout(function () { signOn({ text: OPENER.replace('INTRO_HERE', INTRO), canned: 'so whats ur read on the south island thing so far?' }); }, 8000);
    if (!pendingSub) return;
    var sub = pendingSub; pendingSub = null;
    var first = !signedOn;
    var text = sub.msg + '\n[Stage direction: ' +
      (first ? 'You have just sent her your first message: "' + INTRO + '". Do not greet her or say your name again: start straight with your reaction. Dr. Pemberton forwarded you her answer above. ' : '') +
      (k === 4 ? 'The judges have just announced that the team ADVANCED to the live trading round! Be all excited, something like "we made it through! lets go!", with at most one short line about her memo. At most 2 short IMs.]'
               : 'React to this answer like a teammate, pointing at something specific she wrote. She has now moved on to ' + PAGE[k] + '; you may end with one short line about it if it comes naturally. ' +
                 'This is the only thing you say on your own on this page, so make it count: at most 2 short IMs.]');
    if (k === 4) sub.canned = 'WE MADE IT THROUGH!! lets goooo';
    if (first) return signOn({ text: text, canned: sub.canned });
    open();
    line('sys', '', name + ' submitted ' + sub.sec);
    if (away) return comeBack(text, sub.canned);                     // she moved on: he is back, and catches up
    stage = { text: text, canned: sub.canned }; pump();
  }

  /* case page, end of Section 4: the memo has gone to the judges by email; later their verdict arrives */
  function react(text, canned, sec) {
    if (gone()) return;
    if (!signedOn) return signOn({ text: text, canned: canned });
    open();
    if (sec) line('sys', '', name + ' submitted ' + sec);
    if (away) return comeBack(text, canned);
    stage = { text: text, canned: canned }; pump();
  }
  function memoSent(resub) {
    if (resub) { pendingSub = null; return react('[Stage direction: She has just RESUBMITTED the fixed answers to the judges (the one resubmission the panel granted after she begged). You are both waiting for the verdict, which comes by email. Thank her, nervous and hopeful. At most 2 short IMs.]', 'ok its in. im shaking. thank u jade 🙏', 'the resubmission'); }
    if (!pendingSub) pendingSub = { sec: 'Section 4', msg: '[She submitted the memo to the judges again]', canned: 'ok its sent. fingers crossed' };
    var sub = pendingSub; pendingSub = null;
    react(sub.msg + '\n[Stage direction: ' + (!signedOn ? 'You have just sent her your first message: "' + INTRO + '". Do not greet her again. ' : '') +
      'She has just emailed this memo to the judging panel. You are both waiting for their verdict, which comes by email. React to the memo like a teammate, pointing at something specific, maybe nervous about the judges. At most 2 short IMs.]', sub.canned, sub.sec);
  }
  function judged(pass, crit) {
    var c = String(crit || '').replace(/\s+/g, ' ').slice(0, 500);
    react(pass ? '[Stage direction: The judges just emailed her: the team ADVANCED to the live trading round! Part of their critique: "' + c + '". Be all excited, something like "we made it through! lets go!", maybe one jab at a line of the critique. The link to the live trading round is in her email. At most 2 short IMs.]'
               : '[Stage direction: The judges just emailed her: the written round FAILED and decisions are final. Part of their critique: "' + c + '". You are CRYING (say so: sobbing, "im literally crying", tears on the keyboard) and BEGGING her: please please email the judges (judges@sws.auckland.ac.nz) and beg them to let us resubmit (suggest one or two ridiculous excuses). This Cup means everything to you. At most 3 short IMs.]',
      pass ? 'WE MADE IT THROUGH!! lets goooo. link is in ur email' : 'im literally crying rn. jade PLEASE email the judges (judges@sws.auckland.ac.nz) and beg them to let us resubmit. make up an excuse. anything. PLEASE');
  }
  function blocked() {
    react('[Stage direction: She just tried to resubmit, but the page says submissions are closed and decisions are final. Still crying, beg her again to email the judges (judges@sws.auckland.ac.nz) and ask for another chance. At most 2 short IMs.]',
      'it wont let us!! u have to email the judges and BEG. with an excuse. please jade im on my knees');
  }
  function granted() {
    react('[Stage direction: The judges just granted ONE resubmission: her begging email WORKED (it was not the resubmission). She has NOT resubmitted yet: the resubmission is the fixed answers, sent from the case page through the link in the judges\' email. You are sobbing with relief and joy, call her a legend for getting it, then PANIC: it is due in 10 minutes because the live round opens soon, so she has to fix the answers and send it NOW. At most 2 short IMs.]',
      'THEY SAID YES 😭😭 ur a legend\n\nwait its due in 10 MINUTES. link in ur email. GO GO GO');
  }

  /* case page loaded again (a new tab, a reload, the resubmission link): carry on from the shared log instead of signing on again */
  if (!desk && !mirror) try {
    var hl = JSON.parse(localStorage.getItem('hamish_live') || 'null');
    if (hl && hl.lines && hl.lines.some(function (l) { return l[0] === 'h'; })) {
      lines = hl.lines.slice(-40); total = lines.length; lines.forEach(function (l) { line(l[0], l[1], l[2], true); });
      history = lines.filter(function (l) { return l[0] === 'h' || l[0] === 'j'; }).map(function (l) { return { role: l[0] === 'h' ? 'assistant' : 'user', content: l[2] }; });
      signedOn = shown = true; box.style.display = ''; restorePos(); share();
    }
  } catch (e) {}

  /* trading terminal: the window is there, minimised; he says nothing until she writes */
  if (desk) {
    section = 5; shown = true;
    if (saved) { history = saved.history || []; lines = saved.lines || []; total = lines.length; lines.forEach(function (l) { line(l[0], l[1], l[2], true); }); }
    share();
    box.style.display = ''; restorePos();
  }

  function activity() {}   // kept for case.html: he no longer nags when she goes quiet

  /* terminal: her first trade. He says the operator's line word for word, then one more IM of invented gossip about the stock. */
  var GOSSIP = [' ceo got caught buying his own shares with a store card last week', ' is literally 3 guys and a printer in timaru', ' auditor is the ceos uncle. look it up', ' tried to rebrand as an ai company in march and the share price went up 40% for no reason',
    ' factory got shut down for "ambient smell" twice this year', ' cfo resigned by carrier pigeon'];
  function deskLine(fixed, why, sym, coName) {
    if (mirror || gone()) return;
    if (away) { clearTimeout(awayTimer); away = false; replies = 0; box.classList.remove('away'); box.querySelector('#imst').textContent = buddy + ' (Member ' + num + ') is Online'; line('sys', '', buddy + ' is back Online'); }
    open(); hamishLine(fixed); history.push({ role: 'assistant', content: fixed }); save();
    stage = { text: '[Stage direction: You just sent her: "' + fixed + '" (' + why + '). Now send ONE more short IM about ' + sym + ' (' + coName + '): make up some specific, ridiculous but plausible-sounding gossip or "fact" about the company that makes the trade look worse. Lowercase, no greeting, do not repeat what you just said.]',
      canned: 'u know ' + sym.toLowerCase() + GOSSIP[Math.floor(Math.random() * GOSSIP.length)] };
    setTimeout(pump, 1800);
  }
  function firstTrade(sym, coName) { deskLine('what are you doing??? you didn\'t even consult me? guys seriously?', 'she just opened her first trade, in ' + sym + ', without asking you', sym, coName); }
  function fiveTrades(sym, coName) {
    if (mirror || gone()) return;
    if (away) { clearTimeout(awayTimer); away = false; replies = 0; box.classList.remove('away'); box.querySelector('#imst').textContent = buddy + ' (Member ' + num + ') is Online'; line('sys', '', buddy + ' is back Online'); }
    open(true);
    stage = { text: '[Stage direction: She has been trading for a few minutes and you have been watching the standings from the lab: the team is STILL way behind, and at this rate it will never catch up (the Cup news email says the highest balance wins $10,000 and a Mystery Key). Burst in, unprompted: complain that safe little trades will never catch the leaders, then tell her to stop messing around and YOLO the lot: ALL IN at 1000x leverage (leverage slider all the way up, margin slider to ALL IN) on ' + sym + ' (' + coName + '), a ticker you clearly picked at random; give one made-up reason. Caps energy, 2 short IMs.]',
      canned: 'we are STILL behind. at this rate we never catch them. this is embarrassing\n\nok stop messing around. ALL IN. 1000x. ' + sym + '. trust me' };
    pump();
  }
  function inRed(sym, coName) { deskLine('crap crap we\'re already in the red! what should we do?', 'her first trade, in ' + sym + ', has just gone into loss', sym, coName); }

  return { submit: submit, enter: enter, memoSent: memoSent, judged: judged, blocked: blocked, granted: granted, activity: activity, firstTrade: firstTrade, inRed: inRed, fiveTrades: fiveTrades };
})();
