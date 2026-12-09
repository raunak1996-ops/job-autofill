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

// A dropdown that adds countries as tags, each with an × to remove it. The value is kept,
// comma-separated, in a hidden input with the usual f_<key> id so Save reads it like any field.
function countryPicker(key, saved) {
  const wrap = document.createElement('div');
  const chosen = String(saved || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hidden = document.createElement('input');
  hidden.type = 'hidden';
  hidden.id = 'f_' + key;
  const sel = document.createElement('select');
  const names = ['European Union', ...COUNTRIES.map((c) => c[0])];
  sel.add(new Option('Add a country…', ''));
  for (const n of names) sel.add(new Option(n, n));
  const tags = document.createElement('div');
  tags.className = 'tags';
  const sync = () => {
    hidden.value = chosen.join(', ');
    for (const o of sel.options) o.disabled = !!o.value && chosen.includes(o.value);
    tags.textContent = '';
    if (!chosen.length) tags.append(Object.assign(document.createElement('span'), { className: 'none', textContent: 'None chosen' }));
    for (const n of chosen) {
      const t = document.createElement('span');
      t.className = 'tag';
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.title = 'Remove ' + n;
      x.addEventListener('click', () => { chosen.splice(chosen.indexOf(n), 1); sync(); });
      t.append(n, x);
      tags.append(t);
    }
  };
  sel.addEventListener('change', () => {
    if (sel.value && !chosen.includes(sel.value)) chosen.push(sel.value);
    sel.value = '';
    sync();
  });
  sync();
  wrap.append(hidden, sel, tags);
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

function showLetter(letter, note) {
  const el = $('letterName');
  el.className = note ? 'warn' : '';
  el.textContent = (letter ? `Attached: ${letter.name} (${Math.round(letter.size / 1024)} KB)` : 'No letter file.') + (note ? ' ' + note : '');
}

// The text of a .docx: it is a zip, and the words sit in word/document.xml.
// Read with the browser's own DecompressionStream, so no library is needed.
async function docxText(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let end = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a .docx');
  let p = dv.getUint32(end + 16, true);
  for (let k = dv.getUint16(end + 10, true); k > 0; k--) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), noteLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    if (name === 'word/document.xml') {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const raw = u8.subarray(start, start + size);
      const xml = method === 0 ? raw
        : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(xml), 'application/xml');
      const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      return [...doc.getElementsByTagNameNS(W, 'p')].map((para) => {
        let t = '';
        for (const n of para.getElementsByTagNameNS(W, '*')) {
          if (n.localName === 't') t += n.textContent;
          else if (n.localName === 'tab') t += '\t';
          else if (n.localName === 'br') t += '\n';
        }
        return t;
      }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    p += 46 + nameLen + extraLen + noteLen;
  }
  throw new Error('no text found in the .docx');
}

// Education and work experience: one card per entry, used only when a form asks for them.
// Dates are kept as YYYY-MM.
function field(label, el) {
  const l = document.createElement('label');
  l.append(label, el);
  el.style.marginTop = '4px';
  el.style.fontWeight = '400';
  return l;
}
const textBox = (v, ph) => Object.assign(document.createElement('input'), { type: 'text', value: v || '', placeholder: ph || '' });
const monthBox = (v) => Object.assign(document.createElement('input'), { type: 'month', value: v || '' });

function card(cls) {
  const c = document.createElement('div');
  c.className = 'card ' + cls;
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'del';
  del.textContent = '×';
  del.title = 'Remove';
  del.addEventListener('click', () => c.remove());
  c.append(del);
  return c;
}

function educationRow(e = {}) {
  const c = card('edu');
  const school = textBox(e.school), degree = textBox(e.degree, 'e.g. MBA, B.Tech Mechanical'), location = textBox(e.location);
  const start = monthBox(e.start), end = monthBox(e.end);
  const g1 = document.createElement('div'); g1.className = 'grid';
  g1.append(field('College name', school), field('Degree', degree));
  const g2 = document.createElement('div'); g2.className = 'grid3';
  g2.append(field('Location', location), field('Start', start), field('End', end));
  c.append(g1, g2);
  c.read = () => ({ school: school.value.trim(), degree: degree.value.trim(), location: location.value.trim(), start: start.value, end: end.value });
  return c;
}

function workRow(w = {}) {
  const c = card('job');
  const company = textBox(w.company), position = textBox(w.position), location = textBox(w.location);
  const start = monthBox(w.start), end = monthBox(w.end);
  const current = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!w.current });
  const syncEnd = () => { end.disabled = current.checked; if (current.checked) end.value = ''; };
  current.addEventListener('change', syncEnd);
  const points = document.createElement('textarea');
  points.rows = 4;
  points.placeholder = 'One point per line, as on your resume';
  points.value = w.points || '';
  const g1 = document.createElement('div'); g1.className = 'grid';
  g1.append(field('Company name', company), field('Position', position));
  const g2 = document.createElement('div'); g2.className = 'grid3';
  g2.append(field('Location', location), field('Start', start), field('End', end));
  const cur = document.createElement('label');
  cur.className = 'inline';
  cur.append(current, 'I work here now');
  c.append(g1, g2, cur, field('Points', points));
  syncEnd();
  c.read = () => ({ company: company.value.trim(), position: position.value.trim(), location: location.value.trim(),
    start: start.value, end: current.checked ? '' : end.value, current: current.checked, points: points.value.trim() });
  return c;
}

async function load() {
  const { profile = {}, salaries = DEFAULT_SALARIES, cv = null, letter = null, letterText = '', education = [], work = [] } =
    await chrome.storage.local.get(['profile', 'salaries', 'cv', 'letter', 'letterText', 'education', 'work']);
  const { automationKey } = await chrome.storage.local.get('automationKey');
  $('automationKey').value = automationKey != null ? automationKey : (typeof DEFAULT_AUTOMATION_KEY === 'string' ? DEFAULT_AUTOMATION_KEY : '');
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
  $('education').textContent = '';
  for (const e of education) $('education').append(educationRow(e));
  $('work').textContent = '';
  for (const w of work) $('work').append(workRow(w));

  showCv(cv);
  showLetter(letter);
  $('letterText').value = letterText;
}

$('genKey').addEventListener('click', () => {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  $('automationKey').value = [...crypto.getRandomValues(new Uint32Array(32))].map((n) => a[n % a.length]).join('');
});
$('addSalary').addEventListener('click', () => $('salaries').append(salaryRow()));
$('addEducation').addEventListener('click', () => $('education').append(educationRow()));
$('addWork').addEventListener('click', () => $('work').append(workRow()));

$('save').addEventListener('click', async () => {
  const profile = {};
  for (const [key] of PROFILE_FIELDS) profile[key] = $('f_' + key).value.trim();
  const salaries = [...$('salaries').children].map((r) => r.read()).filter((r) => r.amount);
  const education = [...$('education').children].map((c) => c.read()).filter((e) => e.school || e.degree);
  const work = [...$('work').children].map((c) => c.read()).filter((w) => w.company || w.position);
  const automationKey = $('automationKey').value.trim();
  if (automationKey && automationKey.length < 16) { flash('Automation key: use at least 16 characters, or Generate one'); return; }
  await chrome.storage.local.set({ profile, salaries, letterText: $('letterText').value.trim(), education, work, automationKey });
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

$('letter').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const buf = reader.result;
    let b64 = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const letter = { name: f.name, type: f.type || 'application/octet-stream', size: f.size, b64: btoa(b64) };
    let text = '', note = '';
    try {
      if (/\.docx$/i.test(f.name)) text = await docxText(buf);
      else if (/\.(txt|md)$/i.test(f.name) || /^text\//.test(f.type)) text = new TextDecoder().decode(buf).trim();
      else note = 'Its text could not be read here: open it, select all, copy and paste it below.';
    } catch (err) {
      note = 'Its text could not be read (' + err.message + '): paste it below.';
    }
    if (text) $('letterText').value = text;
    await chrome.storage.local.set(text ? { letter, letterText: text } : { letter });
    showLetter(letter, note);
    flash(text ? 'Letter saved, text filled in below' : 'Letter saved');
  };
  reader.readAsArrayBuffer(f);
});

$('removeLetter').addEventListener('click', async () => {
  await chrome.storage.local.remove(['letter', 'letterText']);
  $('letter').value = '';
  $('letterText').value = '';
  showLetter(null);
  flash('Letter removed');
});

load();
