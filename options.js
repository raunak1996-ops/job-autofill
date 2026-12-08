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
    if (options) {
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
