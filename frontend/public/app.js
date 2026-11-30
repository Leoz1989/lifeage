// ── Config ──
const API_BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:3001/api'
  : '/api'; // same origin in production

// ── Country selector options ──
const countryOptions = Object.entries(LE_DATA)
  .sort((a, b) => a[1].name.localeCompare(b[1].name))
  .map(([code, d]) => `<option value="${code}">${d.name}</option>`)
  .join('');

let periodCount = 0;
let lastResults = null;
let lastInput   = null;

// ── Init ──
document.getElementById('current-year').value = new Date().getFullYear();
addPeriod('UA', '1951', '1989');
addPeriod('US', '1990', String(new Date().getFullYear()));

// ── Period management ──
function addPeriod(country = '', from = '', to = '') {
  periodCount++;
  const id = periodCount;
  const div = document.createElement('div');
  div.className = 'period-row';
  div.id = `period-${id}`;
  div.innerHTML = `
    <div class="form-group wide">
      <label>Country</label>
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
    <button class="btn-remove" onclick="removePeriod(${id})" title="Remove">✕</button>
  `;
  if (country) div.querySelector('.p-country').value = country;
  document.getElementById('periods-list').appendChild(div);
}

function removePeriod(id) {
  document.getElementById(`period-${id}`)?.remove();
}

function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.style.display = msg ? 'block' : 'none';
}

// ── Calculation (runs client-side; also POSTs to backend for storage) ──
function calculate() {
  showError('');
  const birthYear   = parseInt(document.getElementById('birth-year').value);
  const gender      = document.getElementById('gender').value;
  const currentYear = parseInt(document.getElementById('current-year').value);

  if (!birthYear || birthYear < 1900 || birthYear > 2020) {
    showError('Please enter a valid birth year (1900–2020).'); return;
  }
  if (!currentYear || currentYear <= birthYear) {
    showError('Current year must be after birth year.'); return;
  }

  const rows = document.querySelectorAll('.period-row');
  if (!rows.length) { showError('Add at least one country period.'); return; }

  const periods = [];
  for (const row of rows) {
    const code = row.querySelector('.p-country').value;
    const from = parseInt(row.querySelector('.p-from').value);
    const to   = parseInt(row.querySelector('.p-to').value);
    if (!from || !to) { showError('Please fill in all year fields.'); return; }
    if (from > to)    { showError('"From" year must be ≤ "To" year.'); return; }
    if (to < birthYear) { showError(`Period ending in ${to} is before your birth year.`); return; }
    if (to > currentYear) { showError('"To" year cannot exceed the current year.'); return; }
    periods.push({ code, from, to });
  }

  // Client-side calculation
  const chronoAge = currentYear - birthYear;
  let totalLEWeighted = 0, totalYearsLived = 0;
  const details = [];

  for (const p of periods) {
    const from  = Math.max(p.from, birthYear);
    const to    = Math.min(p.to,   currentYear);
    if (to < from) continue;
    const years = to - from + 1;
    const le    = avgLE(p.code, from, to, gender);
    totalYearsLived += years;
    totalLEWeighted += le * years;
    details.push({ code: p.code, name: LE_DATA[p.code]?.name ?? p.code, from, to, years, le, fractionUsed: years / le });
  }

  const effectiveLE  = totalYearsLived > 0 ? totalLEWeighted / totalYearsLived : 72;
  // Reference = current country of residence (last period entered)
  const lastDetail   = details[details.length - 1];
  const referenceLE  = lastDetail ? lastDetail.le : effectiveLE;
  const relativeAge  = Math.round((chronoAge / effectiveLE) * referenceLE * 10) / 10;
  const ageDiff      = Math.round((relativeAge - chronoAge) * 10) / 10;
  for (const d of details) d.relYears = Math.round(d.fractionUsed * referenceLE * 10) / 10;

  lastResults = { chronoAge, relativeAge, ageDiff, effectiveLE: Math.round(effectiveLE * 10)/10, referenceLE: Math.round(referenceLE*10)/10, details };
  lastInput   = { birthYear, gender, currentYear, periods };

  renderResults(lastResults);

  // Fire-and-forget to backend (store, no email yet)
  fetch(`${API_BASE}/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ birthYear, gender, currentYear, periods }),
  }).catch(() => {}); // silent — backend is optional for the calculation
}

function renderResults({ chronoAge, relativeAge, ageDiff, effectiveLE, referenceLE, details }) {
  // Stat tiles
  const diffSign  = ageDiff >= 0 ? '+' : '';
  const diffClass = ageDiff > 1 ? 'lo' : ageDiff < -1 ? 'hi' : '';
  document.getElementById('stat-row').innerHTML = `
    <div class="stat-tile">
      <div class="stat-label">Chronological age</div>
      <div class="stat-value">${chronoAge}</div>
      <div class="stat-sub">years since birth</div>
    </div>
    <div class="stat-tile ${diffClass || 'hi'}">
      <div class="stat-label">Relative age</div>
      <div class="stat-value ${diffClass || 'hi'}">${relativeAge}</div>
      <div class="stat-sub">life-expectancy adjusted</div>
    </div>
    <div class="stat-tile ${diffClass}">
      <div class="stat-label">Difference</div>
      <div class="stat-value ${diffClass}">${diffSign}${ageDiff}</div>
      <div class="stat-sub">${ageDiff > 0 ? 'older than calendar says' : ageDiff < 0 ? 'younger than calendar says' : 'matches calendar'}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-label">Your effective life expectancy</div>
      <div class="stat-value">${effectiveLE}</div>
      <div class="stat-sub">weighted by years in each country</div>
    </div>
  `;

  // Breakdown table
  const totalFrac = details.reduce((s, d) => s + d.fractionUsed, 0);
  document.getElementById('breakdown-body').innerHTML = details.map(d => {
    const barW = Math.round((d.fractionUsed / totalFrac) * 100);
    return `
      <tr>
        <td>${d.name}<br><span style="color:var(--fg2);font-size:.78rem">${d.from}–${d.to}</span></td>
        <td>${d.years}</td>
        <td>${Math.round(d.le)} yrs</td>
        <td>${d.relYears}</td>
        <td class="bar-cell"><div class="bar-track"><div class="bar-fill" style="width:${barW}%"></div></div></td>
      </tr>`;
  }).join('');

  // Compensation
  const compPeriods = details.filter(d => referenceLE - d.le > 0.5);
  document.getElementById('comp-grid').innerHTML = compPeriods.length
    ? compPeriods.map(d => {
        const factor  = referenceLE / d.le;
        const pctMore = Math.round((factor - 1) * 100);
        return `
          <div class="comp-card">
            <h4>${d.name} (${d.from}–${d.to})</h4>
            <div class="comp-val">${factor.toFixed(2)}×</div>
            <p>LE ${Math.round(d.le)} vs ${Math.round(referenceLE)} yrs.<br>
               Each year worked = <strong>${pctMore}% more</strong> of lifespan.</p>
          </div>`;
      }).join('')
    : `<p style="color:var(--fg2);font-size:.9rem">No significant life expectancy gap between your countries.</p>`;

  document.getElementById('results').hidden = false;
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── Email report ──
async function sendReport() {
  if (!lastResults) return;

  const email     = document.getElementById('email-input').value.trim();
  const subscribe = document.getElementById('subscribe-check').checked;
  const statusEl  = document.getElementById('email-status');

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    statusEl.textContent = 'Please enter a valid email address.';
    statusEl.className   = 'email-status err';
    return;
  }

  statusEl.textContent = 'Sending…';
  statusEl.className   = 'email-status';

  try {
    const res = await fetch(`${API_BASE}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...lastInput, email, subscribe }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');
    statusEl.textContent = `✓ Report sent to ${email}`;
    statusEl.className   = 'email-status ok';
  } catch (err) {
    statusEl.textContent = `Could not send report: ${err.message}`;
    statusEl.className   = 'email-status err';
  }
}
