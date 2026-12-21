// ---- Helpers ----------------------------------------------------------------
function getLE(code, year, gender) {
  const d = LE_DATA[code];
  if (!d) return 72;
  const data = d[gender];
  const years = Object.keys(data).map(Number).sort((a,b)=>a-b);
  if (year <= years[0]) return data[years[0]];
  if (year >= years[years.length-1]) return data[years[years.length-1]];
  for (let i = 0; i < years.length - 1; i++) {
    if (year >= years[i] && year <= years[i+1]) {
      const t = (year - years[i]) / (years[i+1] - years[i]);
      return data[years[i]] + t * (data[years[i+1]] - data[years[i]]);
    }
  }
  return 72;
}

function avgLE(code, fromYear, toYear, gender) {
  let sum = 0, count = 0;
  for (let y = fromYear; y <= toYear; y++) {
    sum += getLE(code, y, gender);
    count++;
  }
  return count > 0 ? sum / count : 72;
}

// ---- Build select options ----
function buildOptions() {
  const countries = [];
  const states = [];
  for (const [code, d] of Object.entries(LE_DATA)) {
    (d.group === 'us-state' ? states : countries).push([code, d.name]);
  }
  countries.sort((a,b) => a[1].localeCompare(b[1]));
  states.sort((a,b) => a[1].localeCompare(b[1]));

  let html = '<optgroup label="Countries">';
  html += countries.map(([c,n]) => `<option value="${c}">${n}</option>`).join('');
  html += '</optgroup><optgroup label="US States">';
  html += states.map(([c,n]) => `<option value="${c}">${n}</option>`).join('');
  html += '</optgroup>';
  return html;
}

const countryOptions = buildOptions();
let periodCount = 0;
let currentMode = 'multi';
let savedMultiHTML = '';
let savedPeriodCount = 0;
let savedSelects = [];
let savedFroms = [];
let savedTos = [];
let lastResults = null; // stores last calculation for PDF

// ---- Mode management --------------------------------------------------------
function setMode(mode) {
  // Save multi-mode state before switching away
  if (currentMode === 'multi' && mode === 'single') {
    savedMultiHTML = document.getElementById('periods-list').innerHTML;
    savedPeriodCount = periodCount;
    savedSelects = [...document.querySelectorAll('#periods-list .p-country')].map(s => s.value);
    savedFroms = [...document.querySelectorAll('#periods-list .p-from')].map(s => s.value);
    savedTos = [...document.querySelectorAll('#periods-list .p-to')].map(s => s.value);
  }

  currentMode = mode;
  document.getElementById('btn-single').classList.toggle('active', mode === 'single');
  document.getElementById('btn-multi').classList.toggle('active', mode === 'multi');
  document.getElementById('single-hint').hidden = mode !== 'single';
  document.getElementById('single-hint-inline').hidden = mode !== 'single';
  document.getElementById('btn-add-period').hidden = mode === 'single';

  const list = document.getElementById('periods-list');
  document.getElementById('results').style.display = 'none';
  document.getElementById('error-msg').style.display = 'none';

  const title = document.getElementById('periods-card-title');
  if (mode === 'single') {
    title.textContent = 'Where you live';
    list.innerHTML = '';
    periodCount = 0;
    addPeriod('US', '', '', true);
  } else {
    title.textContent = 'Places / periods lived in';
    if (savedMultiHTML) {
      list.innerHTML = savedMultiHTML;
      periodCount = savedPeriodCount;
      // Restore select and input values
      const sels = list.querySelectorAll('.p-country');
      const froms = list.querySelectorAll('.p-from');
      const tos = list.querySelectorAll('.p-to');
      savedSelects.forEach((v, i) => { if (sels[i]) sels[i].value = v; });
      savedFroms.forEach((v, i) => { if (froms[i]) froms[i].value = v; });
      savedTos.forEach((v, i) => { if (tos[i]) tos[i].value = v; });
    } else {
      list.innerHTML = '';
      periodCount = 0;
      addPeriod('US', '', '');
    }
  }
}

// ---- Period rows ------------------------------------------------------------
function addPeriod(country='US', from='', to='', isSingle=false) {
  // A new period starts in the year the previous one ended
  if (!isSingle && from === '') {
    const prevTos = document.querySelectorAll('#periods-list .p-to');
    const lastTo = prevTos.length ? prevTos[prevTos.length - 1].value : '';
    if (lastTo) from = lastTo;
  }
  periodCount++;
  const id = periodCount;
  const div = document.createElement('div');
  div.className = 'period-row';
  div.id = `period-${id}`;

  if (isSingle) {
    div.innerHTML = `
      <div class="form-group wide">
        <label>Country or US State</label>
        <select class="p-country">${countryOptions}</select>
      </div>
      <p style="font-size:0.82rem;color:var(--fg2);margin:0;padding:0.25rem 0;flex-basis:100%;">
        Years will be filled automatically from your birth year to now.
      </p>`;
  } else {
    div.innerHTML = `
      <div class="form-group wide">
        <label>Country or US State</label>
        <select class="p-country">${countryOptions}</select>
      </div>
      <div class="form-group">
        <label>From year</label>
        <input type="number" class="p-from" min="1900" max="2026" placeholder="e.g. 1990" value="${from}">
      </div>
      <div class="form-group">
        <label>To year</label>
        <input type="number" class="p-to" min="1900" max="2026" placeholder="e.g. 2005" value="${to}">
      </div>
      <button class="btn-remove" onclick="removePeriod(${id})" title="Remove">✕</button>`;
  }

  if (country) {
    // set after render
    setTimeout(() => {
      const sel = div.querySelector('.p-country');
      if (sel) sel.value = country;
    }, 0);
  }
  document.getElementById('periods-list').appendChild(div);
}

function removePeriod(id) {
  const el = document.getElementById(`period-${id}`);
  if (el) el.remove();
}

// ---- Validation & calculation -----------------------------------------------
function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.style.display = msg ? 'block' : 'none';
}

function calculate() {
  showError('');
  const birthYear = parseInt(document.getElementById('birth-year').value);
  const gender = document.getElementById('gender').value;
  const currentYear = parseInt(document.getElementById('current-year').value);

  if (!birthYear || birthYear < 1900 || birthYear > 2020) {
    showError('Please enter a valid birth year (1900–2020).'); return;
  }
  if (!currentYear || currentYear <= birthYear) {
    showError('Current year must be after birth year.'); return;
  }

  const rows = document.querySelectorAll('.period-row');
  if (rows.length === 0) { showError('Add at least one location.'); return; }

  const periods = [];
  for (const row of rows) {
    const code = row.querySelector('.p-country').value;
    let from, to;

    if (currentMode === 'single') {
      from = birthYear;
      to = currentYear;
    } else {
      from = parseInt(row.querySelector('.p-from').value);
      to   = parseInt(row.querySelector('.p-to').value);
      if (!from || !to) { showError('Please fill in all year fields.'); return; }
      if (from >= to)   { showError(`"From" year (${from}) must be smaller than "To" year (${to}).`); return; }
      if (from > currentYear){ showError(`"From" year (${from}) cannot be larger than the current year (${currentYear}).`); return; }
      if (to > currentYear){ showError(`"To" year (${to}) cannot be larger than the current year (${currentYear}).`); return; }
      if (to < birthYear)  { showError(`"To" year (${to}) cannot be before your birth year (${birthYear}).`); return; }
    }
    periods.push({ code, from, to });
  }

  // Periods must run from birth to today with no gaps or overlaps:
  // each period starts in the year the previous one ended.
  periods.sort((a, b) => a.from - b.from);
  if (currentMode === 'multi') {
    let expected = birthYear;
    for (let i = 0; i < periods.length; i++) {
      const p = periods[i];
      if (p.from !== expected) {
        showError(i === 0
          ? `Your first period should start in your birth year (${birthYear}).`
          : `Each period should start in the year the previous one ended. Please check the years between ${Math.min(expected, p.from)} and ${Math.max(expected, p.from)}.`);
        return;
      }
      expected = p.to;
    }
    if (expected !== currentYear) {
      showError(`Your last period should end in the current year (${currentYear}).`); return;
    }
  }

  const chronoAge = currentYear - birthYear;

  // Reference = the country you live in now (the last period).
  // Years there count one for one; earlier periods are converted into its life expectancy.
  const currentCode = periods[periods.length - 1].code;
  const refLE = getLE(currentCode, currentYear, gender);
  const details = [];

  for (const p of periods) {
    const years = p.to - p.from;
    const isCurrent = p.code === currentCode;
    const le = isCurrent ? refLE : avgLE(p.code, p.from, p.to - 1, gender);
    details.push({ code: p.code, name: LE_DATA[p.code]?.name ?? p.code, from: p.from, to: p.to, years, le, isCurrent });
  }

  for (const d of details) {
    d.fractionUsed = d.years / d.le;
    d.relYears = d.isCurrent ? d.years : Math.round(d.years * refLE / d.le * 10) / 10;
  }

  // Relative age = sum of the relative years shown in the table
  const relativeAge = Math.round(details.reduce((s, d) => s + d.relYears, 0) * 10) / 10;
  const ageDiff = Math.round((relativeAge - chronoAge) * 10) / 10;

  // Single-mode only: average life expectancy over your years (for the "Lifespan used" tile)
  const avgLEall = currentMode === 'single'
    ? avgLE(periods[0].code, birthYear, currentYear - 1, gender)
    : null;

  // ── Stat tiles ──
  const statRow = document.getElementById('stat-row');
  const diffColor = ageDiff > 1 ? 'warn' : ageDiff < -1 ? 'accent' : '';
  const diffSign  = ageDiff >= 0 ? '+' : '';

  // Single-mode: show fraction of lifespan used as an extra tile
  const fracUsed = currentMode === 'single' ? Math.round((chronoAge / avgLEall) * 1000) / 10 : 0;
  const extraTile = currentMode === 'single'
    ? `<div class="stat-tile gold">
        <div class="stat-label">Life expectancy used</div>
        <div class="stat-value gold">${fracUsed}%</div>
        <div class="stat-sub">of your expected ${Math.round(avgLEall)} years</div>
       </div>`
    : '';

  statRow.style.gridTemplateColumns = 'repeat(auto-fit, minmax(160px, 1fr))';
  statRow.innerHTML = `
    <div class="stat-tile">
      <div class="stat-label">Chronological age</div>
      <div class="stat-value">${chronoAge}</div>
      <div class="stat-sub">years since birth</div>
    </div>
    <div class="stat-tile ${diffColor || 'accent'}">
      <div class="stat-label">Relative age</div>
      <div class="stat-value ${diffColor || 'accent'}">${relativeAge}</div>
      <div class="stat-sub">adjusted for life expectancy</div>
    </div>
    <div class="stat-tile ${ageDiff > 1 ? 'warn' : ageDiff < -1 ? 'accent' : ''}">
      <div class="stat-label">Difference</div>
      <div class="stat-value ${ageDiff > 1 ? 'warn' : ageDiff < -1 ? 'accent' : ''}">${diffSign}${ageDiff}</div>
      <div class="stat-sub">${ageDiff > 0 ? 'older than calendar says' : ageDiff < 0 ? 'younger than calendar says' : 'same as calendar'}</div>
    </div>
    ${extraTile}`;

  // ── Breakdown table ──
  const tbody = document.getElementById('breakdown-body');
  const totalFrac = details.reduce((s,d) => s + d.fractionUsed, 0);
  tbody.innerHTML = details.map(d => {
    const barW = Math.round((d.fractionUsed / totalFrac) * 100);
    return `<tr>
      <td>${d.name}<br><span style="color:var(--fg2);font-size:0.78rem">${d.from}–${d.to}</span></td>
      <td>${d.years}</td>
      <td>${Math.round(d.le)} yrs</td>
      <td>${Math.round(d.relYears * 10)/10}</td>
      <td class="bar-cell"><div class="bar-track"><div class="bar-fill" style="width:${barW}%"></div></div></td>
    </tr>`;
  }).join('');

  // ── Compensation (multi-mode only) ──
  const compCard = document.getElementById('comp-card');
  if (currentMode === 'single') {
    compCard.hidden = true;
  } else {
    compCard.hidden = false;
    const compGrid = document.getElementById('comp-grid');
    const homeLE = refLE;
    const compCards = details.map(d => {
      if (Math.abs(d.le - homeLE) < 0.5) return '';
      const factor = homeLE / d.le;
      const pctMore = Math.round((factor - 1) * 100);
      if (pctMore <= 0) return '';
      return `<div class="comp-card">
        <h4>${d.name} (${d.from}–${d.to})</h4>
        <div class="comp-val" style="color:var(--warn)">${factor.toFixed(2)}×</div>
        <p>Life expectancy ${Math.round(d.le)} vs ${Math.round(homeLE)} yrs.<br>
           Each year lived = <strong>${pctMore}% more</strong> of life expectancy than your current place of living.</p>
      </div>`;
    }).filter(Boolean).join('');
    compGrid.innerHTML = compCards ||
      `<p style="color:var(--fg2);font-size:0.9rem">No significant life expectancy differences between the locations in your profile.</p>`;
  }

  // Store results for PDF
  lastResults = { chronoAge, relativeAge, ageDiff, avgLEall, details, mode: currentMode };

  document.getElementById('results').style.display = 'block';
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- Step 1: Sign up / Log in (Firebase Authentication) ----------------------
// Paste the config from Firebase Console > Project settings > Your apps > Web app.
// While apiKey is empty the sign-in box shows a setup notice.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBzxPrZMo27L1sDmWP8xMxsUuZbP6t7d3o',
  authDomain: 'lifeayge.firebaseapp.com',
  projectId: 'lifeayge',
  appId: '1:246330500665:web:9721e2d908db6aa5fd8fe8'
};
const SIGNUP_ENDPOINT = 'https://formspree.io/f/mljnepab';   // counts each verified user once
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
let authMode = 'signup', auth = null;

function gateStatus(msg, bad) {
  const s = document.getElementById('gate-status');
  s.textContent = msg || '';
  s.style.color = bad ? 'var(--warn)' : 'var(--fg2)';
}
function authError(e) {
  const m = {
    'auth/email-already-in-use': 'That email already has an account. Use Log in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password must be at least 8 characters.',
    'auth/invalid-credential': 'Email or password is not correct.',
    'auth/wrong-password': 'Email or password is not correct.',
    'auth/user-not-found': 'Email or password is not correct.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/popup-closed-by-user': 'Google sign-in was closed. Please try again.',
    'auth/network-request-failed': 'Network problem. Please check your connection.'
  };
  gateStatus(m[e && e.code] || 'Something went wrong. Please try again.', true);
}

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById('tab-signup').classList.toggle('active', mode === 'signup');
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('btn-gate').textContent = mode === 'signup' ? 'Create account' : 'Log in';
  document.getElementById('subscribe-row').hidden = mode !== 'signup';
  document.getElementById('privacy-note').hidden = mode !== 'signup';
  document.getElementById('forgot-row').hidden = mode !== 'login';
  document.getElementById('pass-hint').hidden = mode !== 'signup';
  // Rebuild the password box so the browser re-reads whether it is a new-password
  // field (sign up) or a login field (offers the saved password).
  const oldPass = document.getElementById('gate-pass');
  const newPass = oldPass.cloneNode(false);
  newPass.value = '';
  newPass.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  oldPass.replaceWith(newPass);
  document.getElementById('gate-email').autocomplete = mode === 'signup' ? 'email' : 'username';
  gateStatus('');
}

function showGate(which) {           // 'form' | 'verify'
  document.getElementById('auth-main').hidden = which !== 'form';
  document.getElementById('verify-box').hidden = which !== 'verify';
}
function unlock(user) {
  document.getElementById('gate').hidden = true;
  document.getElementById('calc-app').hidden = false;
  document.getElementById('signed-in').textContent = 'Signed in as ' + user.email;
}
function signOut(e) {
  if (e) e.preventDefault();
  // Reload after signing out so every entry and result is cleared for the next person.
  const done = function () { location.reload(); };
  if (auth) auth.signOut().then(done, done); else done();
}

async function countUser(user, method) {
  // One entry per verified user, ever (remembered per account in this browser).
  const key = 'lifeayge_counted_' + user.uid;
  if (LS.get(key)) return;
  try {
    await fetch(SIGNUP_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ email: user.email, method, subscribe: LS.get('lifeayge_sub') || 'no', source: 'lifeayge.com' })
    });
    LS.set(key, '1');
  } catch {}
}

function afterSignIn(user, method) {
  if (user.emailVerified) { countUser(user, method); unlock(user); }
  else {
    document.getElementById('verify-email').textContent = user.email;
    showGate('verify'); gateStatus('');
  }
}

async function submitAuth(e) {
  e.preventDefault();
  if (!auth) return false;
  const email = document.getElementById('gate-email').value.trim();
  const pass = document.getElementById('gate-pass').value;
  if (pass.length < 8) { gateStatus('Password must be at least 8 characters.', true); return false; }
  gateStatus('One moment...');
  try {
    if (authMode === 'signup') {
      LS.set('lifeayge_sub', document.getElementById('subscribe-check').checked ? 'yes' : 'no');
      const cred = await auth.createUserWithEmailAndPassword(email, pass);
      await cred.user.sendEmailVerification();
      afterSignIn(cred.user, 'email');
    } else {
      const cred = await auth.signInWithEmailAndPassword(email, pass);
      afterSignIn(cred.user, 'email');
    }
  } catch (err) { authError(err); }
  return false;
}

async function googleSignIn() {
  if (!auth) return;
  try {
    const cred = await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    afterSignIn(cred.user, 'google');
  } catch (err) { authError(err); }
}
async function checkVerified() {
  const u = auth && auth.currentUser;
  if (!u) return;
  await u.reload();
  if (u.emailVerified) afterSignIn(u, 'email');
  else gateStatus('Not verified yet. Please click the link in the email we sent.', true);
}
async function resendVerification(e) {
  e.preventDefault();
  try { await auth.currentUser.sendEmailVerification(); gateStatus('Verification link sent again.'); }
  catch (err) { authError(err); }
}
async function forgotPassword(e) {
  e.preventDefault();
  const email = document.getElementById('gate-email').value.trim();
  if (!email) { gateStatus('Enter your email above first.', true); return; }
  try { await auth.sendPasswordResetEmail(email); gateStatus('If that email has an account, a reset link is on its way.'); }
  catch (err) { authError(err); }
}

function loadScript(src) {
  return new Promise(function (ok, fail) {
    var s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
  });
}

async function initGate() {
  setAuthMode('signup');
  if (!window.firebase) {   // first source blocked or failed: try a second one
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-app-compat.js');
      await loadScript('https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-auth-compat.js');
    } catch (e) {}
  }
  if (!FIREBASE_CONFIG.apiKey || !window.firebase) {
    gateStatus('Sign-in could not load. Please turn off ad or privacy blockers for this site and refresh.', true);
    document.getElementById('btn-gate').disabled = true;
    document.getElementById('btn-google').disabled = true;
    return;
  }
  firebase.initializeApp(FIREBASE_CONFIG);
  auth = firebase.auth();
  auth.onAuthStateChanged(u => { if (u && u.emailVerified) { countUser(u, 'returning'); unlock(u); } });
}

// ---- PDF generation ---------------------------------------------------------
function downloadPDF() {
  if (!lastResults) { alert('Please calculate your results first.'); return; }
  const { chronoAge, relativeAge, ageDiff, avgLEall, details, mode } = lastResults;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });

  const accent = [61, 90, 241];
  const dark   = [26, 31, 58];
  const gray   = [100, 110, 140];
  const lgray  = [220, 225, 235];
  const W = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = 48;

  // Header band
  doc.setFillColor(...accent);
  doc.rect(0, 0, W, 70, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('LifeAyge Report', margin, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('lifeayge.com  ·  Generated ' + new Date().toLocaleDateString(), margin, 50);
  y = 100;

  // Summary tiles
  const tiles = [
    { label: 'Chronological Age', value: String(chronoAge) },
    { label: 'Relative Age',      value: String(relativeAge) },
    { label: ageDiff >= 0 ? 'Older by' : 'Younger by', value: (ageDiff >= 0 ? '+' : '') + ageDiff },
  ];
  if (mode === 'single') tiles.push({ label: 'Life Expectancy', value: Math.round(avgLEall) + ' yrs' });
  const tileGap = 12;
  const tileW = (W - margin * 2 - tileGap * (tiles.length - 1)) / tiles.length;
  tiles.forEach((t, i) => {
    const x = margin + i * (tileW + tileGap);
    doc.setFillColor(...lgray);
    doc.roundedRect(x, y, tileW, 54, 4, 4, 'F');
    doc.setTextColor(...gray);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(t.label, x + tileW / 2, y + 16, { align: 'center' });
    doc.setTextColor(...accent);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(t.value, x + tileW / 2, y + 38, { align: 'center' });
  });
  y += 84;

  // Breakdown table
  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Breakdown by Place / Period', margin, y);
  y += 16;

  // Table header
  const cols = [
    { label: 'Place',              x: margin,       w: 160 },
    { label: 'Years Lived',          x: margin + 165, w: 65  },
    { label: 'Life Expectancy',      x: margin + 235, w: 100 },
    { label: 'Relative Years',       x: margin + 340, w: 80  },
  ];
  doc.setFillColor(...accent);
  doc.rect(margin, y, W - margin * 2, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  cols.forEach(c => doc.text(c.label, c.x + 4, y + 13));
  y += 20;

  details.forEach((d, i) => {
    if (i % 2 === 0) { doc.setFillColor(240, 242, 248); doc.rect(margin, y, W - margin * 2, 20, 'F'); }
    doc.setTextColor(...dark);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${d.name} (${d.from}–${d.to})`, cols[0].x + 4, y + 13);
    doc.text(String(d.years),                  cols[1].x + 4, y + 13);
    doc.text(Math.round(d.le) + ' yrs',        cols[2].x + 4, y + 13);
    doc.text(String(Math.round(d.relYears * 10) / 10), cols[3].x + 4, y + 13);
    y += 20;
  });
  y += 20;

  // Footer
  doc.setDrawColor(...lgray);
  doc.line(margin, y, W - margin, y);
  y += 12;
  doc.setTextColor(...gray);
  doc.setFontSize(8);
  doc.text('For informational purposes only. lifeayge.com', margin, y);
  y += 14;
  doc.text(doc.splitTextToSize('LifeAyge calculates your relative age using only historical life expectancy statistics for the places and years in which you have lived. It does not take into account your personal health, medical history, genetics or lifestyle. The result is for general information only and is not a medical assessment or a prediction of your own life expectancy.', W - margin * 2), margin, y);

  doc.save('LifeAyge-Report.pdf');
}

// ---- Init -------------------------------------------------------------------
function init() {
  document.getElementById('current-year').value = new Date().getFullYear();
  setMode('multi');
}
window.addEventListener('load', initGate);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
