// Clicking the toolbar icon (or Alt+Shift+F) fills every frame of the current tab.
// Nothing leaves the browser: the profile and CV live in chrome.storage.local.

importScripts('profile_defaults.js', 'fill.js');

function badge(tabId, text, color) {
  chrome.action.setBadgeText({ tabId, text });
  chrome.action.setBadgeBackgroundColor({ tabId, color });
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || tab.id == null) return;
  const { profile = {}, salary = '', cv = null } = await chrome.storage.local.get(['profile', 'salary', 'cv']);
  const P = { ...DEFAULT_PROFILE, ...profile, salary };

  let results;
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      world: 'MAIN',
      func: jobAutofill,
      args: [P, cv],
    });
  } catch (e) {
    // chrome:// pages, the Web Store and PDFs cannot be scripted
    badge(tab.id, '!', '#b91c1c');
    console.warn('Job Autofill:', e);
    return;
  }

  const sum = { found: 0, filled: 0, open: 0 };
  for (const r of results || []) {
    const x = (r && r.result) || {};
    sum.found += x.found || 0;
    sum.filled += x.filled || 0;
    sum.open += (x.flags || 0) + (x.empty || 0);
  }

  if (!sum.found) {
    badge(tab.id, '', '#1f9d55');
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: jobAutofillNothing }).catch(() => {});
    return;
  }
  badge(tab.id, String(sum.filled), sum.open ? '#d97706' : '#1f9d55');
});
