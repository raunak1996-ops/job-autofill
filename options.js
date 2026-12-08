const $ = (id) => document.getElementById(id);
const CUSTOM = '__custom__';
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

function showSalaryBox() {
  $('salaryCustom').style.display = $('salary').value === CUSTOM ? '' : 'none';
}

async function load() {
  const { profile = {}, salary = '', cv = null } = await chrome.storage.local.get(['profile', 'salary', 'cv']);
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

  // Salary: a preset, or any amount typed in.
  const sel = $('salary');
  sel.textContent = '';
  const known = SALARY_CHOICES.some(([v]) => v === salary);
  for (const [value, text] of SALARY_CHOICES) sel.add(new Option(text, value, false, value === salary));
  sel.add(new Option('Type an amount…', CUSTOM, false, !known));
  $('salaryCustom').value = known ? '' : salary;
  showSalaryBox();

  showCv(cv);
}

$('salary').addEventListener('change', showSalaryBox);

$('save').addEventListener('click', async () => {
  const profile = {};
  for (const [key] of PROFILE_FIELDS) profile[key] = $('f_' + key).value.trim();
  const salary = $('salary').value === CUSTOM ? $('salaryCustom').value.trim() : $('salary').value;
  await chrome.storage.local.set({ profile, salary });
  flash('Saved');
});

$('reset').addEventListener('click', async () => {
  await chrome.storage.local.remove(['profile', 'salary']);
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
