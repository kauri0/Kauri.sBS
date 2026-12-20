/* Account opening before her first order on the terminal (operator 2026-12-20): risk acknowledgement, personal details,
   declarations (not a US person, not sanctioned, silly ones), background checks, an appropriateness test, tax
   self-certification, a ~25,000-word Client Agreement she must scroll to the end of, and a drawn digital signature.
   The capital comes from "the Introducing Broker", never named. Done once per Cup: localStorage "cup_kyc".
   Use: if (!KYC.done()) { KYC.run(function () { ...place the order... }); return; } */
(function () {
  var css = '' +
    '#kyc{position:fixed;inset:0;z-index:70;display:none;place-items:center;background:rgba(20,24,33,.78);padding:12px;font:14px/1.5 Arial,Helvetica,sans-serif;color:#1f2933}' +
    '#kyc .kb{width:min(760px,100%);max-height:94vh;display:flex;flex-direction:column;background:#fff;border-radius:8px;box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden}' +
    '#kyc .kh{background:#0b3d91;color:#fff;padding:12px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px}' +
    '#kyc .kh b{font-size:15px;letter-spacing:.02em} #kyc .kh span{font-size:12px;opacity:.85}' +
    '#kyc .kp{height:4px;background:#dde3ea} #kyc .kp i{display:block;height:100%;background:#2e7d32;transition:width .3s}' +
    '#kyc .kc{padding:18px 22px;overflow:auto;flex:1} #kyc h2{margin:0 0 10px;font-size:20px;color:#0b3d91} #kyc p{margin:0 0 10px}' +
    '#kyc .kf{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid #e3e8ee;background:#f7f9fb}' +
    '#kyc button{font:bold 14px Arial;padding:9px 20px;border-radius:4px;cursor:pointer;border:1px solid #9aa5b1;background:#fff;color:#1f2933}' +
    '#kyc button.pri{background:#0b3d91;border-color:#0b3d91;color:#fff} #kyc button:disabled{opacity:.45;cursor:not-allowed}' +
    '#kyc label.ck{display:flex;gap:10px;align-items:flex-start;margin:8px 0;cursor:pointer} #kyc label.ck input{margin-top:3px}' +
    '#kyc .fg{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px} #kyc .fg label{display:block;font-size:12px;font-weight:bold;color:#52606d}' +
    '#kyc input[type=text],#kyc input[type=date],#kyc select,#kyc textarea{width:100%;box-sizing:border-box;font:14px Arial;padding:7px 8px;border:1px solid #9aa5b1;border-radius:4px;margin-top:3px;color:#1f2933;background:#fff}' +
    '#kyc .full{grid-column:1/3} #kyc .q{padding:9px 0;border-bottom:1px solid #eef1f4;display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center}' +
    '#kyc .q .yn label{margin-left:12px;cursor:pointer} #kyc .err{color:#c62828;font-size:12px;grid-column:1/3;display:none} #kyc .q.bad .err{display:block}' +
    '#kyc .chk{font:13px Consolas,monospace;line-height:1.9} #kyc .chk .ok{color:#2e7d32;font-weight:bold} #kyc .chk .wa{color:#b26a00;font-weight:bold}' +
    '#kyc .doc{height:46vh;overflow:auto;border:1px solid #9aa5b1;padding:14px 18px;font:12.5px/1.55 Georgia,serif;background:#fcfcfa;text-align:justify}' +
    '#kyc .doc h3{font:bold 13px Arial;margin:16px 0 6px;text-transform:uppercase} #kyc .doc h1{font:bold 17px Arial;text-align:center;margin:0 0 4px}' +
    '#kyc .doc .c{margin:0 0 8px} #kyc .rd{font-size:12px;color:#52606d;margin-top:6px}' +
    '#kyc canvas{width:100%;height:150px;border:1px dashed #52606d;border-radius:4px;background:#fffef5;touch-action:none;cursor:crosshair}' +
    '#kyc .mcq{margin:10px 0 14px} #kyc .mcq b{display:block;margin-bottom:4px} #kyc .mcq label{display:block;cursor:pointer;margin:3px 0}' +
    '#kyc .note{font-size:12px;color:#52606d} #kyc .good{background:#e8f5e9;border:1px solid #2e7d32;border-radius:6px;padding:12px 14px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function done() { try { return !!localStorage.getItem('cup_kyc'); } catch (e) { return false; } }
  var NAME = (function () { try { return sessionStorage.getItem('captain') || 'Jade'; } catch (e) { return 'Jade'; } })();

  /* ---------- the Client Agreement: generic boilerplate, generated (about 25,000 words) ---------- */
  var seed = 41; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } function pick(a) { return a[Math.floor(r() * a.length)]; }
  var A = ['the Introducing Broker', 'the Desk', 'the Organiser', 'the Clearing Agent', 'the Custodian', 'any Associate'];
  var LOSS = ['loss', 'damage', 'cost', 'expense', 'liability', 'claim', 'demand', 'penalty', 'shortfall'];
  var THING = ['any Order', 'any Transaction', 'the Account', 'any Instruction', 'the Services', 'any Position', 'the Platform', 'any Margin requirement', 'any Electronic Communication', 'the Collateral', 'any Market Data'];
  var WHEN = ['at any time and from time to time', 'without prior notice', 'in its sole and absolute discretion', 'acting in a commercially reasonable manner', 'to the extent permitted by Applicable Law', 'whether or not an Event of Default has occurred'];
  var T = [
    'Notwithstanding any other provision of this Agreement, {A} shall not be liable to the Participant for any {L} arising out of or in connection with {X}, save to the extent that such {L} results directly from the gross negligence, wilful default or fraud of {A}.',
    'The Participant shall indemnify and keep indemnified {A} on demand against any {L} which {A} may incur or suffer in connection with {X}, including without limitation any reasonable legal fees and disbursements.',
    '{A} may, {W}, suspend, restrict or terminate {X}, and the Participant acknowledges that the exercise of such right shall not give rise to any {L} on the part of {A}.',
    'The Participant represents and warrants, on the date of this Agreement and on each date on which {X} is entered into, that all information provided to {A} is true, accurate, complete and not misleading in any material respect.',
    'Any reference in this Agreement to {X} shall, unless the context otherwise requires, include any amendment, variation, novation, supplement or replacement of {X} from time to time.',
    'The Participant agrees that {A} may record telephone conversations, instant messages and other Electronic Communications relating to {X}, and that such records shall be the sole property of {A} and shall be accepted as conclusive evidence of the matters recorded.',
    'Where {A} is unable to perform any obligation in respect of {X} by reason of a Force Majeure Event, such obligation shall be suspended for so long as the Force Majeure Event continues, and {A} shall have no liability for any {L} so caused.',
    'All payments to be made by the Participant under this Agreement shall be made in full, without any set-off, counterclaim, deduction or withholding, in immediately available and freely transferable funds, on or before the due date.',
    'The Participant acknowledges that {X} may involve a high degree of risk, that prices may move rapidly and against the Participant, and that the Participant may sustain a total loss of all funds deposited together with any additional amount required to meet a Margin call.',
    '{A} may, {W}, close out, liquidate or otherwise dispose of {X} at such price and in such manner as {A} determines, and apply the proceeds in or towards the discharge of any amount owed by the Participant.',
    'Nothing in this Agreement shall be construed as creating a partnership, joint venture, agency or fiduciary relationship between the Participant and {A}, save as expressly provided in this clause.',
    'The Participant shall promptly notify {A} in writing of any change to the information supplied in connection with {X}, and in any event within two (2) Business Days of becoming aware of such change.',
    'A certificate of {A} as to any amount payable under this Agreement in connection with {X} shall, in the absence of manifest error, be conclusive and binding on the Participant.',
    '{A} shall be entitled, {W}, to set off any obligation owed by the Participant against any obligation owed by {A} to the Participant in connection with {X}, regardless of the place of payment or the currency of either obligation.',
    'The rights and remedies of {A} under this Agreement in respect of {X} are cumulative and are in addition to, and not in substitution for, any rights or remedies provided by law.',
    'The Participant consents to {A} disclosing information relating to {X} to any regulator, court, auditor, professional adviser, Associate or person to whom {A} proposes to assign or transfer any of its rights under this Agreement.',
    'If any provision of this Agreement relating to {X} is or becomes invalid, illegal or unenforceable in any respect, the validity, legality and enforceability of the remaining provisions shall not in any way be affected or impaired.',
    'Interest shall accrue on any overdue amount payable in connection with {X} from the due date until the date of actual payment, at a rate determined by {A}, and shall be compounded daily.',
    'The Participant acknowledges that {A} has not provided, and shall not provide, any investment, legal, tax or accounting advice in connection with {X}, and that the Participant has relied solely on its own judgment.',
    'Any notice or other communication given under this Agreement in connection with {X} shall be in writing and shall be deemed to have been received at the time of transmission if sent by Electronic Communication.',
    '{A} may amend the terms applicable to {X}, {W}, by giving notice to the Participant, and any such amendment shall take effect from the date specified in the notice.',
    'The Participant shall not assign, transfer, charge or otherwise deal with any of its rights or obligations in respect of {X} without the prior written consent of {A}.',
    'The Participant acknowledges that Market Data supplied in connection with {X} is provided on an "as is" basis, may be delayed, incomplete or inaccurate, and is not warranted by {A} in any respect.',
    'Upon the occurrence of an Event of Default, {A} may, {W}, declare all amounts outstanding in respect of {X} to be immediately due and payable, together with accrued interest and all other sums owing.'
  ];
  function clause() { return pick(T).replace(/\{A\}/g, pick(A)).replace(/\{L\}/g, pick(LOSS)).replace(/\{X\}/g, pick(THING)).replace(/\{W\}/g, pick(WHEN)); }
  var HEADS = ['Definitions and Interpretation', 'Scope of this Agreement', 'Account Opening and Client Classification', 'Provision of Capital by the Introducing Broker', 'The Services', 'Orders and Instructions',
    'Execution of Orders', 'Leverage', 'Margin and Collateral', 'Margin Calls', 'Liquidation and Close-Out', 'Fees, Charges and Commissions', 'Interest', 'Taxes', 'Client Money', 'Set-Off and Netting',
    'Events of Default', 'Remedies', 'Representations and Warranties', 'Covenants of the Participant', 'Indemnity', 'Limitation of Liability', 'Force Majeure', 'Market Disruption Events',
    'Conflicts of Interest', 'Inducements', 'Recording of Communications', 'Confidentiality', 'Data Protection', 'Anti-Money Laundering and Know Your Client', 'Sanctions', 'Complaints',
    'Amendments', 'Suspension and Termination', 'Consequences of Termination', 'Assignment', 'Notices', 'Electronic Signatures and Records', 'Language', 'Severability', 'Waiver',
    'Entire Agreement', 'Third Party Rights', 'Counterparts', 'Governing Law', 'Jurisdiction', 'Schedule 1: Risk Disclosure Statement', 'Schedule 2: Order Execution Policy',
    'Schedule 3: Schedule of Fees', 'Schedule 4: Margin Requirements', 'Schedule 5: Electric Cat Addendum', 'Schedule 6: Rug Addendum'];
  var EXTRA = {
    3: 'The Participant acknowledges that all trading capital made available to the Team Account is provided by the Introducing Broker, a third-party brokerage, on credit, and that every amount so provided remains repayable by the Participant personally, irrespective of the outcome of the Pemberton Cup.',
    16: 'Without limiting the foregoing, an Event of Default shall occur if the Participant opens a position of more than fifty (50) times leverage, an event which the Introducing Broker considers to be likely.',
    20: 'The Participant acknowledges that the Introducing Broker may be a member of the Participant\'s family, and agrees that this shall not reduce any amount payable and may, at the Introducing Broker\'s discretion, increase it.',
    31: 'Complaints shall be submitted in writing, in triplicate, by fax, and shall be considered by the Organiser at the next Annual General Meeting of the Pemberton Cup, of which there has not yet been one.',
    50: 'The Participant shall not charge, insure, pledge or otherwise rely upon any electric cat for the purpose of meeting any Margin call. Premium-model cats are excluded from Collateral.',
    51: 'Where any rug is pulled in connection with any Position, the Participant agrees that it was not pulled by the Desk, the Organiser or the Introducing Broker, and that the Participant will stop asking.'
  };
  var docHTML = null, docWords = 0;
  function makeDoc() {
    if (docHTML) return docHTML;
    var h = '<h1>CLIENT AGREEMENT AND TERMS OF BUSINESS</h1><p style="text-align:center;font:12px Arial">Pemberton Cup &middot; Live Trading Round &middot; Team Accounts &middot; Version 41.2 (December 2026)</p>' +
      '<p class="c"><b>THIS AGREEMENT</b> is made between (1) the participant named in the Account Opening Form (the "Participant"), (2) the Pemberton Capital Markets Desk (the "Desk"), and (3) the third-party brokerage which provides trading capital to the Participant\'s team account (the "Introducing Broker"), in connection with the Live Trading Round of the 1st Annual Pemberton Cup organised by Dr. Reginald Pemberton (the "Organiser").</p>' +
      '<p class="c"><b>WHEREAS</b> (A) the Participant\'s team has advanced to the Live Trading Round; (B) the Introducing Broker has agreed to make trading capital of up to $100,000.00 available to the team account on the terms of this Agreement; and (C) the Participant wishes to trade leveraged products of up to one thousand (1,000) times notional exposure, notwithstanding the matters set out in Schedule 1.</p>' +
      '<p class="c"><b>NOW IT IS HEREBY AGREED</b> as follows:</p>';
    HEADS.forEach(function (hd, i) {
      h += '<h3>' + (i + 1) + '. ' + hd + '</h3>';
      var n = 7 + Math.floor(r() * 6);
      for (var k = 1; k <= n; k++) {
        var t = (k === 4 && EXTRA[i]) ? EXTRA[i] : clause() + (r() < .5 ? ' ' + clause() : '');
        h += '<p class="c">' + (i + 1) + '.' + k + ' ' + t + '</p>';
      }
    });
    h += '<p class="c"><b>IN WITNESS WHEREOF</b> the parties have executed this Agreement electronically on the date of the Participant\'s digital signature.</p><p class="c" style="text-align:center">&mdash; END OF DOCUMENT &mdash;</p>';
    docWords = h.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    return (docHTML = h);
  }

  /* ---------- the wizard ---------- */
  var root = null, step = 0, onDone = null, data = { name: NAME };
  var STEPS = ['Welcome', 'Risk acknowledgement', 'Personal details', 'Declarations', 'Background checks', 'Appropriateness assessment', 'Tax self-certification', 'Client Agreement', 'Digital signature'];
  var DECL = [
    ['Are you a citizen, green card holder or tax resident of the United States of America?', 'No'],
    ['Are you subject to any sanctions administered by OFAC, the UN Security Council, the European Union or HM Treasury?', 'No'],
    ['Are you, or is any family member or close associate, a Politically Exposed Person (PEP)?', 'No'],
    ['Have you ever been declared bankrupt or entered into an insolvency arrangement?', null],
    ['Are you employed by a financial regulator, a stock exchange or the Organiser?', null],
    ['Have you ever pulled a rug, or been present when a rug was pulled?', null],
    ['Do you currently own, lease or adopt an electric cat?', null],
    ['Are you, or have you ever been, a robot cat?', 'No'],
    ['Is anyone pressuring you to trade today (excluding Hamish)?', 'No'],
    ['Do you agree that the answer to this question is "No"?', 'No'],
    ['Have you read all of the questions above?', 'Yes']
  ];
  function el(id) { return document.getElementById(id); }
  function build() {
    root = document.createElement('div'); root.id = 'kyc';
    root.innerHTML = '<div class="kb"><div class="kh"><b>Account Opening &middot; Live Trading Round</b><span><span id="kys"></span> &nbsp; <a href="#" id="kyx" style="color:#fff;font-size:12px">Save and exit</a></span></div><div class="kp"><i id="kyp"></i></div>' +
      '<div class="kc" id="kyb"></div><div class="kf"><button id="kyback">Back</button><span class="note" id="kyn"></span><button class="pri" id="kynext">Next</button></div></div>';
    document.body.appendChild(root);
    el('kyx').onclick = function (e) { e.preventDefault(); root.style.display = 'none'; onDone = null; };
    el('kyback').onclick = function () { if (step > 0 && step !== 4) { step--; show(); } };
    el('kynext').onclick = function () { if (!el('kynext').disabled) { click(); if (step === 8) return sign(); step++; show(); } };
  }
  function click() { try { if (window.snd && snd.click) snd.click(); } catch (e) {} }
  function gate(ok) { el('kynext').disabled = !ok; }
  function show() {
    var b = el('kyb'); el('kys').textContent = 'Step ' + (step + 1) + ' of ' + STEPS.length + ': ' + STEPS[step];
    el('kyp').style.width = (100 * step / STEPS.length) + '%'; el('kyback').style.visibility = step > 0 && step !== 4 ? '' : 'hidden';
    el('kynext').textContent = step === 8 ? 'Sign and submit' : 'Next'; el('kyn').textContent = ''; b.scrollTop = 0;
    if (step === 0) {
      b.innerHTML = '<h2>Before your first order</h2><p>Your team has advanced to the Live Trading Round. Your trading capital is provided by a <b>third-party brokerage</b> (the "Introducing Broker"), which extends credit to your team account.</p>' +
        '<p>Before you can place an order, we are required to verify your identity, run background checks, assess whether leveraged products are appropriate for you, and obtain your digital signature on the Client Agreement.</p>' +
        '<p>This usually takes 3&ndash;5 minutes.</p><p class="note">Average completion time for Pemberton Cup participants: 41 minutes. Your order has been saved and will be sent when you finish.</p>';
      gate(true);
    } else if (step === 1) {
      var R = ['I understand that leveraged trading is high risk and that I can lose all of the capital in my account.', 'I understand that I can lose more than the capital in my account, and that I will owe any shortfall.',
        'I understand that the capital in my account is provided on credit by a third-party brokerage and must be repaid.', 'I understand that past performance is not a reliable indicator of future results.',
        'I understand that I should not trade with money I cannot afford to lose, including money that is not mine.', 'I understand that electric cats are not a recognised asset class.'];
      b.innerHTML = '<h2>Risk acknowledgement</h2><p>Please confirm each of the following statements.</p>' + R.map(function (t) { return '<label class="ck"><input type="checkbox" class="kr"> ' + t + '</label>'; }).join('');
      var cs = b.querySelectorAll('.kr'), upd = function () { gate([].every.call(cs, function (c) { return c.checked; })); };
      [].forEach.call(cs, function (c) { c.onchange = upd; }); upd();
    } else if (step === 2) {
      var opt = function (a, sel) { return a.map(function (o) { return '<option' + (o === sel ? ' selected' : '') + '>' + o + '</option>'; }).join(''); };
      b.innerHTML = '<h2>Personal details</h2><p>As shown on your passport or national identity document.</p><div class="fg">' +
        '<div class="full"><label>Full legal name<input type="text" id="kname" value="' + (data.name || '').replace(/"/g, '') + '"></label></div>' +
        '<div><label>Date of birth<input type="date" id="kdob" value="' + (data.dob || '') + '"></label></div>' +
        '<div><label>Country of citizenship<select id="kcit">' + opt(['New Zealand', 'United Kingdom', 'Australia', 'Other'], data.cit || 'New Zealand') + '</select></label></div>' +
        '<div><label>Country of residence<select id="kres">' + opt(['United Kingdom', 'New Zealand', 'Australia', 'Other'], data.res || 'United Kingdom') + '</select></label></div>' +
        '<div><label>Occupation<select id="kocc">' + opt(['Professional trader', 'Business consultant', 'Dairy industry', 'Electric cat programmer', 'Other'], data.occ || 'Professional trader') + '</select></label></div>' +
        '<div class="full"><label>Residential address<textarea id="kaddr" rows="2">' + (data.addr || '') + '</textarea></label></div>' +
        '<div class="full"><label>Source of funds<select id="ksrc">' + opt(['Employment income', 'Savings', 'Inheritance', 'Electric cat resale', 'A brokerage gave it to me'], data.src || 'A brokerage gave it to me') + '</select></label></div></div>';
      var f = ['kname', 'kdob', 'kaddr'], u2 = function () { data.name = el('kname').value; data.dob = el('kdob').value; data.addr = el('kaddr').value; data.cit = el('kcit').value; data.res = el('kres').value; data.occ = el('kocc').value; data.src = el('ksrc').value;
        gate(f.every(function (i) { return el(i).value.trim(); })); };
      ['kname', 'kdob', 'kaddr', 'kcit', 'kres', 'kocc', 'ksrc'].forEach(function (i) { el(i).oninput = u2; el(i).onchange = u2; }); u2();
    } else if (step === 3) {
      b.innerHTML = '<h2>Declarations</h2><p>Please answer every question truthfully. False declarations may be reported to the relevant authorities.</p>' +
        DECL.map(function (q, i) { return '<div class="q" id="kq' + i + '"><div>' + q[0] + '</div><div class="yn"><label><input type="radio" name="kd' + i + '" value="Yes"> Yes</label><label><input type="radio" name="kd' + i + '" value="No"> No</label></div>' +
          '<div class="err">' + (i === 9 ? 'Incorrect. Please try again.' : 'We are unable to open an account with this answer. Please select a different answer.') + '</div></div>'; }).join('');
      var u3 = function () { var ok = true;
        DECL.forEach(function (q, i) { var c = b.querySelector('input[name=kd' + i + ']:checked'); var bad = c && q[1] && c.value !== q[1]; el('kq' + i).classList.toggle('bad', !!bad); if (!c || bad) ok = false; });
        gate(ok); };
      [].forEach.call(b.querySelectorAll('input[type=radio]'), function (x) { x.onchange = u3; }); u3();
    } else if (step === 4) {
      var C = [['Identity verification (document and liveness)', 'VERIFIED', 'ok'], ['Global sanctions lists (OFAC, UN, EU, HM Treasury)', 'CLEAR', 'ok'], ['Politically Exposed Persons database', 'CLEAR', 'ok'],
        ['Credit reference agencies', 'CLEAR', 'ok'], ['Interpol notices', 'CLEAR', 'ok'], ['Adverse media screening', '1 MATCH (birthday) &mdash; DISMISSED', 'wa'],
        ['National Rug Registry', '1 MATCH (Persian, 2&times;3 m) &mdash; RESOLVED', 'wa'], ['NZ Electric Cat Authority register', 'ZAP-412 FOUND &mdash; NOTED', 'wa'],
        ['Contacting your mum for a reference', 'NO ANSWER &mdash; SKIPPED', 'wa'], ['Source of funds', 'A BROKERAGE &mdash; ACCEPTED', 'ok']];
      b.innerHTML = '<h2>Background checks</h2><p>Please do not close this window.</p><div class="chk" id="kchk"></div>';
      gate(false); el('kyn').textContent = 'Running checks...';
      var k = 0, box = el('kchk');
      (function next() {
        if (step !== 4) return;
        if (k >= C.length) { el('kyn').textContent = 'All checks complete.'; gate(true); return; }
        var row = document.createElement('div'); row.innerHTML = '&#9675; ' + C[k][0] + ' ... '; box.appendChild(row);
        var c = C[k]; setTimeout(function () { row.innerHTML = '&#10003; ' + c[0] + ' ... <span class="' + c[2] + '">' + c[1] + '</span>'; k++; setTimeout(next, 250); }, 500 + Math.random() * 700);
      })();
    } else if (step === 5) {
      var M = [['A position at 1000x leverage moves 0.1% against you. What happens?', ['Nothing', 'I lose my entire margin', 'I lose 0.1%', 'I gain more leverage']],
        ['What is a margin call?', ['A demand for more collateral', 'A phone call from my margin', 'A type of dance', 'A call from Mum']],
        ['Which of these is the safest investment?', ['Government bonds', 'A diversified index fund', 'One stock at 1000x leverage', 'Rugs']]];
      b.innerHTML = '<h2>Appropriateness assessment</h2><p>We are required to assess your knowledge and experience of leveraged products.</p>' +
        M.map(function (q, i) { return '<div class="mcq"><b>' + (i + 1) + '. ' + q[0] + '</b>' + q[1].map(function (o) { return '<label><input type="radio" name="km' + i + '"> ' + o + '</label>'; }).join('') + '</div>'; }).join('') + '<div id="kres5"></div>';
      var u5 = function () { var all = M.every(function (q, i) { return b.querySelector('input[name=km' + i + ']:checked'); });
        el('kres5').innerHTML = all ? '<div class="good"><b>Score: 3 / 3.</b> Your answers indicate that leveraged products are appropriate for you. Your results have been rounded up.</div>' : ''; gate(!!all); };
      [].forEach.call(b.querySelectorAll('input[type=radio]'), function (x) { x.onchange = u5; }); u5();
    } else if (step === 6) {
      b.innerHTML = '<h2>Tax self-certification (FATCA / CRS)</h2><div class="fg"><div class="full"><label>Tax identification number (optional)<input type="text" id="ktin" placeholder="NZ IRD number or UK UTR"></label></div></div>' +
        '<label class="ck"><input type="checkbox" class="kt"> I certify that I am not a United States citizen or a United States person for tax purposes.</label>' +
        '<label class="ck"><input type="checkbox" class="kt"> I certify that the tax residence information I have provided is correct, and I will notify the Desk within 30 days of any change.</label>' +
        '<label class="ck"><input type="checkbox" class="kt"> I understand that losses on this account are not tax deductible, are not anything deductible, and remain owed.</label>';
      var ts = b.querySelectorAll('.kt'), u6 = function () { gate([].every.call(ts, function (c) { return c.checked; })); };
      [].forEach.call(ts, function (c) { c.onchange = u6; }); u6();
    } else if (step === 7) {
      var html = makeDoc();
      b.innerHTML = '<h2>Client Agreement</h2><p>Please read the entire Client Agreement (' + docWords.toLocaleString() + ' words). You must scroll to the end before you can accept.</p>' +
        '<div class="doc" id="kdoc">' + html + '</div><div class="rd" id="krd">Read: 0%</div>' +
        '<label class="ck"><input type="checkbox" id="kag" disabled> I have read, understood and agree to the Client Agreement and Terms of Business, including all Schedules.</label>';
      var d = el('kdoc'), seen = 0;
      d.onscroll = function () { if (!el('krd')) return; var p = Math.min(100, Math.round(100 * (d.scrollTop + d.clientHeight) / d.scrollHeight)); if (p > seen) seen = p;
        el('krd').textContent = 'Read: ' + seen + '%' + (seen >= 99 ? ' (complete)' : ''); if (seen >= 99) el('kag').disabled = false; };
      el('kag').onchange = function () { gate(this.checked); }; gate(false);
    } else if (step === 8) {
      var now = new Date();
      b.innerHTML = '<h2>Digital signature</h2><p>Sign below with your mouse or finger. By signing you execute the Client Agreement as a deed.</p><canvas id="ksig"></canvas>' +
        '<div style="display:flex;justify-content:space-between;margin:4px 0 10px"><span class="note">Signature of the Participant</span><a href="#" id="kclr" style="font-size:12px">Clear</a></div>' +
        '<div class="fg"><div><label>Type your full legal name<input type="text" id="ksn" value=""></label></div><div><label>Date<input type="text" value="' + now.toLocaleDateString('en-GB') + '" disabled></label></div></div>';
      var cv = el('ksig'), cx = cv.getContext('2d'), drawn = 0, last = null;
      var fit = function () { var w = cv.clientWidth, h = cv.clientHeight; cv.width = w * 2; cv.height = h * 2; cx.scale(2, 2); cx.lineWidth = 2.2; cx.lineCap = 'round'; cx.strokeStyle = '#0b2a6b'; drawn = 0; };
      fit();
      var pt = function (e) { var q = cv.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
      var u8 = function () { gate(drawn > 60 && el('ksn').value.trim().length > 1); };
      cv.onpointerdown = function (e) { last = pt(e); cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = function (e) { if (!last) return; var p = pt(e); cx.beginPath(); cx.moveTo(last[0], last[1]); cx.lineTo(p[0], p[1]); cx.stroke(); drawn += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; u8(); };
      cv.onpointerup = cv.onpointercancel = function () { last = null; };
      el('kclr').onclick = function (e) { e.preventDefault(); cx.clearRect(0, 0, cv.width, cv.height); drawn = 0; u8(); };
      el('ksn').oninput = u8; u8();
    }
  }
  function sign() {
    var b = el('kyb'), name = el('ksn').value.trim(), env = 'PCM-' + Math.random().toString(16).slice(2, 10).toUpperCase() + '-' + Math.random().toString(16).slice(2, 6).toUpperCase();
    el('kyp').style.width = '100%'; gate(false); el('kyback').style.visibility = 'hidden';
    var L = ['Applying digital signature (SHA-256)', 'Timestamping with a trusted authority', 'Sealing the Client Agreement', 'Notifying the Introducing Broker', 'Activating your account'];
    b.innerHTML = '<h2>Submitting</h2><div class="chk" id="ksub"></div>'; var k = 0;
    (function next() {
      if (k >= L.length) {
        try { localStorage.setItem('cup_kyc', JSON.stringify({ ts: Date.now(), name: name, env: env })); } catch (e) {}
        b.innerHTML = '<h2>Account approved</h2><div class="good"><p><b>Signed by ' + name.replace(/</g, '&lt;') + '</b> at ' + new Date().toLocaleTimeString('en-GB') + '.</p><p>Envelope ID: <b>' + env + '</b><br>Document: Client Agreement and Terms of Business, v41.2 (' + docWords.toLocaleString() + ' words)</p><p>Your account is now active. Good luck.</p></div>';
        el('kynext').textContent = 'Start trading'; gate(true);
        el('kynext').onclick = function () { click(); root.style.display = 'none'; var cb = onDone; onDone = null; if (cb) cb(); };
        return;
      }
      var row = document.createElement('div'); row.innerHTML = '&#9675; ' + L[k] + ' ...'; el('ksub').appendChild(row);
      setTimeout(function () { row.innerHTML = '&#10003; ' + L[k] + ' ... <span class="ok">DONE</span>'; k++; setTimeout(next, 200); }, 600);
    })();
  }
  function run(cb) {
    onDone = cb; if (!root) build(); step = 0; root.style.display = 'grid'; show();
    if (run.n++) el('kyn').textContent = 'Your saved progress has expired. Please start again.';
  }
  run.n = 0;
  window.KYC = { done: done, run: run };
})();
