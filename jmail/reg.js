/* Shared by the pages opened from Jmail.
   1. The team is registered by email in jmail.html (localStorage "cup_reg"); a tab opened from Jmail does not share
      its sessionStorage, so copy the registration into this tab's sessionStorage keys that case.html, chat.js and
      terminal.html read (team, captain, member2, members).
   2. New mail toast: when Jmail (another tab) receives mail, show a small toast with a link back to the "jmail" tab.
      Pages that have their own mail toast (terminal.html) set window.NO_MAIL_TOAST before loading this file. */
/* The public copy (kauri.sbs/jmail) is static: its AI calls go to the laptop through Tailscale Funnel. */
window.API_BASE = /(^|\.)kauri\.sbs$/.test(location.hostname) ? 'https://brains16.swordtail-bushmaster.ts.net:10000/' : '';
(function () {
  try {
    var r = JSON.parse(localStorage.getItem('cup_reg') || 'null');
    if (r && r.team) {
      var m = (r.members || []).slice(0, 3);
      sessionStorage.setItem('team', r.team);
      sessionStorage.setItem('captain', r.captain || 'Jade');
      sessionStorage.setItem('member2', m[0] || '');
      sessionStorage.setItem('members', JSON.stringify(m));
    }
  } catch (e) {}
  if (window.NO_MAIL_TOAST) return;
  function unread(v) { try { return JSON.parse(v || '{}').mails.filter(function (m) { return !m.out && !m.read && !m.quiet; }); } catch (e) { return []; } }
  var seen = unread(localStorage.getItem('jm')).length, el = null, tt = null;
  addEventListener('storage', function (e) {
    if (e.key !== 'jm') return;
    var u = unread(e.newValue);
    if (u.length > seen) show(u.sort(function (a, b) { return b.t - a.t; })[0], u.length);
    seen = u.length;
  });
  function show(m, n) {
    if (!el) {
      el = document.createElement('div');
      el.style.cssText = 'position:fixed;left:18px;bottom:18px;z-index:99999;width:320px;max-width:calc(100vw - 36px);background:#fff;color:#202124;border-radius:10px;' +
        'box-shadow:0 6px 24px rgba(0,0,0,.35);font:14px/1.4 Arial,sans-serif;padding:12px 14px;text-align:left';
      document.body.appendChild(el);
    }
    var fromName = String(m.from).replace(/<[^>]*>/g, '').replace(/&[^;]+;/g, '#');
    el.innerHTML = '<div style="font-size:12px;color:#5f6368;margin-bottom:4px"><b style="display:inline-block;width:16px;height:16px;border-radius:3px;color:#fff;text-align:center;font-size:11px;line-height:16px;' +
      'background:linear-gradient(135deg,#4285f4 0 25%,#ea4335 25% 50%,#fbbc04 50% 75%,#34a853 75%)">J</b> Jmail &middot; now' + (n > 1 ? ' (' + n + ' unread)' : '') + '</div>' +
      '<div style="font-weight:bold"></div><div style="color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>' +
      '<div style="margin-top:8px;display:flex;gap:10px"><a href="./" target="_blank" style="color:#0b57d0;font-weight:bold;text-decoration:none">Open</a>' +
      '<a href="#" style="color:#5f6368;text-decoration:none">Dismiss</a></div>';
    el.children[1].textContent = fromName; el.children[2].textContent = m.subj;
    el.querySelectorAll('a')[1].onclick = function (e) { e.preventDefault(); el.style.display = 'none'; };
    el.style.display = 'block';
    try { var ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 988; g.gain.value = .04; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + .15); } catch (e) {}
    clearTimeout(tt); tt = setTimeout(function () { el.style.display = 'none'; }, 9000);
  }
})();
