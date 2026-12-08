const $ = (id) => document.getElementById(id);
const cvHint = typeof CV_HINT === 'string' ? CV_HINT : 'Pick your CV as a PDF.';
const cvBlock = typeof CV_BLOCK !== 'undefined' ? CV_BLOCK : null;

function flash(msg) {
  $('status').textContent = msg;
  setTimeout(() => ($('status').textContent = ''), 2500);
}

function showCv(cv) {
  const el = $('cvName');
  el.className = '';
  el.textContent = cv ? `Attached: ${cv.name} (${Math.round(cv.size / 1024)} KB)` : 'No CV yet. ' + cvHint;
}

// A filterable list of tick boxes. The value is kept, comma-separated, in a hidden input
// with the usual f_<key> id so Save reads it like any other field.
function countryPicker(key, saved) {
  const wrap = document.createElement('div');
  const chosen = new Set(String(saved || '').split(',').map((s) => s.trim()).filter(Boolean));
  const hidden = document.createElement('input');
  hidden.type = 'hidden';
  hidden.id = 'f_' + key;
  const filter = document.createElement('input');
  filter.type = 'text';
  filter.placeholder = 'Type to find a country';
  const list = document.createElement('div');
  list.className = 'cbox';
  const picked = document.createElement('p');
  picked.className = 'picked';
  const sync = () => {
    hidden.value = [...chosen].join(', ');
    picked.textContent = chosen.size ? 'Ticked: ' + hidden.value : 'Nothing ticked yet.';
  };
  for (const name of ['European Union', ...COUNTRIES.map((c) => c[0])]) {
    const row = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = chosen.has(name);
    cb.addEventListener('change', () => { cb.checked ? chosen.add(name) : chosen.delete(name); sync(); });
    row.append(cb, name);
    row.dataset.name = name.toLowerCase();
    list.append(row);
  }
  filter.addEventListener('input', () => {
    const f = filter.value.trim().toLowerCase();
    for (const row of list.children) row.style.display = !f || row.dataset.name.includes(f) ? '' : 'none';
  });
  sync();
  wrap.append(hidden, filter, list, picked);
  return wrap;
}

// Salary: one row per country (country, currency, amount). A row with no country covers any
// country that has no row of its own.
function salaryRow(r = {}) {
  const row = document.createElement('div');
  row.className = 'srow';
  const country = document.createElement('select');
  country.add(new Option('Any other country', ''));
  for (const [name] of COUNTRIES) country.add(new Option(name, name));
  country.value = r.country || '';
  const currency = document.createElement('select');
  for (const [code, sym, name] of CURRENCIES) currency.add(new Option(sym === code ? `${code} (${name})` : `${code} ${sym} (${name})`, code));
  currency.value = r.currency || COUNTRY_CURRENCY[r.country] || 'EUR';
  country.addEventListener('change', () => { if (COUNTRY_CURRENCY[country.value]) currency.value = COUNTRY_CURRENCY[country.value]; });
  const amount = document.createElement('input');
  amount.type = 'text';
  amount.placeholder = 'Amount, e.g. 70,000';
  amount.value = r.amount || '';
  const del = document.createElement('button');
  del.type = 'button';
  del.textContent = '×';
  del.title = 'Remove this row';
  del.addEventListener('click', () => row.remove());
  row.append(country, currency, amount, del);
  row.read = () => ({ country: country.value, currency: currency.value, amount: amount.value.trim() });
  return row;
}

async function load() {
  const { profile = {}, salaries = DEFAULT_SALARIES, cv = null } = await chrome.storage.local.get(['profile', 'salaries', 'cv']);
  const P = { ...DEFAULT_PROFILE, ...profile };

  const box = $('fields');
  box.textContent = '';
  for (const [key, label, options] of PROFILE_FIELDS) {
    const l = document.createElement('label');
    l.htmlFor = 'f_' + key;
    l.textContent = label;
    let i;
    if (options === 'country') {
      i = document.createElement('select');
      i.add(new Option('(choose)', ''));
      for (const [name] of COUNTRIES) i.add(new Option(name, name));
      if (P[key] && !COUNTRIES.some((c) => c[0] === P[key])) i.add(new Option(P[key], P[key]));
    } else if (options === 'countries') {
      box.append(l, countryPicker(key, P[key]));
      continue;
    } else if (Array.isArray(options)) {
      i = document.createElement('select');
      for (const o of options) i.add(new Option(o || '(leave it for me)', o));
    } else {
      i = document.createElement('input');
      i.type = key === 'dob' ? 'date' : 'text';
    }
    i.id = 'f_' + key;
    i.value = P[key] || '';
    box.append(l, i);
  }

  const rows = $('salaries');
  rows.textContent = '';
  for (const r of salaries) rows.append(salaryRow(r));

  showCv(cv);
}

$('addSalary').addEventListener('click', () => $('salaries').append(salaryRow()));

$('save').addEventListener('click', async () => {
  const profile = {};
  for (const [key] of PROFILE_FIELDS) profile[key] = $('f_' + key).value.trim();
  const salaries = [...$('salaries').children].map((r) => r.read()).filter((r) => r.amount);
  await chrome.storage.local.set({ profile, salaries });
  flash('Saved');
});

$('reset').addEventListener('click', async () => {
  await chrome.storage.local.remove(['profile', 'salaries']);
  await load();
  flash('Back to defaults');
});

$('cv').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (cvBlock && cvBlock[0].test(f.name)) {
    const el = $('cvName');
    el.className = 'warn';
    el.textContent = cvBlock[1] + ' ' + cvHint;
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const b64 = String(reader.result).split(',')[1];
    const cv = { name: f.name, type: f.type || 'application/pdf', size: f.size, b64 };
    await chrome.storage.local.set({ cv });
    showCv(cv);
    flash('CV saved');
  };
  reader.readAsDataURL(f);
});

load();
