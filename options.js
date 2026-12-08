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

async function load() {
  const { profile = {}, salaries = DEFAULT_SALARIES, cv = null, letter = null, letterText = '' } =
    await chrome.storage.local.get(['profile', 'salaries', 'cv', 'letter', 'letterText']);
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
  showLetter(letter);
  $('letterText').value = letterText;
}

$('addSalary').addEventListener('click', () => $('salaries').append(salaryRow()));

$('save').addEventListener('click', async () => {
  const profile = {};
  for (const [key] of PROFILE_FIELDS) profile[key] = $('f_' + key).value.trim();
  const salaries = [...$('salaries').children].map((r) => r.read()).filter((r) => r.amount);
  await chrome.storage.local.set({ profile, salaries, letterText: $('letterText').value.trim() });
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
