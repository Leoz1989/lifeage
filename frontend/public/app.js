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
    title.textContent = 'Countries / periods lived in';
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
      if (from > to)    { showError(`"From" year (${from}) must be smaller than "To" year (${to}).`); return; }
      if (from > currentYear){ showError(`"From" year (${from}) cannot be larger than the current year (${currentYear}).`); return; }
      if (to > currentYear){ showError(`"To" year (${to}) cannot be larger than the current year (${currentYear}).`); return; }
      if (to < birthYear)  { showError(`"To" year (${to}) cannot be before your birth year (${birthYear}).`); return; }
    }
    periods.push({ code, from, to });
  }

  const chronoAge = currentYear - birthYear;
  let totalLEWeighted = 0, totalYearsLived = 0;
  const details = [];

  for (const p of periods) {
    const from = Math.max(p.from, birthYear);
    const to   = Math.min(p.to,   currentYear);
    if (to < from) continue;
    const years = to - from + 1;
    const le = avgLE(p.code, from, to, gender);
    totalYearsLived += years;
    totalLEWeighted += le * years;
    details.push({ code: p.code, name: LE_DATA[p.code]?.name ?? p.code, from, to, years, le });
  }

  const avgLEall = totalYearsLived > 0 ? totalLEWeighted / totalYearsLived : 72;
  const refLE    = Math.max(...details.map(d => d.le));
  const relativeAge = Math.round(chronoAge / avgLEall * refLE * 10) / 10;
  const ageDiff = Math.round((relativeAge - chronoAge) * 10) / 10;

  for (const d of details) {
    d.fractionUsed = d.years / d.le;
    d.relYears = Math.round(d.fractionUsed * refLE * 10) / 10;
  }

  // ── Stat tiles ──
  const statRow = document.getElementById('stat-row');
  const diffColor = ageDiff > 1 ? 'warn' : ageDiff < -1 ? 'accent' : '';
  const diffSign  = ageDiff >= 0 ? '+' : '';

  // Single-mode: show fraction of lifespan used as an extra tile
  const fracUsed = Math.round((chronoAge / avgLEall) * 1000) / 10;
  const extraTile = currentMode === 'single'
    ? `<div class="stat-tile gold">
        <div class="stat-label">Lifespan used</div>
        <div class="stat-value gold">${fracUsed}%</div>
        <div class="stat-sub">of your expected ${Math.round(avgLEall)} years</div>
       </div>`
    : `<div class="stat-tile">
        <div class="stat-label">Effective life expectancy</div>
        <div class="stat-value">${Math.round(avgLEall)}</div>
        <div class="stat-sub">weighted across all countries</div>
       </div>`;

  statRow.innerHTML = `
    <div class="stat-tile">
      <div class="stat-label">Chronological age</div>
      <div class="stat-value">${chronoAge}</div>
      <div class="stat-sub">years since birth</div>
    </div>
    <div class="stat-tile ${diffColor || 'accent'}">
      <div class="stat-label">Relative age</div>
      <div class="stat-value ${diffColor || 'accent'}">${relativeAge}</div>
      <div class="stat-sub">life-expectancy adjusted</div>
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
           Each year worked = <strong>${pctMore}% more</strong> of lifespan than your reference country.</p>
      </div>`;
    }).filter(Boolean).join('');
    compGrid.innerHTML = compCards ||
      `<p style="color:var(--fg2);font-size:0.9rem">No significant life expectancy differences between the locations in your profile.</p>`;
  }

  document.getElementById('results').style.display = 'block';
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- Email report -----------------------------------------------------------
async function sendReport(e) {
  if (e) e.preventDefault();
  const email = document.getElementById('email-input').value.trim();
  const status = document.getElementById('email-status');

  if (!email) {
    status.textContent = 'Please enter your email address.';
    status.style.color = 'var(--warn)';
    return;
  }

  status.textContent = 'Sending...';
  status.style.color = 'var(--fg2)';

  try {
    const res = await fetch('https://formspree.io/f/mljnepab', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        email: email,
        subscribe: document.getElementById('subscribe-check').checked ? 'yes' : 'no',
        source: 'lifeayge.com'
      })
    });

    if (res.ok) {
      status.textContent = '✓ Got it! We\'ll email your report shortly.';
      status.style.color = 'var(--accent)';
      document.getElementById('email-input').value = '';
    } else {
      status.textContent = 'Something went wrong. Please try again.';
      status.style.color = 'var(--warn)';
    }
  } catch {
    status.textContent = 'Something went wrong. Please try again.';
    status.style.color = 'var(--warn)';
  }
}

// ---- Init -------------------------------------------------------------------
function init() {
  document.getElementById('current-year').value = new Date().getFullYear();
  setMode('multi');
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
