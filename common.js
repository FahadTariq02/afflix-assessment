/* Shared helpers for the candidate test and the admin panel */
(function () {
  const API = () => (window.AFFLIX_CONFIG && window.AFFLIX_CONFIG.apiUrl) || '';

  async function api(action, payload) {
    const url = API();
    if (!url || url.indexOf('http') !== 0) throw new Error('The site is not connected to its Google Sheet yet (config.js has no API URL).');
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        // text/plain keeps this a "simple" request, so Google Apps Script accepts it without a CORS preflight
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action }, payload || {}))
      });
    } catch (e) { throw new Error('Could not reach the server. Check your internet connection and try again.'); }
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
        cur = { title: it.title, help: it.help || '', items: [], item: it };
      } else {
        cur.items.push(it);
      }
    });
    secs.push(cur);
    return secs.filter(s => s.items.length);
  }

  function isAiSection(title) { return /AI\s*&\s*TOOLS/i.test(title || ''); }
  function shortTitle(t) { return String(t || '').replace('Afflix Assessment – ', ''); }

  function toast(msg, kind) {
    let box = $('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
    box.appendChild(t); setTimeout(() => t.remove(), 3200);
  }

  function modal(html, onMount) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal stack" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', e => { if (e.target === bg) close(); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
    if (onMount) onMount(bg, close);
    return close;
  }

  function confirmBox(title, text, okLabel, danger) {
    return new Promise(resolve => {
      modal(`<h2>${esc(title)}</h2><p class="muted" style="white-space:pre-line">${esc(text)}</p>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button>
        <button class="btn ${danger ? 'dark' : 'primary'}" data-ok>${esc(okLabel || 'OK')}</button></div>`, (bg, close) => {
        $('[data-x]', bg).onclick = () => { close(); resolve(false); };
        $('[data-ok]', bg).onclick = () => { close(); resolve(true); };
      });
    });
  }

  // ---- pictures attached to questions (stored in the Google Sheet, fetched by id) ----
  const imgCache = {};
  function imageData(id) {
    if (!imgCache[id]) imgCache[id] = api('image', { id: id }).then(r => r.dataUrl).catch(e => { delete imgCache[id]; throw e; });
    return imgCache[id];
  }
  function imagesHtml(images, small) {
    if (!Array.isArray(images) || !images.length) return '';
    return `<div class="qimgs ${small ? 'small' : ''} ${images.length === 1 ? 'one' : ''}">${images.map(im => `<figure class="qimg">
      <button type="button" class="qimg-frame" data-zoom="${esc(im.id)}" aria-label="Open picture full size"><img data-img="${esc(im.id)}" alt="${esc(im.caption || 'Picture for this question')}"></button>
      ${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`;
  }
  function hydrateImages(root) {
    $all('img[data-img]:not([src])', root).forEach(img => {
      const fr = img.closest('.qimg-frame'); if (fr) fr.classList.add('loading');
      imageData(img.dataset.img).then(src => { img.src = src; if (fr) fr.classList.remove('loading'); },
        () => { if (fr) { fr.classList.remove('loading'); fr.classList.add('broken'); } });
    });
    $all('[data-zoom]', root).forEach(b => b.onclick = () => imageData(b.dataset.zoom).then(src => {
      modal(`<img src="${src}" alt="" style="display:block;width:100%;height:auto;border-radius:8px">
        <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Close</button></div>`,
        (bg, close) => { bg.querySelector('.modal').style.maxWidth = 'min(1100px, 96vw)'; $('[data-x]', bg).onclick = close; });
    }).catch(() => toast('That picture could not load.', 'bad')));
  }

  // The full process, shown on the public home page and the admin home
  const FUNNEL = [
    { who: 'Admin', title: 'Pick the paper', text: 'Level 1 for freshers, Level 2 for APCs 2–3 months in, Level 3 for senior APCs and TLs, Ads Manager for the ads team.' },
    { who: 'Admin', title: 'Review or edit it', text: 'Read the questions, change anything, or download the paper and answer key as PDF.' },
    { who: 'Admin', title: 'Create test links', text: 'Paste names in the admin panel. Each person gets their own one-time link.' },
    { who: 'Candidate', title: 'Take the timed test', text: 'Opens from the link, saves as they type, and submits itself when time runs out.' },
    { who: 'System', title: 'Auto-scoring', text: 'Multiple-choice and sample-approval grids are scored on submit. Tab switches and pastes are recorded.' },
    { who: 'Admin', title: 'Grade, override, rate', text: 'Score written answers against the key, override any score, set a final rating, export results.' }
  ];

  function funnelHtml() {
    return `<div class="funnel">${FUNNEL.map((s, i) => `
      <div class="step ${s.who === 'Candidate' ? 'accent' : ''}">
        <span class="who badge ${s.who === 'Candidate' ? 'accent' : s.who === 'System' ? 'info' : ''}">${s.who}</span>
        <div class="num">${i + 1}</div><h4>${esc(s.title)}</h4><p>${esc(s.text)}</p></div>`).join('')}</div>`;
  }

  window.AF = { api, esc, rich, $, $all, fmtDate, sectionsOf, isAiSection, shortTitle, toast, modal, confirmBox, FUNNEL, funnelHtml, imageData, imagesHtml, hydrateImages };
})();
