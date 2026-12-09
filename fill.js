// Job Autofill: the fill routine.
//
// chrome.scripting serialises jobAutofill() and runs it inside every frame of the page, in the
// MAIN world so React's internals (react-select on Greenhouse) are reachable. Each function here
// must therefore stay self-contained: nothing outside its own body.
//
// What it will never do: click Submit or any submit-type button, tick a checkbox (consents are
// a declaration in your name), answer a voluntary EEO question other than gender, touch a CAPTCHA frame, or send
// anything over the network. It also never overwrites a field that already holds a value.

// mode 'detect' only reports which country the job is in, so background.js can ask every frame
// first and hand the answer to all of them (an embedded form often cannot see the job's location).
async function jobAutofill(P, cv, mode, letter) {
  if (/recaptcha|hcaptcha|challenges\.cloudflare\.com|turnstile|arkoselabs|funcaptcha/i.test(location.href)) {
    return { found: 0, filled: 0, flags: 0, empty: 0 };
  }

  const HOST_ID = '__job_autofill_toast__';
  const GREEN = '#1f9d55';
  const AMBER = '#d97706';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const norm = (s) =>
    clean(s).toLowerCase()
      .replace(/[*✱]/g, ' ')
      .replace(/\((required|optional)\)/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[\s:?.]+$/, '')
      .trim();
  const short = (s) => { s = clean(s); return s.length > 80 ? s.slice(0, 77) + '…' : s; };
  const textOf = (el) => (el ? clean(el.innerText || el.textContent || '') : '');
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const FIELD_SEL = 'input:not([type=hidden]), select, textarea';

  const isShown = (el) => {
    if (!el || !el.isConnected || el.closest('#' + HOST_ID)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
  };

  // ---------- reading a field's question ----------

  // The closest text that precedes `start` inside its own field box. Stops climbing once the
  // container also holds some other field, so a neighbour's label is never borrowed.
  // A label, legend or heading wins over plain text: Ashby puts a description between the
  // question and its Yes/No buttons ("We do not support visa sponsorship"), and reading that
  // instead of "Do you have the right to work in Germany?" answered the opposite question.
  const QUESTION_SEL = 'label, legend, h1, h2, h3, h4, h5, h6, [role="heading"], [class*="question-title"], [class*="questionTitle"], [class*="question_title"]';
  function nearbyQuestion(start) {
    let n = start;
    for (let i = 0; i < 6; i++) {
      n = n.parentElement;
      if (!n || n === document.body) break;
      let best = '', title = '';
      for (const c of n.children) {
        if (c.contains(start)) break; // only text that comes before the field
        if (c.matches('input, select, textarea, button, script, style')) continue;
        if (c.querySelector('input, select, textarea')) continue;
        const t = textOf(c);
        if (!t || t.length >= 400) continue;
        best = t;
        if (c.matches(QUESTION_SEL) || c.querySelector(QUESTION_SEL)) title = t;
      }
      if (title || best) return title || best;
      const others = [...n.querySelectorAll(FIELD_SEL)].some((x) => x !== start && !start.contains(x));
      if (others) break;
    }
    return '';
  }

  function labelOf(el) {
    const parts = [];
    if (el.labels && el.labels.length) parts.push([...el.labels].map(textOf).join(' '));
    const by = el.getAttribute('aria-labelledby');
    if (by) parts.push(by.split(/\s+/).map((id) => textOf(document.getElementById(id))).join(' '));
    const al = el.getAttribute('aria-label');
    if (al) parts.push(al);
    let s = clean(parts.join(' '));
    if (!s) s = nearbyQuestion(el);
    if (!s && el.placeholder) s = el.placeholder;
    if (!s && el.title) s = el.title;
    return clean(s);
  }

  const attrHint = (el) =>
    clean([el.name, el.id, el.getAttribute('autocomplete'), el.getAttribute('data-qa'), el.getAttribute('data-automation-id')]
      .filter(Boolean).join(' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-\[\]\.]+/g, ' ')).toLowerCase();

  // ---------- the answers ----------
  // Each rule: [pattern on the question, answer]. First match wins, so order matters.
  // answer.text   what to type into a text box
  // answer.choice patterns tried in order against the options of a select, radio set or dropdown
  // answer.flag   left for you, outlined amber and listed in the summary
  const yes = [/^yes\b/i];
  const no = [/^no\b/i];
  const ok = (s) => clean(s) !== '';
  const isYes = (s) => /^y/i.test(clean(s));
  const isNo = (s) => /^n/i.test(clean(s));
  // Option patterns built from a saved value. A blank value gives null, which is dropped, so an
  // empty setting can never turn into a pattern that matches every option.
  // loose("LinkedIn") also matches "Linked In"; loose("he/him") matches "He / Him".
  const loose = (s, anchored = true) => {
    const chars = [...clean(s)].filter((c) => /[\p{L}\p{N}]/u.test(c));
    return chars.length ? new RegExp((anchored ? '^' : '') + chars.join('[\\s.,/()-]*'), 'iu') : null;
  };
  const exact = (s) => (ok(s) ? new RegExp('^' + esc(clean(s)) + '$', 'i') : null);
  const starts = (s) => (ok(s) ? new RegExp('^' + esc(clean(s)) + '\\b', 'i') : null);

  // ---------- countries, and which one the job is in ----------
  const GEO = P.geo || { countries: [], eu: [], cities: {} };
  const byIso = new Map(GEO.countries.map((c) => [c[1], c[0]]));
  // Longest names first, each masked once found, so "Papua New Guinea" is never also "Guinea".
  const PLACES = (() => {
    const out = [];
    for (const [name, , ...aliases] of GEO.countries) for (const a of [name, ...aliases]) out.push([a, name, null]);
    for (const [city, iso] of Object.entries(GEO.cities)) if (byIso.has(iso)) out.push([city, byIso.get(iso), city]);
    out.sort((a, b) => b[0].length - a[0].length);
    return out.map(([a, name, city]) => [new RegExp('(^|[^\\p{L}])' + esc(a) + '(?![\\p{L}])', a.length <= 3 && a === a.toUpperCase() ? 'gu' : 'giu'), name, city]);
  })();
  function placesIn(text) {
    let t = ' ' + String(text || '') + ' ';
    const countries = [], cities = [];
    for (const [re, name, city] of PLACES) {
      re.lastIndex = 0;
      if (!re.test(t)) continue;
      if (!countries.includes(name)) countries.push(name);
      if (city && !cities.includes(city)) cities.push(city);
      t = t.replace(re, (x) => ' '.repeat(x.length));
    }
    return { countries, cities };
  }
  const EU_RE = /(^|[^\p{L}])(EU|E\.U\.|EEA)(?![\p{L}])|european (union|economic area)/iu;

  if (mode === 'detect') {
    const ld = [];
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x['@graph']) walk(x['@graph']);
      if (/JobPosting/i.test(String(x['@type']))) {
        for (const loc of [].concat(x.jobLocation || [])) {
          const a = loc && loc.address;
          if (!a || typeof a !== 'object') continue;
          const c = a.addressCountry && typeof a.addressCountry === 'object' ? a.addressCountry.name : a.addressCountry;
          if (c) ld.push(byIso.get(String(c).toUpperCase()) || String(c));
          else if (a.addressLocality) ld.push(String(a.addressLocality));
        }
      }
    };
    for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(sc.textContent)); } catch (e) { /* not JSON */ } }
    const LOC_SEL = '[class*="location" i], [data-qa*="location" i], [data-automation-id*="location" i], [data-testid*="location" i], [itemprop="jobLocation"], [class*="tertiary-description" i]';
    const loc = [...document.querySelectorAll(LOC_SEL)]
      .filter((e) => isShown(e) && !e.matches('input, select, textarea, label, option') && !e.querySelector('input, select, textarea') && !e.closest('label'))
      .map(textOf).filter((t) => t && t.length < 200);
    const head = [...document.querySelectorAll('h1')].filter(isShown).slice(0, 2).map((h) => {
      let n = h;
      for (let i = 0; i < 3 && n.parentElement && textOf(n.parentElement).length < 600; i++) n = n.parentElement;
      return textOf(n);
    });
    const steps = [['the job posting data', ld], ['the job location', loc], ['the job title area', head], ['the page title', [document.title]]];
    for (const [from, texts] of steps) {
      const found = [...new Set(texts.flatMap((t) => placesIn(t).countries))];
      if (found.length === 1) return { country: found[0], from };
      if (found.length > 1) return { country: null, from, several: found };
    }
    return { country: null };
  }

  // ---------- visa answers ----------
  // Settings: the countries where you never need sponsorship (citizenship, permanent residence)
  // and the countries where you hold a temporary work permit (a post-study work visa: no
  // sponsorship today, but needed once it runs out). The job's country comes from the question
  // itself when it names one, otherwise from the page.
  let RAWQ = ''; // the question as written; placesIn needs its capitals ("US" vs "us")
  const EU_NAME = 'European Union';
  const listOf = (v) => String(v || '').split(',').map(clean).filter(Boolean);
  const freeList = listOf(P.noSponsorCountries);
  const permitList = listOf(P.tempPermitCountries);
  const visaPlace = () => {
    if (EU_RE.test(RAWQ)) return { eu: true, name: 'the EU' };
    const named = placesIn(RAWQ).countries;
    if (named.length === 1) return { name: named[0] };
    return P.jobCountry ? { name: P.jobCountry } : null;
  };
  const isFree = (pl) => (pl.eu ? freeList.includes(EU_NAME)
    : freeList.includes(pl.name) || (freeList.includes(EU_NAME) && GEO.eu.includes(pl.name)));
  // Allowed to work there today without sponsorship, though not for good: a temporary permit.
  const permitNow = (pl) => !pl.eu && permitList.includes(pl.name);
  const visaUnknown = (pl) => (!freeList.length ? { flag: 'Visa question: tick your countries once on the settings page' }
    : !pl ? { flag: "Visa question: couldn't tell which country this job is in, your call" } : null);
  // "Do you currently need sponsorship?" asks about today; "now or in the future", "will you
  // need" and an undated "do you need" are answered for the long run.
  const askedNowOnly = (q) => /\b(now|currently|current|right now|at this time|at present|presently|today)\b/.test(q)
    && !/future|\bever\b|at any (point|time)|going forward|later|will you (now or )?(ever )?(require|need)/.test(q);
  const NEED = { choice: [/^yes\b/i, /(will|would|do|shall) (require|need)/i], text: 'Yes, I will require visa sponsorship' };
  function sponsorAns(q) {
    const pl = visaPlace();
    const u = visaUnknown(pl);
    if (u) return u;
    if (isFree(pl)) return { choice: [/^no\b/i, /(will not|won't|do not|don't|shall not) (require|need)/i], text: 'No, I will not require visa sponsorship' };
    if (askedNowOnly(q) && permitNow(pl)) return { choice: [/^no\b/i, /(do not|don't) (currently )?(require|need)/i], text: 'No, not at the moment' };
    return NEED;
  }
  function withoutSponsorAns() {
    const pl = visaPlace();
    const u = visaUnknown(pl);
    if (u) return u;
    if (isFree(pl)) return { choice: yes, text: 'Yes' };
    if (permitNow(pl)) return { flag: 'You hold a temporary permit there: your call' };
    return { choice: no, text: 'No, I will require visa sponsorship' };
  }
  function authAns() {
    const pl = visaPlace();
    const u = visaUnknown(pl);
    if (u) return u;
    if (isFree(pl) || permitNow(pl)) return { choice: yes, text: 'Yes' };
    return { choice: [/^no\b/i, /(will|would) (require|need).{0,30}sponsor/i], text: 'No, I will require visa sponsorship' };
  }
  // "Do you live in Germany?" / "Are you based in Berlin?" against where you live now.
  function residenceAns() {
    const unsure = { flag: 'Residence question: your call' };
    if (!ok(P.country)) return unsure;
    const home = clean(P.country);
    if (EU_RE.test(RAWQ)) return GEO.eu.includes(home) ? { choice: yes, text: 'Yes' } : { choice: no, text: 'No' };
    const { countries, cities } = placesIn(RAWQ);
    if (countries.length !== 1) return unsure;
    if (countries[0] !== home) return { choice: no, text: 'No' };
    if (!cities.length) return { choice: yes, text: 'Yes' };
    const mine = [P.city, ...String(P.cityAliases || '').split(',')].map((c) => clean(c).toLowerCase());
    return mine.includes(cities[0].toLowerCase()) ? { choice: yes, text: 'Yes' } : unsure;
  }
  const yesNoAns = (v, what) => (isYes(v) ? { choice: yes, text: 'Yes' } : isNo(v) ? { choice: no, text: 'No' } : { flag: what + ': your call' });

  // Phone country code, e.g. "+31". The country's own name is tried first in a "Netherlands +31" list.
  const dial = () => clean(P.dialCode);
  const dialRe = () => new RegExp(esc(dial()) + '(?!\\d)');
  const dialChoices = () => (ok(P.dialCode)
    ? [ok(P.country) ? new RegExp('^' + esc(clean(P.country)) + '\\b.*' + esc(dial()) + '(?!\\d)', 'i') : null,
      new RegExp('^' + esc(dial()) + '(?!\\d)'), dialRe()].filter(Boolean)
    : []);

  const cityChoices = () => [loose(P.city, false), ...String(P.cityAliases || '').split(',').map((c) => loose(c, false))];
  // The saved country plus its other names, so "United States" also picks "United States of America".
  const countryChoices = () => {
    const c = ((P.geo && P.geo.countries) || []).find((x) => x[0] === clean(P.country));
    return [exact(P.country), ...(c ? c.slice(2).map(exact) : []), starts(P.country)];
  };

  // Gender: the saved word, plus its usual synonyms on English and German forms.
  const GENDER_WORDS = [
    [/^(male|man|m)$/i, [/^male$/i, /^man$/i, /^m(ä|ae)nnlich$/i, /^mann$/i]],
    [/^(female|woman|f)$/i, [/^female$/i, /^woman$/i, /^weiblich$/i, /^frau$/i]],
    [/^non-?binary$/i, [/^non-?binary/i, /^divers$/i]],
  ];
  const genderAns = () => {
    if (!ok(P.gender)) return { flag: 'Gender: your call' };
    const g = clean(P.gender);
    const extra = (GENDER_WORDS.find(([re]) => re.test(g)) || [null, []])[1];
    return { text: g, choice: [exact(g), ...extra] };
  };

  // Notice period, e.g. "1 month", "2 weeks", "30 days", "Immediately".
  const NUM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function noticeDays() {
    const s = clean(P.noticePeriod).toLowerCase();
    if (/^(immediate|none|no notice|0\b)/.test(s)) return 0;
    const m = s.match(/^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(day|week|month)/);
    if (!m) return null;
    const n = /\d/.test(m[1]) ? +m[1] : NUM_WORDS.indexOf(m[1]);
    return n * { day: 1, week: 7, month: 30 }[m[2]];
  }
  function noticeAns(el, q) {
    if (!ok(P.noticePeriod)) return { flag: 'Notice period: your call' };
    const d = noticeDays();
    if (el.type === 'number') {
      if (d == null) return { flag: 'Notice period: unit unclear' };
      return /week/.test(q) ? { text: String(Math.round(d / 7)) } : /day/.test(q) ? { text: String(d) }
        : /month/.test(q) ? { text: String(Math.round(d / 30)) } : { flag: 'Notice period: unit unclear' };
    }
    const choice = [loose(P.noticePeriod)];
    const alt = (n, unit) => new RegExp('^(' + n + '|' + (NUM_WORDS[n] || n) + ') ?' + unit, 'i');
    if (d === 0) choice.push(/^immediate/i, /^(0|none|no notice)\b/i);
    else if (d != null) {
      if (d % 30 === 0) choice.push(alt(d / 30, 'months?'), alt((d / 30) * 4, 'weeks'));
      if (d % 7 === 0) choice.push(alt(d / 7, 'weeks?'));
      choice.push(alt(d, 'days'));
      if (d % 30 === 0) choice.push(new RegExp('(^|\\D)' + d / 30 + '.{0,3}months?', 'i'));
    }
    return { text: P.noticePeriod, choice };
  }
  // Salary: the settings row for the job's country, else the "any other country" row.
  const salaryPick = (() => {
    const rows = (P.salaries || []).filter((r) => r && ok(r.amount));
    if (!rows.length) return { why: 'Salary: your call (add one per country on the settings page)' };
    const row = rows.find((r) => P.jobCountry && r.country === P.jobCountry) || rows.find((r) => !ok(r.country));
    if (!row) return { why: P.jobCountry ? `Salary: none set for ${P.jobCountry}, your call` : "Salary: couldn't tell which country this job is in, your call" };
    const cur = ((P.geo && P.geo.currencies) || []).find((c) => c[0] === row.currency) || [row.currency || '', row.currency || '', ''];
    const amount = clean(row.amount);
    const text = cur[1] && cur[1] !== cur[0] ? cur[1] + amount : (ok(cur[0]) ? cur[0] + ' ' : '') + amount;
    return { text, cur, where: row.country || 'any other country' };
  })();
  const salaryNumber = () => (salaryPick.text.match(/[\d][\d.,]*/) || [''])[0].replace(/[.,](?=\d{3}\b)/g, '');

  // Salutation: the saved value with or without its dot; "Mr." also matches Herr and Mister.
  const salutation = () => {
    const s = clean(P.salutation);
    if (!s) return { flag: 'Salutation: your call' };
    const choice = [new RegExp('^' + esc(s.replace(/\.$/, '')) + '\\.?$', 'i')];
    if (/^mr\.?$/i.test(s)) choice.push(/^herr$/i, /^mister$/i);
    if (/^(ms|mrs|miss)\.?$/i.test(s)) choice.push(/^frau$/i);
    return { text: s, choice };
  };
  const isChoiceEl = (el) =>
    el.tagName === 'SELECT' || el.type === 'radio' || el.getAttribute('role') === 'radio' || isCombo(el);

  // Date of birth, saved as YYYY-MM-DD. Written in whatever format the field hints at; a field
  // that gives no hint gets DD/MM/YYYY and an amber note.
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function dobAnswer(el, q) {
    const m = clean(P.dob).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return { flag: P.dob ? 'Date of birth in settings is not YYYY-MM-DD' : 'Date of birth: add it once on the extension settings page' };
    const [, y, mo, d] = m;
    if (el.type === 'date') return { text: `${y}-${mo}-${d}` };
    const hint = (q + ' ' + (el.placeholder || '') + ' ' + attrHint(el)).toLowerCase();
    const has = (re) => re.test(hint);
    // split day / month / year boxes
    const day = has(/\bday\b|\btag\b/), month = has(/\bmonth\b|\bmonat\b/), year = has(/\byear\b|\bjahr\b/);
    if (day && !month && !year) return { text: String(+d), choice: [new RegExp('^0?' + +d + '$')] };
    if (month && !day && !year) return { text: String(+mo), choice: [new RegExp('^0?' + +mo + '$'), new RegExp('^' + MONTHS[+mo - 1], 'i')] };
    if (year && !day && !month) return { text: y, choice: [new RegExp('^' + y + '$')] };
    if (has(/yyyy-mm-dd|jjjj-mm-tt/)) return { text: `${y}-${mo}-${d}` };
    if (has(/mm\/dd/)) return { text: `${mo}/${d}/${y}` };
    if (has(/dd\.mm|tt\.mm/)) return { text: `${d}.${mo}.${y}` };
    if (has(/dd-mm/)) return { text: `${d}-${mo}-${y}` };
    if (has(/dd\/mm/)) return { text: `${d}/${mo}/${y}` };
    return { text: `${d}/${mo}/${y}`, note: 'Date of birth typed as DD/MM/YYYY: check the format' };
  }

  const RULES = [
    [/race|ethnic|hispanic|latin[oa]|veteran|disabilit|sexual orientation|transgender/, () => ({ flag: 'Voluntary EEO question, left blank' })],
    [/gender|geschlecht|^sex$/, () => genderAns()],
    // A letter saved on the settings page goes into a box that asks you to type or paste it.
    [/cover ?letter|motivation(al)? letter|motivationsschreiben|anschreiben/, (el) => (!ok(P.letterText)
      ? { flag: 'Cover letter: add the one for this company' }
      : el.tagName === 'TEXTAREA' ? { text: P.letterText, note: 'Same letter for every job: check the company name and details' }
      : { flag: 'Cover letter: paste it yourself' })],
    // "Salary currency" is a currency question, so it comes before the salary rule.
    [/currency|währung/, () => (salaryPick.text && ok(salaryPick.cur[0])
      ? { text: salaryPick.cur[0], choice: [exact(salaryPick.cur[0]), new RegExp('^' + esc(salaryPick.cur[0]) + '\\b', 'i'),
        exact(salaryPick.cur[1]), loose(salaryPick.cur[2]), new RegExp('(^|[^A-Z])' + esc(salaryPick.cur[0]) + '([^A-Z]|$)')] }
      : { skip: true })],
    [/salary|compensation|pay expectation|expected (pay|ctc|package)|\bctc\b|remuneration|gehaltsvorstellung/, (el) =>
      salaryPick.text
        ? { text: el.type === 'number' ? salaryNumber() : salaryPick.text, note: `Salary for ${salaryPick.where} from settings: check it` }
        : { flag: salaryPick.why }],
    [/previously (applied|worked|been employed)|(worked|been employed) (for|at|with|by) .{0,40}(before|previously)|former (employee|intern)|ever (been )?(employed|worked)/,
      () => ({ flag: 'Applied or worked here before? Check the log' })],
    [/how did you (hear|find|learn|come across)|where did you (hear|find|see|learn)|^source$|referral source|how .{0,15}find (out )?about/,
      () => ({ text: P.heardAbout, choice: [loose(P.heardAbout)] })],
    [/referr(ed|al)|employee referral/, () => ({ choice: no })],
    [/date of birth|birth ?date|\bdob\b|d\.o\.b|birthday|geburtsdatum|geburtstag|^born( on)?$|\bbday\b/, (el, q) => dobAnswer(el, q)],
    // "Title" on a dropdown or radio set means Mr/Ms; on a text box it is the job title.
    [/salutation|anrede|form of address|honorific|name prefix|^title$/, (el, q) =>
      /^title$/.test(q) && !isChoiceEl(el) ? { text: P.currentTitle } : salutation()],
    // A label naming both halves ("First and Last Name", "Vor- und Nachname") is one full-name box.
    // It must come before the first/last rules, or "last name" inside it fills only the surname.
    [/(first|given|fore) ?(name)? ?(and|&|\+|\/|or) ?(last|family|sur) ?name|name and surname|vor-? ?(und|&|\/) ?nachname|full (legal )?name/, () => ({ text: P.fullName })],
    [/first name|given name|forename|^first$/, () => ({ text: P.firstName })],
    [/last name|surname|family name|^last$/, () => ({ text: P.lastName })],
    [/preferred (first )?name|known as|nickname/, () => ({ text: P.preferredName })],
    [/^(full |legal |your |candidate |applicant )?name$|^full name|^your (full )?name|^name and surname/, () => ({ text: P.fullName })],
    [/e-?mail/, () => ({ text: P.email, choice: [exact(P.email)] })],
    [/country code|dial(l?ing)? code|calling code|phone.{0,12}country|country.{0,12}phone/, () => (ok(P.dialCode) ? { tag: 'dial', text: dial(), choice: dialChoices() } : { skip: true })],
    [/phone|mobile|telephone|\bcell\b|^tel\b|whatsapp/, () => ({ tag: 'phone' })],
    [/linked ?in/, () => ({ text: P.linkedin })],
    [/git ?hub/, () => (P.github ? { text: P.github } : { skip: true })],
    [/gitlab|twitter|instagram|facebook|dribbble|behance/, () => ({ skip: true })],
    // "Site", "Your site", "My site", "Personal site", "Site URL" are your portfolio too.
    // A bare "site" is only taken when it is the whole label, so "work on site" is never caught.
    [/portfolio|web ?site|personal (site|page|url|link)|\b(your|my|own) (personal |own )?(site|url)\b|^(personal |own )?site( url| link| address)?$|homepage|^blog|other (link|url|website)|^urls?$|^links?$/, () => ({ text: P.portfolio })],
    [/without (any )?(visa |employer |work )?sponsor|not (need|require) (visa )?sponsor/, () => withoutSponsorAns()],
    [/sponsor/, (el, q) => sponsorAns(q)],
    [/authori[sz]ed to work|authori[sz]ation to work|work authori[sz]ation|right to work|legally (able|allowed|authori[sz]ed|eligible|entitled|permitted)|eligible to work|permitted to work|entitled to work|valid work (permit|visa)|work permit|work visa|eu citizen|citizen of the (eu|european)|eu passport/,
      () => authAns()],
    [/relocat/, () => yesNoAns(P.relocate, 'Relocation')],
    [/notice period|notice/, (el, q) => noticeAns(el, q)],
    [/earliest start|start date|when can you (start|join)|available to (start|join)|availability to start|date available|joining date/,
      (el) => (el.type === 'date' ? { flag: 'Start date: ' + (ok(P.startDate) ? P.startDate : 'your call') } : { text: P.startDate })],
    [/pronoun/, () => ({ text: P.pronouns, choice: [loose(P.pronouns), starts(clean(P.pronouns).split(/[\s/]+/)[0])] })],
    [/(current|present|most recent|latest|last) (company|employer|organi[sz]ation)|^company( name)?$|^employer$|^organi[sz]ation$|^org$/, () => ({ text: P.currentCompany })],
    [/(current|present|most recent|latest|last) (job )?(title|role|position|designation)|^job title$|^title$|^designation$/, () => ({ text: P.currentTitle })],
    [/(desired|preferred|which|work|office|applying|hiring).{0,20}(location|country|city)|(location|country|city).{0,20}(prefer|applying|role|job|position|office)/,
      () => ({ flag: 'Question about the job location: your call' })],
    [/^(are|do) you (currently )?(based|live|living|reside|residing|located)/, () => residenceAns()],
    [/nationality|citizenship/, () => ({ text: P.nationality, choice: [exact(P.nationality), exact(P.country), starts(P.country), starts(P.nationality)], tag: 'country' })],
    [/^city|city$|town|current city|city of residence/, () => ({ text: P.city, combo: P.city, choice: cityChoices() })],
    [/location|where are you (based|located|currently)|current residence|based in|place of residence/, () => ({ text: P.location || [P.city, P.country].filter(ok).map(clean).join(', '), combo: P.city, choice: cityChoices() })],
    [/country of residence|^country$|country$/, () => ({ text: P.country, combo: P.country, choice: countryChoices(), tag: 'country' })],
  ];

  const AUTOCOMPLETE = {
    'honorific-prefix': () => salutation(),
    bday: (el) => dobAnswer(el, ''),
    'bday-day': (el) => dobAnswer(el, 'day'),
    'bday-month': (el) => dobAnswer(el, 'month'),
    'bday-year': (el) => dobAnswer(el, 'year'),
    'given-name': () => ({ text: P.firstName }),
    'family-name': () => ({ text: P.lastName }),
    name: () => ({ text: P.fullName }),
    email: () => ({ text: P.email }),
    tel: () => ({ tag: 'phone' }),
    'tel-national': () => ({ tag: 'phone' }),
    organization: () => ({ text: P.currentCompany }),
    'organization-title': () => ({ text: P.currentTitle }),
    url: () => ({ text: P.portfolio }),
    'address-level2': () => ({ text: P.city, combo: P.city, choice: cityChoices() }),
    'country-name': () => ({ text: P.country, choice: countryChoices(), tag: 'country' }),
  };

  // ---------- education and work history ----------
  // Used only for fields inside a form section about education or work experience; everywhere
  // else the ordinary rules apply. Dates are saved as YYYY-MM.
  const EDU = (P.education || []).filter((e) => e && (ok(e.school) || ok(e.degree)));
  const WORK = (P.work || []).filter((w) => w && (ok(w.company) || ok(w.position)));
  const EDU_RE = /education|school|academic|universit|qualification/i;
  const WORK_RE = /work ?experience|employment|work history|job history|professional experience|^(my )?experience$|previous (job|role|position)/i;

  // Which section holds the field, and which entry (Workday numbers them: "Work Experience 2").
  function sectionOf(el) {
    const own = attrHint(el);
    let m = own.match(/\bwork experience (\d+)\b|\bemployment (\d+)\b/);
    if (m) return { kind: 'work', idx: Math.max(0, +(m[1] || m[2]) - 1) };
    if ((m = own.match(/\beducation (\d+)\b/))) return { kind: 'edu', idx: Math.max(0, +m[1] - 1) };
    let n = el;
    for (let i = 0; i < 8; i++) {
      n = n.parentElement;
      if (!n || n === document.body || n.tagName === 'FORM') break;
      if (n.querySelectorAll(FIELD_SEL).length > 16) break; // grown past a single section
      const tag = clean([n.id, n.getAttribute('data-automation-id'), n.getAttribute('aria-label'), typeof n.className === 'string' ? n.className : '']
        .filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-]+/g, ' '));
      const head = n.querySelector('legend, h2, h3, h4, h5, [role="heading"]');
      const headText = head && !head.contains(el) && (head.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ? textOf(head) : '';
      for (const t of [headText.length < 80 ? headText : '', tag]) {
        if (!t) continue;
        const num = (t.match(/(\d+)\s*$/) || [])[1];
        const idx = num ? Math.max(0, +num - 1) : 0;
        if (WORK_RE.test(t)) return { kind: 'work', idx };
        if (EDU_RE.test(t)) return { kind: 'edu', idx };
      }
    }
    return null;
  }

  // A month and year, written the way the field asks: a month or date box, split month/year
  // boxes or lists, or MM/YYYY.
  function monthYear(el, q, ym, what) {
    const m = clean(ym).match(/^(\d{4})-(\d{2})/);
    if (!m) return { skip: true };
    const [, y, mo] = m;
    if (el.type === 'month') return { text: `${y}-${mo}` };
    if (el.type === 'date') return { text: `${y}-${mo}-01`, note: 'Day set to the 1st' };
    const hint = (q + ' ' + (el.placeholder || '') + ' ' + attrHint(el)).toLowerCase();
    const has = (re) => re.test(hint);
    const isMonth = has(/\bmonth\b|\bmonat\b|^mm$/), isYear = has(/\byear\b|\bjahr\b|^yyyy$/);
    if (isMonth && !isYear) return { text: /\bmm\b/i.test(el.placeholder || '') ? mo : String(+mo), choice: [new RegExp('^0?' + +mo + '$'), new RegExp('^' + MONTHS[+mo - 1], 'i')] };
    if (isYear && !isMonth) return { text: y, choice: [new RegExp('^' + y + '$')] };
    if (has(/yyyy-mm/)) return { text: `${y}-${mo}` };
    if (has(/mm\.yyyy/)) return { text: `${mo}.${y}` };
    if (has(/mm-yyyy/)) return { text: `${mo}-${y}` };
    if (has(/mm\/yyyy/)) return { text: `${mo}/${y}` };
    return { text: `${mo}/${y}`, note: 'Typed as MM/YYYY: check the format' };
  }

  // "MBA" also picks "Master's Degree" or "Master of Business Administration" from a list.
  function degreeAns(d) {
    const s = clean(d);
    const c = [exact(s), loose(s)];
    if (/\bmba\b|business administration/i.test(s)) c.push(/\bmba\b|m\.b\.a|business administration/i);
    if (/master|\bm\.?\s?(sc|s|a|tech|e|eng|phil)\b|\bmba\b|\bpgdm\b|\bpgp\b/i.test(s)) c.push(/^master|master'?s/i);
    if (/bachelor|\bb\.?\s?(sc|s|a|tech|e|eng|com|ba)\b/i.test(s)) c.push(/^bachelor|bachelor'?s/i);
    if (/ph\.?\s?d|doctor/i.test(s)) c.push(/doctor|ph\.?\s?d/i);
    return { text: s, choice: c };
  }

  function historyAnswer(el, q, sec) {
    const work = sec.kind === 'work';
    const what = work ? 'Work experience' : 'Education';
    let e = (work ? WORK : EDU)[sec.idx];
    // Nothing saved: the first job is still the current one from Basic details.
    if (!e && work && sec.idx === 0) e = { company: P.currentCompany, position: P.currentTitle, current: true };
    if (!e) return { skip: true }; // left alone; a required one shows under "still empty"
    const place = () => ({ text: e.location, combo: e.location, choice: [loose(e.location, false)] });
    if (/description|responsibilit|achievement|summary|duties|accomplishment|details|what did you do/.test(q)) {
      if (!work || !ok(e.points)) return { skip: true };
      return { text: e.points.split('\n').map((l) => clean(l.replace(/^[\s•*·-]+/, ''))).filter(Boolean).map((l) => '• ' + l).join('\n') };
    }
    if (/currently|current(ly)? (work|employ|stud)|i work here|present/.test(q)) return { skip: true };
    // A bare "Month" / "Year" box takes "From" or "To" from its group's legend or the text before it.
    let dq = q;
    if (/^(month|year|mm|yyyy|monat|jahr)$/.test(q)) {
      const fs = el.closest('fieldset');
      const lg = fs && fs.querySelector('legend');
      dq = norm((lg ? textOf(lg) : nearbyQuestion(el)) + ' ' + q);
    }
    if (/\b(from|start|began|beginning)\b/.test(dq)) return monthYear(el, dq, e.start, what + ' start');
    if (/\b(to|end|until|finish(ed)?|graduat\w*|completion|completed)\b/.test(dq)) {
      if (work && e.current) return { flag: 'Current job: set "I currently work here" yourself' };
      return monthYear(el, dq, e.end, what + ' end');
    }
    if (work) {
      if (/company|employer|organi[sz]ation|^org$/.test(q)) return { text: e.company, combo: e.company, choice: [exact(e.company), loose(e.company)] };
      if (/title|position|role|designation/.test(q)) return { text: e.position, combo: e.position, choice: [exact(e.position), loose(e.position)] };
    } else {
      if (/school|universit|college|institut/.test(q)) return { text: e.school, combo: e.school, choice: [exact(e.school), loose(e.school)] };
      if (/field|discipline|major|subject|speciali[sz]/.test(q)) return { flag: 'Field of study: your call' };
      if (/degree|qualification|level/.test(q)) return degreeAns(e.degree);
      if (/grade|gpa|cgpa|score|percentage/.test(q)) return { skip: true };
    }
    if (/location|city|country|where/.test(q)) return place();
    return null;
  }

  // A blank setting must never fill anything: drop empty patterns, and skip an answer left with
  // neither text nor options (an empty text would otherwise match the first option of a list).
  function finish(a) {
    if (!a || a.skip || a.flag || a.file || a.tag === 'phone' || a.tag === 'dial') return a;
    if (a.choice && a.choice.some((c) => !c)) a.choice = a.choice.filter(Boolean);
    if (a.choice && !a.choice.length) delete a.choice;
    if (!ok(a.combo)) delete a.combo;
    if (!ok(a.text)) { delete a.text; if (!a.choice) return { skip: true }; }
    return a;
  }

  function answerFor(el, question) {
    const sec = sectionOf(el);
    if (sec) {
      RAWQ = clean(question);
      return finish(historyAnswer(el, norm(question) || norm(el.placeholder) || attrHint(el), sec)) || null;
    }
    const tries = [[norm(question), question], [norm(el.placeholder), el.placeholder], [attrHint(el), attrHint(el)]];
    for (const [q, raw] of tries) {
      if (!q) continue;
      RAWQ = clean(raw);
      for (const [re, fn] of RULES) if (re.test(q)) return finish(fn(el, q)) || null;
    }
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).pop();
    return AUTOCOMPLETE[ac] ? finish(AUTOCOMPLETE[ac](el)) : null;
  }

  // ---------- writing a value ----------

  function setNative(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const blurOut = (el) => { el.dispatchEvent(new FocusEvent('blur')); el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); };

  const choicesOf = (ans) => ans.choice || (ans.text != null ? [new RegExp('^' + esc(ans.text) + '$', 'i'), new RegExp('^' + esc(ans.text), 'i')] : []);
  function pick(list, choices, labelFn) {
    for (const re of choices) {
      const hit = list.find((x) => re.test(clean(labelFn(x))));
      if (hit) return hit;
    }
    return null;
  }

  const isCombo = (el) =>
    el.tagName === 'INPUT' && (el.getAttribute('role') === 'combobox' || el.hasAttribute('aria-autocomplete') ||
      !!el.closest('[class*="select__control"], [class*="Select-control"]'));
  const comboHasValue = (el) => {
    const box = el.closest('[class*="control" i]') || el.parentElement;
    return !!(box && box.querySelector('[class*="singleValue"], [class*="single-value"], [class*="multiValue"], [class*="multi-value"]'));
  };

  // react-select: walk up the React fiber to the Select's own onChange (Greenhouse recipe).
  function reactSelect(el, choices) {
    const k = Object.keys(el).find((x) => x.startsWith('__reactFiber') || x.startsWith('__reactInternalInstance'));
    if (!k || !el.id) return null;
    let f = el[k], h = 0, sel = null, setCountry = null, opts = null;
    while (f && h < 60) {
      const p = f.memoizedProps;
      if (p && typeof p === 'object') {
        if (Array.isArray(p.options) && p.inputId === el.id) {
          opts = opts || p.options;
          if (!sel && typeof p.onChange === 'function' && 'value' in p) sel = p;
        }
        if (!setCountry && typeof p.onChange === 'function' && /setCountry/.test(String(p.onChange))) setCountry = p;
      }
      f = f.return; h++;
    }
    if (!opts || !opts.length) return null;
    const flat = opts.flatMap((o) => (o && Array.isArray(o.options) ? o.options : [o]));
    const lab = (o) => (typeof o.label === 'string' ? o.label : String(o.value ?? ''));
    const o = pick(flat, choices, lab);
    if (!o) return { ok: false };
    if (el.id === 'country' && setCountry) setCountry.onChange(o);
    else if (sel) sel.onChange(o, { action: 'select-option', option: o });
    else return null;
    return { ok: true, text: lab(o) };
  }

  // Any other typeahead: type, wait for the list, click the matching option.
  async function typeAndPick(el, typed, choices) {
    el.focus();
    setNative(el, typed);
    for (let i = 0; i < 8; i++) {
      await sleep(250);
      const scope = el.getAttribute('aria-controls') && document.getElementById(el.getAttribute('aria-controls'));
      const opts = [...(scope || document).querySelectorAll('[role="option"], [class*="select__option"], .pac-item')].filter(isShown);
      const o = pick(opts, choices, textOf);
      if (o) {
        for (const t of ['mousedown', 'mouseup', 'click']) o.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
        await sleep(150);
        return { ok: true, text: textOf(o) };
      }
    }
    setNative(el, '');
    blurOut(el);
    return { ok: false };
  }

  // kind 'cv' or 'letter': the file saved on the settings page.
  function attachFile(el, kind) {
    const f = kind === 'letter' ? letter : cv;
    if (el.files && el.files.length) return { skip: true };
    if (/(^|\.)linkedin\.com$/.test(location.hostname)) return { flag: kind === 'letter' ? 'Cover letter: pick it on LinkedIn' : 'CV: pick your saved résumé on LinkedIn' };
    if (!f || !f.b64) return { flag: kind === 'letter' ? 'Cover letter: add the one for this company' : 'CV: add your PDF once on the extension settings page' };
    const bin = atob(f.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], f.name, { type: f.type || 'application/pdf' }));
    el.files = dt.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true };
  }

  // ---------- bookkeeping ----------

  const filled = [];
  const flags = [];
  const empty = [];
  const touched = new Set();
  const outlineTarget = (el) => {
    if (el.type === 'file' || el.type === 'radio') {
      let n = el;
      while (n && !isShown(n)) n = n.parentElement;
      return n || el;
    }
    if (isCombo(el)) return el.closest('[class*="control" i]') || el;
    return el;
  };
  const mark = (el, color) => {
    const t = outlineTarget(el);
    t.style.setProperty('outline', '2px solid ' + color, 'important');
    t.style.setProperty('outline-offset', '1px', 'important');
  };
  const noteFilled = (el, q, note) => { touched.add(el); filled.push(short(q)); mark(el, note ? AMBER : GREEN); if (note) flags.push(short(q) + ': ' + note); };
  const noteFlag = (el, q, why) => { touched.add(el); flags.push(short(q) + ': ' + why); mark(el, AMBER); };

  // ---------- collect ----------

  const controls = [...document.querySelectorAll('input, select, textarea')].filter((el) => {
    if (el.disabled) return false;
    const t = (el.type || '').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image', 'password', 'checkbox', 'radio', 'range', 'color', 'search'].includes(t)) return false;
    if (el.readOnly && !isCombo(el)) return false;
    if (t === 'file') return [el, el.parentElement, el.parentElement && el.parentElement.parentElement].some(isShown);
    return isShown(el);
  });

  // A styled upload box often ties the input's own <label> to the button text ("Choose file",
  // "Browse"), so the real question ("Resume / Curriculum Vitae") sits above it. Try the input's
  // own label and attributes first, then the heading of its field box.
  const fileKind = (s) => (/cover|motivation|anschreiben/.test(s) ? 'cover'
    : /resume|résumé|\bcv\b|curriculum|lebenslauf/.test(s) ? 'cv' : null);

  const tasks = controls.map((el) => {
    let q = labelOf(el);
    let ans;
    if (el.type === 'file') {
      let kind = fileKind(norm(q) + ' ' + attrHint(el));
      if (!kind) {
        const above = nearbyQuestion(el);
        kind = fileKind(norm(above));
        if (above) q = above;
      }
      ans = kind === 'cover' ? { file: 'letter' }
        : kind === 'cv' ? { file: 'cv' }
        : { flag: 'Upload left for you' };
    } else {
      ans = answerFor(el, q);
    }
    return { el, q: q || el.name || el.id || 'Unlabelled field', ans };
  });

  // Radio sets and Yes/No button pairs.
  const groups = [];
  const radioSets = new Map();
  for (const r of document.querySelectorAll('input[type=radio], [role="radio"]')) {
    if (r.disabled || !(isShown(r) || (r.labels && r.labels[0] && isShown(r.labels[0])))) continue;
    const key = r.tagName === 'INPUT' && r.name ? 'n:' + r.name : r.closest('[role="radiogroup"]') || r.parentElement;
    if (!radioSets.has(key)) radioSets.set(key, []);
    radioSets.get(key).push(r);
  }
  const groupQuestion = (items) => {
    const fs = items[0].closest('fieldset');
    const lg = fs && fs.querySelector('legend');
    if (lg && textOf(lg)) return textOf(lg);
    const rg = items[0].closest('[role="radiogroup"], [role="group"]');
    if (rg) {
      const s = labelOf(rg);
      if (s) return s;
    }
    let c = items[0].parentElement;
    while (c && !items.every((i) => c.contains(i))) c = c.parentElement;
    return c ? nearbyQuestion(c) : '';
  };
  const optionText = (r) =>
    clean((r.labels && r.labels.length ? textOf(r.labels[0]) : '') || r.getAttribute('aria-label') || (r.tagName !== 'INPUT' ? textOf(r) : '') || r.value || textOf(r.parentElement));
  for (const items of radioSets.values()) {
    groups.push({
      items, q: groupQuestion(items), optionText,
      answered: () => items.some((r) => r.checked || r.getAttribute('aria-checked') === 'true'),
      required: items.some((r) => r.required || r.getAttribute('aria-required') === 'true'),
    });
  }
  const ynSets = new Map();
  for (const b of document.querySelectorAll('button, [role="button"]')) {
    if (!/^(yes|no)$/i.test(textOf(b)) || !isShown(b)) continue;
    // a <button> with no type inside a form is a submit button; never click one
    if (b.tagName === 'BUTTON' && (b.getAttribute('type') || '').toLowerCase() !== 'button' && b.form) continue;
    if (!ynSets.has(b.parentElement)) ynSets.set(b.parentElement, []);
    ynSets.get(b.parentElement).push(b);
  }
  for (const items of ynSets.values()) {
    if (items.length !== 2) continue;
    groups.push({
      items, q: nearbyQuestion(items[0].parentElement) || nearbyQuestion(items[0]), optionText: textOf,
      answered: () => items.some((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || /(^|[\s_-])(active|selected|checked|isSelected)/i.test(b.className)),
      required: false,
    });
  }
  for (const g of groups) g.ans = g.q ? answerFor(g.items[0], g.q) : null;

  // Is this frame an application at all? A newsletter box with one email field is not.
  const matched = tasks.filter((t) => t.ans && !t.ans.skip).length + groups.filter((g) => g.ans && !g.ans.skip).length;
  const inApplication = [...tasks.map((t) => t.el), ...groups.map((g) => g.items[0])].some((el) => {
    const box = el.closest('form, [role="dialog"]');
    return box && /apply|application|applicant|candidate|resume|résumé|\bcv\b/i.test(textOf(box).slice(0, 4000));
  });
  if (matched < 2 && !(matched >= 1 && inApplication)) return { found: 0, filled: 0, flags: 0, empty: 0 };

  // ---------- fill: country and dial-code fields first, phone last ----------

  const order = (t) => (t.ans && (t.ans.tag === 'dial' || t.ans.tag === 'country') ? 0 : t.ans && t.ans.tag === 'phone' ? 2 : 1);
  tasks.sort((a, b) => order(a) - order(b));
  let dialSet = false;

  for (const t of tasks) {
    const { el, q, ans } = t;
    if (!ans || ans.skip) continue;
    try {
      if (ans.file) {
        const r = attachFile(el, ans.file);
        if (r.ok) noteFilled(el, q);
        else if (r.flag) noteFlag(el, q, r.flag);
        continue;
      }
      if (ans.flag) { noteFlag(el, q, ans.flag); continue; }

      if (el.tagName === 'SELECT') {
        if (el.value !== '' && el.selectedIndex > 0) continue;
        let choices = choicesOf(ans);
        if (ans.tag === 'phone') choices = dialChoices().slice(0, 2);
        const opts = [...el.options].filter((o) => !o.disabled && o.value !== '');
        const o = pick(opts, choices, (x) => x.text);
        if (!o) { if (choices.length) noteFlag(el, q, 'No matching option, your call'); continue; }
        setNative(el, o.value);
        blurOut(el);
        if (ok(P.dialCode) && dialRe().test(o.text)) dialSet = true;
        noteFilled(el, q);
        continue;
      }

      if (isCombo(el)) {
        if (el.value.trim() || comboHasValue(el)) continue;
        const choices = choicesOf(ans);
        if (!choices.length) continue;
        let r = reactSelect(el, choices);
        if (!r) {
          const typed = ans.combo || ans.text || (ans.choice === no ? 'No' : ans.choice === yes ? 'Yes' : '');
          r = typed ? await typeAndPick(el, typed, choices) : { ok: false };
        }
        if (r.ok) { if (ok(P.dialCode) && dialRe().test(r.text || '')) dialSet = true; noteFilled(el, q, ans.note); }
        else noteFlag(el, q, 'Could not pick an option, your call');
        continue;
      }

      // plain text box
      if (el.value.trim()) continue;
      let v = ans.text;
      if (ans.tag === 'phone') {
        // The number with its country code, unless a separate picker already holds the code.
        v = dialSet || !ok(P.dialCode) ? P.phone : dial() + ' ' + clean(P.phone);
        const iti = el.closest('.iti, .intl-tel-input');
        if (iti && ok(P.dialCode)) {
          const dc = textOf(iti.querySelector('.iti__selected-dial-code'));
          if (dc === dial()) v = P.phone;
          else if (dc) { noteFlag(el, q, 'Set the country code to ' + dial() + ' first'); continue; }
        }
        if (!ok(P.phone)) continue;
      } else if (ans.tag === 'dial') {
        v = dial();
      }
      if (v == null || v === '') continue;
      if (el.type === 'number' && !/^[\d.]+$/.test(v)) { noteFlag(el, q, 'Wants a number: your call'); continue; }
      if (el.type === 'url' && !/^https?:/.test(v)) continue;
      el.focus();
      setNative(el, v);
      blurOut(el);
      noteFilled(el, q, ans.note);
    } catch (e) {
      noteFlag(el, q, 'Could not fill (' + (e && e.message ? e.message.slice(0, 40) : 'error') + ')');
    }
  }

  for (const g of groups) {
    const { items, q, ans } = g;
    if (!ans || ans.skip || g.answered()) continue;
    if (ans.flag) { noteFlag(items[0], q, ans.flag); continue; }
    const choices = choicesOf(ans);
    const target = pick(items, choices, g.optionText);
    if (!target) { if (choices.length) noteFlag(items[0], q, 'No matching option, your call'); continue; }
    target.click();
    items.forEach((i) => touched.add(i));
    noteFilled(target, q);
  }

  // ---------- what is still required and empty ----------

  const rawLabelRequired = (q) => /[*✱]|\(required\)/i.test(q);
  for (const t of tasks) {
    const { el, q } = t;
    if (touched.has(el)) continue;
    const req = el.required || el.getAttribute('aria-required') === 'true' || rawLabelRequired(q);
    if (!req) continue;
    const isEmpty = el.type === 'file' ? !(el.files && el.files.length)
      : el.tagName === 'SELECT' ? el.value === '' || el.selectedIndex < 0
      : isCombo(el) ? !el.value.trim() && !comboHasValue(el)
      : !el.value.trim();
    if (isEmpty) { empty.push(short(t.q)); mark(el, AMBER); }
  }
  for (const g of groups) {
    if (g.items.some((i) => touched.has(i)) || g.answered()) continue;
    if (g.required || rawLabelRequired(g.q)) { empty.push(short(g.q || 'Choice')); mark(g.items[0], AMBER); }
  }
  for (const c of document.querySelectorAll('input[type=checkbox]')) {
    if (c.checked || !(c.required || c.getAttribute('aria-required') === 'true')) continue;
    if (!(isShown(c) || (c.labels && c.labels[0] && isShown(c.labels[0])))) continue;
    empty.push(short(labelOf(c) || 'Checkbox') + ' (tick it yourself)');
    mark(c, AMBER);
  }

  // ---------- summary card ----------

  const old = document.getElementById(HOST_ID);
  if (old) old.remove();
  const host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: '2147483647' });
  const root = host.attachShadow({ mode: 'open' });
  const mk = (tag, style, text) => { const e = document.createElement(tag); Object.assign(e.style, style || {}); if (text != null) e.textContent = text; return e; };
  const card = mk('div', {
    width: '320px', maxHeight: '70vh', overflowY: 'auto', background: '#ffffff', color: '#1f2328',
    font: '13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    border: '1px solid #d0d7de', borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: '12px 14px',
  });
  const head = mk('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' });
  head.append(mk('strong', { fontSize: '14px' }, filled.length ? `Filled ${filled.length} field${filled.length === 1 ? '' : 's'}` : 'Nothing new to fill'));
  const x = mk('button', { border: '0', background: 'transparent', fontSize: '18px', cursor: 'pointer', color: '#57606a', padding: '0 2px' }, '×');
  x.type = 'button';
  x.addEventListener('click', () => host.remove());
  head.append(x);
  card.append(head);
  if (P.jobCountry) card.append(mk('div', { marginTop: '4px', color: '#57606a', fontSize: '12px' }, `Job in ${P.jobCountry} (read from ${P.jobCountryFrom || 'the page'}). Visa answers follow it.`));
  const section = (title, items, color) => {
    if (!items.length) return;
    card.append(mk('div', { marginTop: '10px', fontWeight: '600', color }, title));
    const ul = mk('ul', { margin: '4px 0 0', paddingLeft: '18px' });
    items.slice(0, 12).forEach((s) => ul.append(mk('li', {}, s)));
    if (items.length > 12) ul.append(mk('li', { color: '#57606a' }, `+${items.length - 12} more`));
    card.append(ul);
  };
  section('Check these', flags, AMBER);
  section('Required and still empty', empty, '#b91c1c');
  card.append(mk('div', { marginTop: '10px', color: '#57606a', fontSize: '12px' },
    'Green = filled, amber = yours. Nothing was submitted: read it through, then submit yourself.'));
  root.append(card);
  (document.body || document.documentElement).append(host);

  return { found: tasks.length + groups.length, filled: filled.length, flags: flags.length, empty: empty.length };
}

// Shown in the top frame when no frame held an application form.
function jobAutofillNothing() {
  const id = '__job_autofill_toast__';
  const old = document.getElementById(id);
  if (old) old.remove();
  const host = document.createElement('div');
  host.id = id;
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: '2147483647' });
  const card = document.createElement('div');
  Object.assign(card.style, {
    background: '#ffffff', color: '#1f2328', font: '13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    border: '1px solid #d0d7de', borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: '12px 14px', maxWidth: '300px',
  });
  card.textContent = 'No application form found on this page. Open the form itself (click "Apply") and try again.';
  host.attachShadow({ mode: 'open' }).append(card);
  (document.body || document.documentElement).append(host);
  setTimeout(() => host.remove(), 6000);
}
