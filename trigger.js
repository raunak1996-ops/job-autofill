// Lets a browser assistant start a fill without the toolbar click or keyboard shortcut, which
// only a real person can press. The page posts {type: 'job-autofill:fill', key}; the fill runs
// only if the key matches the automation key on the settings page, which is blank (off) unless
// you set one. The reply gives counts only, never your details.
window.addEventListener('message', (e) => {
  const d = e.data;
  if (e.source !== window || !d || d.type !== 'job-autofill:fill' || typeof d.key !== 'string') return;
  chrome.runtime.sendMessage({ type: 'job-autofill:fill', key: d.key }, (res) => {
    const r = chrome.runtime.lastError ? { ok: false, error: 'extension unavailable' } : res || { ok: false };
    window.postMessage({ type: 'job-autofill:done', ok: !!r.ok, found: r.found || 0, filled: r.filled || 0, open: r.open || 0, error: r.error || '' }, '*');
  });
});
