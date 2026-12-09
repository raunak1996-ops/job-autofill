// Clicking the toolbar icon (or Alt+Shift+F) fills every frame of the current tab.
// Nothing leaves the browser: the profile and CV live in chrome.storage.local.

importScripts('countries.js', 'profile_defaults.js', 'fill.js');

function badge(tabId, text, color) {
  chrome.action.setBadgeText({ tabId, text });
  chrome.action.setBadgeBackgroundColor({ tabId, color });
}

async function fillTab(tab) {
  const { profile = {}, salaries = DEFAULT_SALARIES, cv = null, letter = null, letterText = '', education = [], work = [] } =
    await chrome.storage.local.get(['profile', 'salaries', 'cv', 'letter', 'letterText', 'education', 'work']);
  const P = { ...DEFAULT_PROFILE, ...profile, salaries, letterText, education, work, geo: { countries: COUNTRIES, eu: EU_MEMBERS, cities: CITIES, currencies: CURRENCIES } };

  let results;
  try {
    // Which country is the job in? Every frame is asked first, the top page winning, because an
    // embedded application form usually cannot see the job's location but the page around it can.
    const det = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true }, world: 'MAIN', func: jobAutofill, args: [P, null, 'detect'],
    });
    const hits = (det || []).filter((r) => r && r.result && r.result.country);
    const best = hits.find((r) => r.frameId === 0) || hits[0];
    if (best) { P.jobCountry = best.result.country; P.jobCountryFrom = best.result.from; }

    results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      world: 'MAIN',
      func: jobAutofill,
      args: [P, cv, null, letter],
    });
  } catch (e) {
    // chrome:// pages, the Web Store and PDFs cannot be scripted
    badge(tab.id, '!', '#b91c1c');
    console.warn('Job Autofill:', e);
    return { ok: false, error: 'this page cannot be filled' };
  }

  const sum = { ok: true, found: 0, filled: 0, open: 0 };
  for (const r of results || []) {
    const x = (r && r.result) || {};
    sum.found += x.found || 0;
    sum.filled += x.filled || 0;
    sum.open += (x.flags || 0) + (x.empty || 0);
  }

  if (!sum.found) {
    badge(tab.id, '', '#1f9d55');
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: jobAutofillNothing }).catch(() => {});
    return sum;
  }
  badge(tab.id, String(sum.filled), sum.open ? '#d97706' : '#1f9d55');
  return sum;
}

chrome.action.onClicked.addListener((tab) => {
  if (tab && tab.id != null) fillTab(tab);
});

// The start signal from trigger.js. Runs only for the top page of a tab, and only when the key
// matches the automation key: blank means off, and a short key is refused.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'job-autofill:fill') return false;
  (async () => {
    if (!sender.tab || sender.tab.id == null || sender.frameId !== 0) return { ok: false, error: 'not a page' };
    const { automationKey } = await chrome.storage.local.get('automationKey');
    const key = automationKey != null ? automationKey : (typeof DEFAULT_AUTOMATION_KEY === 'string' ? DEFAULT_AUTOMATION_KEY : '');
    if (!key || key.length < 16 || msg.key !== key) return { ok: false, error: 'automation is off or the key is wrong' };
    return fillTab(sender.tab);
  })().then(sendResponse, () => sendResponse({ ok: false, error: 'fill failed' }));
  return true; // answered asynchronously
});
