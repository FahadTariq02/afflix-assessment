/* Shared helpers for the candidate test and the admin panel */
(function () {
  const API = () => (window.AFFLIX_CONFIG && window.AFFLIX_CONFIG.apiUrl) || '';

  async function api(action, payload) {
    const url = API();
    if (!url || url.indexOf('http') !== 0) throw new Error('The site is not connected to its Google Sheet yet (config.js has no API URL).');
    const res = await fetch(url, {
      method: 'POST',
      // text/plain keeps this a "simple" request, so Google Apps Script accepts it without a CORS preflight
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
    if (!res.ok) throw new Error('Server error (' + res.status + ')');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // escape, then turn URLs and tiktok.com/@handles into links
  function rich(s) {
    let h = esc(s);
    h = h.replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    h = h.replace(/(^|[\s(])(tiktok\.com\/@[A-Za-z0-9._]+)/g, '$1<a href="https://www.$2" target="_blank" rel="noopener">$2</a>');
    return h;
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function sectionsOf(paper) {
    // group items into sections; header items before the first section go into "Your details"
    const secs = [];
    let cur = { title: 'Your details', help: '', items: [], intro: true };
    paper.items.forEach(it => {
      if (it.type === 'section') {
        if (cur.items.length || cur.intro) secs.push(cur);
        cur = { title: it.title, help: it.help || '', items: [] };
      } else {
        cur.items.push(it);
      }
    });
    secs.push(cur);
    return secs.filter(s => s.items.length);
  }

  function isAiSection(title) { return /AI\s*&\s*TOOLS/i.test(title || ''); }

  window.AF = { api, esc, rich, $, $all, fmtDate, sectionsOf, isAiSection };
})();
