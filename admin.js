/* Admin panel v2: overview, papers (PDF + editor), test links, submissions (grading, overrides, rating) */
(function () {
  const { api, esc, rich, $, $all, fmtDate, sectionsOf, shortTitle, toast, modal, confirmBox, funnelHtml, imageData, imagesHtml, hydrateImages } = window.AF;
  const app = $('#app');
  const RATINGS = ['Ready for next tier', 'Solid at current tier', 'Needs coaching', 'Not a fit'];
  const A = {
    pw: sessionStorage.getItem('afflix_pw') || '', v2: false, papers: [], subs: [], codes: [],
    filter: { paper: '', status: '', q: '' }, ed: null, created: null
  };
  const call = (action, p) => api(action, Object.assign({ password: A.pw }, p || {}));
  const paperOf = id => A.papers.find(x => x.id === id);
  const paperName = id => { const p = paperOf(id); return p ? shortTitle(p.title) : id; };
  const r1 = n => Math.round(Number(n || 0) * 10) / 10;
  const scorable = it => ['mcq', 'para', 'grid'].includes(it.type) && Number(it.points) > 0;
  const isAuto = it => it.type === 'mcq' || it.type === 'grid';
  const ratingFor = t => t >= 80 ? RATINGS[0] : t >= 60 ? RATINGS[1] : t >= 40 ? RATINGS[2] : RATINGS[3];
  const ratingKind = r => ({ [RATINGS[0]]: 'ok', [RATINGS[1]]: 'info', [RATINGS[2]]: 'warn', [RATINGS[3]]: 'bad' }[r] || '');
  const TYPES = { mcq: 'Multiple choice', para: 'Written answer', grid: 'Approve / reject grid', short: 'Short text (not scored)', text: 'Info block (no answer)' };

  /* ================= login & boot ================= */
  function screenLogin(err) {
    $('#topActions').innerHTML = '<a class="btn sm ghost" href="index.html">Candidate page</a>';
    app.innerHTML = `<div class="narrow" style="max-width:440px"><div class="card stack">
      <div class="eyebrow">Admin</div><h1>Sign in</h1>
      <p class="muted">Manage papers, send test links and grade submissions.</p>
      ${err ? `<div class="alert">${esc(err)}</div>` : ''}
      <form id="lf" class="stack"><label class="field"><span>Admin password</span><input type="password" id="pw" required autocomplete="current-password"></label>
      <button class="btn primary block" id="lb">Sign in</button></form></div></div>`;
    $('#lf').addEventListener('submit', async e => {
      e.preventDefault(); A.pw = $('#pw').value; const b = $('#lb'); b.disabled = true; b.textContent = 'Signing in…';
      try { await boot(); sessionStorage.setItem('afflix_pw', A.pw); } catch (er) { A.pw = ''; screenLogin(er.message); }
    });
  }

  async function boot() {
    try { A.papers = (await call('admin.getPapers')).papers; A.v2 = true; }
    catch (e) {
      if (!/Unknown action/i.test(e.message)) throw e;
      A.v2 = false; A.papers = (await call('admin.papers')).papers;
    }
    await Promise.all([loadSubs(), loadCodes()]);
    $('#topActions').innerHTML = `<a class="btn sm ghost" href="index.html" target="_blank">Candidate page ↗</a>
      <button class="btn sm ghost" id="refresh">Refresh</button><button class="btn sm" id="logout">Sign out</button>`;
    $('#refresh').onclick = async () => {
      const b = $('#refresh'); b.disabled = true;
      try { await Promise.all([loadSubs(), loadCodes(), A.v2 ? call('admin.getPapers').then(r => { if (!A.ed || !A.ed.dirty) A.papers = r.papers; }) : 0]); route(); toast('Up to date'); }
      catch (e) { toast(e.message, 'bad'); } finally { b.disabled = false; }
    };
    $('#logout').onclick = () => { sessionStorage.removeItem('afflix_pw'); A.pw = ''; location.hash = ''; screenLogin(); };
    window.onhashchange = () => {
      if (A.ed && A.ed.dirty && !location.hash.startsWith('#edit/' + A.ed.paper.id)) {
        if (!confirm('You have unsaved changes to this paper. Leave without saving?')) { history.replaceState(null, '', '#edit/' + A.ed.paper.id); return; }
        A.ed = null;
      }
      route();
    };
    route();
  }
  async function loadSubs() { A.subs = (await call('admin.list')).submissions.filter(s => !String(s.code).includes('~old')); }
  async function loadCodes() { A.codes = (await call('admin.codes')).codes; }
  window.addEventListener('beforeunload', e => { if (A.ed && A.ed.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= shell & routing ================= */
  function shell(active) {
    const waiting = A.subs.filter(s => s.status !== 'Graded').length;
    const open = A.codes.filter(c => c.status !== 'submitted').length;
    const nav = (h, label, count, icon) => `<a class="navitem ${active === h ? 'active' : ''}" href="#${h}"><span>${icon} ${label}</span>${count ? `<span class="count">${count}</span>` : ''}</a>`;
    app.innerHTML = `<div class="admin">
      <aside class="aside">
        <div class="aside-label">Workspace</div>
        ${nav('home', 'Overview', 0, '◧')}
        ${nav('papers', 'Papers', A.papers.length, '▤')}
        ${nav('links', 'Test links', open, '⧉')}
        ${nav('subs', 'Submissions', waiting, '✓')}
        <div class="aside-label aside-note">Rating bands</div>
        <div class="xs muted aside-note" style="padding:0 .75rem;line-height:1.7">80+ Ready for next tier<br>60–79 Solid at current tier<br>40–59 Needs coaching<br>Below 40 Not a fit</div>
      </aside>
      <main class="main" id="view"></main></div>`;
    return $('#view');
  }
  function v1Banner() {
    return A.v2 ? '' : `<div class="alert warn" style="margin-bottom:1rem"><b>Update the backend to unlock paper editing, PDF downloads and rating overrides.</b>
      Paste the new Afflix_Assessment_Backend.gs into Apps Script, run <b>setup</b>, then Deploy → Manage deployments → Edit → New version.</div>`;
  }

  function route() {
    const h = (location.hash || '#home').slice(1);
    const [page, arg] = [h.split('/')[0], decodeURIComponent(h.split('/').slice(1).join('/'))];
    if (page === 'papers') return viewPapers();
    if (page === 'edit' && arg) return viewEditor(arg);
    if (page === 'links') return viewLinks();
    if (page === 'subs') return viewSubs();
    if (page === 'sub' && arg) return viewSub(arg);
    return viewHome();
  }

  /* ================= overview ================= */
  function viewHome() {
    const v = shell('home');
    const graded = A.subs.filter(s => s.status === 'Graded');
    const avg = graded.length ? r1(graded.reduce((a, s) => a + Number(s.total || 0), 0) / graded.length) : '–';
    const inProg = A.codes.filter(c => c.status === 'in progress').length;
    v.innerHTML = `${v1Banner()}
      <div class="page-head"><div><h1>Overview</h1><p>Everything from picking a paper to the final rating, in one place.</p></div>
        <span class="spacer"></span><a class="btn primary" href="#links">+ Create test links</a></div>
      <div class="kpis">
        <div class="kpi"><b>${A.codes.length}</b><span>Test links created</span></div>
        <div class="kpi"><b>${inProg}</b><span>Taking the test now</span></div>
        <div class="kpi"><b>${A.subs.filter(s => s.status !== 'Graded').length}</b><span>Waiting for grading</span></div>
        <div class="kpi"><b>${avg}</b><span>Average score (graded)</span></div>
      </div>
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-head"><h2 style="margin:0">How to use the system</h2></div>
        ${funnelHtml()}
        <div class="grid3" style="margin-top:1rem">
          <a class="btn block" href="#papers">1–2 · Review, edit or download papers</a>
          <a class="btn block" href="#links">3 · Create and send test links</a>
          <a class="btn block" href="#subs">6 · Grade and rate submissions</a>
        </div>
      </div>
      <h2>Papers</h2>
      <div class="grid4" style="margin-bottom:1.5rem">${A.papers.map(paperTile).join('')}</div>
      <div class="row" style="margin-bottom:.5rem"><h2 style="margin:0">Latest submissions</h2><span class="spacer"></span><a class="small" href="#subs">See all →</a></div>
      ${A.subs.length ? subsTable(A.subs.slice(0, 6)) : `<div class="card empty"><h3>No submissions yet</h3><p>Create test links and send them to your team. Results appear here as soon as someone submits.</p><a class="btn primary" href="#links">Create test links</a></div>`}`;
    bindPaperTiles(v); bindSubRows(v);
  }

  function paperStats(p) {
    const items = p.items || [];
    const pts = items.filter(scorable).reduce((a, it) => a + Number(it.points), 0);
    const qs = items.filter(i => !['section', 'text'].includes(i.type)).length;
    return { pts, qs };
  }
  function paperTile(p) {
    const st = paperStats(p);
    const subs = A.subs.filter(s => s.paper === p.id).length;
    return `<div class="card paper-tile">
      <div class="row"><h3 style="margin:0">${esc(shortTitle(p.title).replace(/\s*\(.*\)$/, ''))}</h3><span class="spacer"></span><span class="badge">${p.minutes} min</span></div>
      <div class="small muted">${esc((shortTitle(p.title).match(/\((.*)\)/) || [, 'Ads team'])[1])}</div>
      <div class="meta xs muted">${A.v2 ? `${st.qs} questions · ${st.pts} pts · ` : ''}${subs} submission${subs === 1 ? '' : 's'}
        ${p.version ? ` · <span class="badge info">Edited v${p.version}</span>` : ''}</div>
      <div class="row" style="margin-top:auto;padding-top:.6rem;gap:.4rem">
        <button class="btn sm" data-pdf="${p.id}" ${A.v2 ? '' : 'disabled title="Update the backend first"'}>⤓ PDF</button>
        <button class="btn sm" data-pdfkey="${p.id}" ${A.v2 ? '' : 'disabled title="Update the backend first"'}>⤓ With key</button>
        <a class="btn sm ${A.v2 ? '' : 'disabled'}" href="${A.v2 ? '#edit/' + p.id : '#papers'}">✎ Edit</a>
      </div></div>`;
  }
  function bindPaperTiles(root) {
    $all('[data-pdf]', root).forEach(b => b.onclick = () => downloadPdf(paperOf(b.dataset.pdf), false, b));
    $all('[data-pdfkey]', root).forEach(b => b.onclick = () => downloadPdf(paperOf(b.dataset.pdfkey), true, b));
  }

  /* ================= papers ================= */
  function viewPapers() {
    const v = shell('papers');
    v.innerHTML = `${v1Banner()}
      <div class="page-head"><div><h1>Papers</h1><p>Download any paper as a PDF, with or without the answer key, or edit its questions.</p></div></div>
      <div class="tablewrap" style="max-height:none"><table class="data"><thead><tr>
        <th>Paper</th><th class="num">Time</th><th class="num">Questions</th><th class="num">Points</th><th>Version</th><th></th></tr></thead><tbody>
        ${A.papers.map(p => { const st = paperStats(p); return `<tr>
          <td><b>${esc(shortTitle(p.title))}</b><div class="xs muted">${esc((p.description || '').slice(0, 110))}${(p.description || '').length > 110 ? '…' : ''}</div></td>
          <td class="num">${p.minutes} min</td><td class="num">${A.v2 ? st.qs : '–'}</td>
          <td class="num">${A.v2 ? `<span class="badge ${st.pts === 100 ? 'ok' : 'warn'}">${st.pts}</span>` : '–'}</td>
          <td>${p.version ? `<span class="badge info">v${p.version}</span><div class="xs muted">${fmtDate(p.savedAt)}</div>` : '<span class="badge">Original</span>'}</td>
          <td><div class="row" style="gap:.35rem;flex-wrap:nowrap;justify-content:flex-end">
            <button class="btn sm" data-pdf="${p.id}" ${A.v2 ? '' : 'disabled'}>⤓ Question paper</button>
            <button class="btn sm" data-pdfkey="${p.id}" ${A.v2 ? '' : 'disabled'}>⤓ With answer key</button>
            ${A.v2 ? `<a class="btn sm primary" href="#edit/${p.id}">✎ Edit</a>` : ''}</div></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="alert info" style="margin-top:1rem">The <b>question paper</b> PDF is safe to print for a paper-based test. The <b>answer key</b> PDF includes correct options, expected grid answers and grading notes; keep it with the graders only.
      Edits apply to test links that start after you save; anyone already taking a test keeps the version they started with.</div>`;
    bindPaperTiles(v);
  }

  /* ---------- PDF ---------- */
  let jspdfP = null;
  function loadJsPDF() {
    if (window.jspdf) return Promise.resolve();
    if (!jspdfP) jspdfP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      s.onload = res; s.onerror = () => { jspdfP = null; rej(new Error('Could not load the PDF tool. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
    return jspdfP;
  }
  const latin = s => String(s == null ? '' : s)
    .replace(/[‘’‛]/g, "'").replace(/[“”„]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...')
    .replace(/[•●▪◦]/g, '-').replace(/→/g, '->').replace(/←/g, '<-').replace(/≥/g, '>=').replace(/≤/g, '<=')
    .replace(/✓|✔/g, 'v').replace(/[✗✘]/g, 'x').replace(/\u00a0/g, ' ').replace(/[^\x00-\xFF]/g, '');

  async function downloadPdf(p, withKey, btn) {
    if (!p || !p.items) return toast('Update the backend to download PDFs.', 'bad');
    const label = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
    try {
      await loadJsPDF();
      const ids = [...new Set(p.items.flatMap(it => (it.images || []).map(im => im.id)))];
      const pics = {}; let missing = 0;
      await Promise.all(ids.map(id => imageData(id).then(src => { pics[id] = src; }, () => { missing++; })));
      const doc = buildPdf(p, withKey, pics);
      if (missing) toast(`${missing} picture${missing > 1 ? 's' : ''} could not load and ${missing > 1 ? 'were' : 'was'} left out of the PDF.`, 'bad');
      const name = shortTitle(p.title).replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim();
      doc.save(`Afflix ${name} - ${withKey ? 'Answer key' : 'Question paper'}.pdf`);
      toast('PDF downloaded', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
  }

  function buildPdf(p, withKey, pics) {
    pics = pics || {};
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 50, CW = W - 2 * M;
    let y = M;
    const ensure = h => { if (y + h > H - M - 14) { doc.addPage(); y = M; } };
    const font = (size, style, color) => { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor.apply(doc, color || [25, 28, 35]); };
    function text(s, o) {
      o = o || {}; const size = o.size || 10, indent = o.indent || 0, lh = size * (o.lh || 1.38);
      font(size, o.style, o.color);
      const lines = doc.splitTextToSize(latin(s), CW - indent - (o.pad ? 16 : 0));
      lines.forEach(l => {
        ensure(lh);
        if (o.fill) { doc.setFillColor.apply(doc, o.fill); doc.rect(M + indent, y - 1, CW - indent, lh + 0.5, 'F'); }
        if (o.bar) { doc.setFillColor.apply(doc, o.bar); doc.rect(M + indent, y - 1, 2.5, lh + 0.5, 'F'); }
        font(size, o.style, o.color);
        doc.text(l, M + indent + (o.pad ? 9 : 0), y + size * 0.95); y += lh;
      });
      y += o.gap === undefined ? 4 : o.gap;
    }
    function pictures(list, indent) {
      (list || []).forEach(im => {
        const src = pics[im.id]; if (!src) return;
        let props; try { props = doc.getImageProperties(src); } catch (e) { return; }
        const maxW = CW - indent, maxH = 300;
        const sc = Math.min(maxW / props.width, maxH / props.height, 1);
        const w = props.width * sc, h = props.height * sc;
        ensure(h + 8);
        const fmt = /^data:image\/png/.test(src) ? 'PNG' : 'JPEG';
        try { doc.addImage(src, fmt, M + indent, y, w, h, im.id, 'FAST'); } catch (e) { return; }
        doc.setDrawColor(222, 226, 232); doc.setLineWidth(0.5); doc.rect(M + indent, y, w, h);
        y += h + 4;
        if (im.caption) text(im.caption, { size: 8.5, style: 'italic', color: [110, 116, 130], indent, gap: 4 }); else y += 4;
      });
    }
    const rule = () => { ensure(10); doc.setDrawColor(222, 226, 232); doc.setLineWidth(0.6); doc.line(M, y, W - M, y); y += 10; };

    // cover block
    text('AFFLIX MEDIA · TEAM ASSESSMENT', { size: 8, style: 'bold', color: [229, 41, 75], gap: 2 });
    text(shortTitle(p.title), { size: 19, style: 'bold', gap: 4 });
    const st = paperStats(p);
    text(`${p.minutes} minutes · ${st.qs} questions · ${st.pts} points${withKey ? ' · ANSWER KEY: graders only' : ''}`, { size: 9.5, color: [110, 116, 130], gap: 8 });
    if (p.description) text(p.description, { size: 10, color: [60, 66, 80], gap: 8 });
    if (!withKey) {
      text('Name: ______________________________     Date: ______________     Score: ______ / ' + st.pts, { size: 10, gap: 10 });
    }
    rule();

    let n = 0;
    sectionsOf(p).forEach(sec => {
      ensure(60);
      y += 4;
      text(sec.title, { size: 13, style: 'bold', gap: 3 });
      if (sec.help) text(sec.help, { size: 9, color: [70, 76, 90], fill: [246, 247, 249], pad: true, gap: 8 });
      sec.items.forEach(it => {
        if (it.type === 'text') { text(it.title + (it.help ? '\n' + it.help : ''), { size: 9, color: [24, 73, 169], fill: [239, 248, 255], pad: true, gap: 8 }); pictures(it.images, 0); return; }
        n++;
        ensure(40);
        const pts = it.points ? `  (${it.points} pt${it.points > 1 ? 's' : ''})` : '';
        text(`Q${n}. ${it.title}${pts}`, { size: 10.5, style: 'bold', gap: 3 });
        if (it.help && it.type !== 'grid') text(it.help, { size: 9, color: [70, 76, 90], indent: 14, bar: [208, 213, 221], pad: true, gap: 5 });
        pictures(it.images, 14);
        if (it.type === 'mcq') {
          (it.choices || []).forEach((c, i) => {
            const right = withKey && it.correct === i;
            text(`${'ABCDEFGH'[i]}.  ${c}${right ? '   <- correct' : ''}`, { size: 9.5, indent: 14, style: right ? 'bold' : 'normal', color: right ? [6, 118, 71] : [40, 44, 52], gap: 2 });
          });
          y += 4;
        } else if (it.type === 'short') {
          ensure(22); doc.setDrawColor(190, 195, 205); doc.line(M + 14, y + 14, W - M, y + 14); y += 24;
        } else if (it.type === 'para' && !withKey) {
          const lines = Math.min(12, 5 + Math.round(Number(it.points || 0) / 2));
          for (let i = 0; i < lines; i++) { ensure(20); doc.setDrawColor(215, 219, 226); doc.line(M + 14, y + 16, W - M, y + 16); y += 20; }
          y += 6;
        } else if (it.type === 'grid') {
          if (it.help) text(it.help, { size: 9, color: [70, 76, 90], indent: 14, bar: [208, 213, 221], pad: true, gap: 5 });
          gridTable(it);
        }
        if (withKey && it.key) text('Grading key: ' + it.key, { size: 9, color: [5, 79, 49], fill: [236, 253, 243], pad: true, indent: 14, gap: 8 });
        y += 6;
      });
      rule();
    });

    function gridTable(it) {
      const x0 = M + 14, tw = CW - 14;
      const cols = withKey ? ['Expected answer'] : it.cols;
      const firstW = withKey ? tw * 0.42 : Math.min(tw * 0.34, 170);
      const cw = (tw - firstW) / cols.length;
      font(7.5, 'bold', [90, 96, 110]);
      const headLines = cols.map(c => doc.splitTextToSize(latin(c), cw - 6));
      const hh = Math.max.apply(null, headLines.map(l => l.length)) * 9 + 8;
      ensure(hh + 20);
      doc.setFillColor(246, 247, 249); doc.rect(x0, y, tw, hh, 'F');
      headLines.forEach((l, i) => l.forEach((t, j) => doc.text(t, x0 + firstW + i * cw + cw / 2, y + 10 + j * 9, { align: 'center' })));
      doc.text('Creator', x0 + 5, y + 10);
      y += hh;
      it.rows.forEach((r, ri) => {
        ensure(20);
        doc.setDrawColor(228, 231, 236); doc.line(x0, y, x0 + tw, y);
        font(9, 'bold', [30, 34, 42]); doc.text(latin(r), x0 + 5, y + 13);
        if (withKey) { font(9, 'bold', [6, 118, 71]); doc.text(latin((it.answers || [])[ri] || '-'), x0 + firstW + 5, y + 13); }
        else cols.forEach((_, i) => { doc.setDrawColor(150, 156, 168); doc.rect(x0 + firstW + i * cw + cw / 2 - 4.5, y + 5, 9, 9); });
        y += 19;
      });
      doc.setDrawColor(228, 231, 236); doc.line(x0, y, x0 + tw, y); y += 8;
    }

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i); font(7.5, 'normal', [140, 146, 158]);
      doc.text(latin(`Afflix Media · ${shortTitle(p.title)}${withKey ? ' · ANSWER KEY (confidential)' : ''}`), M, H - 26);
      doc.text(`Page ${i} of ${pages}`, W - M, H - 26, { align: 'right' });
    }
    return doc;
  }

  /* ================= paper editor ================= */
  function edFrom(p) {
    const clone = JSON.parse(JSON.stringify(p));
    const head = [], secs = [];
    let cur = null;
    clone.items.forEach(it => {
      if (it.type === 'section') { cur = { sec: it, items: [] }; secs.push(cur); }
      else if (cur) cur.items.push(it); else head.push(it);
    });
    return { paper: clone, head, secs, open: new Set(), dirty: false };
  }
  function edFlatten(ed) {
    const items = ed.head.slice();
    ed.secs.forEach(s => { items.push(s.sec); s.items.forEach(i => items.push(i)); });
    const out = Object.assign({}, ed.paper, { items });
    delete out.version; delete out.savedAt;
    return out;
  }
  const edPoints = ed => ed.head.concat(...ed.secs.map(s => s.items)).filter(scorable).reduce((a, it) => a + Number(it.points || 0), 0);
  const newId = p => p.id + '-N' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);

  function viewEditor(id) {
    const p = paperOf(id);
    const v = shell('papers');
    if (!A.v2) { v.innerHTML = v1Banner() + '<a class="btn sm ghost" href="#papers">← Papers</a>'; return; }
    if (!p) { v.innerHTML = '<div class="alert">Paper not found.</div>'; return; }
    if (!A.ed || A.ed.paper.id !== id) A.ed = edFrom(p);
    renderEditor();
  }

  function renderEditor() {
    const ed = A.ed, P = ed.paper, v = $('#view');
    const scroll = window.scrollY;
    const pts = edPoints(ed);
    let qn = 0;
    const qBlock = (it, si, qi, list) => {
      if (it.type !== 'text') qn++;
      const open = ed.open.has(it.id);
      return `<div class="ed-q ${open ? 'open' : ''}" data-qid="${esc(it.id)}">
        <div class="ed-qhead" data-act="toggle">
          <span class="q-num">${it.type === 'text' ? 'i' : 'Q' + qn}</span>
          <span class="ed-title">${esc(it.title || '(untitled)')}</span>
          <span class="badge">${esc(TYPES[it.type] || it.type)}</span>
          ${(it.images || []).length ? `<span class="badge" title="Pictures attached">▣ ${it.images.length}</span>` : ''}
          ${scorable(it) ? `<span class="badge ${isAuto(it) ? 'info' : ''}">${it.points} pts</span>` : ''}
          <span class="row" style="gap:.2rem;flex-wrap:nowrap">
            <button class="btn sm ghost" data-act="q-up" title="Move up" ${qi === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn sm ghost" data-act="q-down" title="Move down" ${qi === list.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn sm ghost" data-act="q-dup" title="Duplicate">⧉</button>
            <button class="btn sm ghost" data-act="q-del" title="Delete">✕</button></span>
        </div>
        ${open ? `<div class="ed-body">${qFields(it)}</div>` : ''}</div>`;
    };
    v.innerHTML = `
      <div class="toolbar">
        <a class="btn sm ghost" href="#papers">← Papers</a>
        <b>${esc(shortTitle(P.title))}</b>
        <span class="badge ${pts === 100 ? 'ok' : 'warn'}" id="edPts">${pts} / 100 pts</span>
        <span class="badge ${ed.dirty ? 'warn' : ''}" id="edDirty">${ed.dirty ? 'Unsaved changes' : P.version ? 'Saved · v' + P.version : 'Original version'}</span>
        <span class="spacer"></span>
        <button class="btn sm ghost" data-act="expand">Expand all</button>
        <button class="btn sm" data-act="pdf">⤓ PDF with key</button>
        <button class="btn sm" data-act="restore">Restore original</button>
        <button class="btn sm ghost" data-act="discard" ${ed.dirty ? '' : 'disabled'}>Discard changes</button>
        <button class="btn sm primary" data-act="save">Save new version</button>
      </div>
      <div class="card stack" style="margin-bottom:1rem">
        <div class="grid2" style="grid-template-columns:1fr 160px">
          <label class="field"><span>Paper title</span><input type="text" data-pf="title" value="${esc(P.title)}"></label>
          <label class="field"><span>Time limit (minutes)</span><input type="number" min="5" max="600" data-pf="minutes" value="${esc(P.minutes)}"></label>
        </div>
        <label class="field"><span>Description shown on the welcome screen</span><textarea data-pf="description" style="min-height:70px">${esc(P.description || '')}</textarea></label>
        <div class="xs muted">Scored questions should add up to 100 points so the rating bands work. Saving creates a new version; people already in a test keep the version they started.</div>
      </div>
      <div class="ed-section" data-si="-1">
        <div class="ed-head"><b>Your details</b><span class="xs muted">(not scored)</span><span class="spacer"></span></div>
        <div>${ed.head.map((it, qi) => qBlock(it, -1, qi, ed.head)).join('')}</div>
      </div>
      ${ed.secs.map((s, si) => `<div class="ed-section" data-si="${si}">
        <div class="ed-head">
          <span class="badge accent">Section ${si + 1}</span>
          <input type="text" data-sf="title" value="${esc(s.sec.title)}" style="flex:1;font-weight:600">
          <span class="badge">${s.items.filter(scorable).reduce((a, it) => a + Number(it.points), 0)} pts</span>
          <button class="btn sm ghost" data-act="sec-up" ${si === 0 ? 'disabled' : ''} title="Move section up">↑</button>
          <button class="btn sm ghost" data-act="sec-down" ${si === ed.secs.length - 1 ? 'disabled' : ''} title="Move section down">↓</button>
          <button class="btn sm ghost" data-act="sec-del" title="Delete section">✕</button>
        </div>
        <div style="padding:.75rem 1rem;border-bottom:1px solid var(--line)">
          <details ${s.sec.help ? '' : 'open'}><summary>Section instructions / shared context (shown above the questions)</summary>
          <textarea data-sf="help" style="min-height:110px;margin-top:.4rem">${esc(s.sec.help || '')}</textarea></details>
        </div>
        <div>${s.items.map((it, qi) => qBlock(it, si, qi, s.items)).join('') || '<div class="muted small" style="padding:1rem">No questions yet.</div>'}</div>
        <div class="row" style="padding:.75rem 1rem;border-top:1px solid var(--line);background:var(--surface-2)">
          <select data-newtype style="width:auto">${Object.keys(TYPES).map(t => `<option value="${t}">${TYPES[t]}</option>`).join('')}</select>
          <button class="btn sm" data-act="add-q">+ Add question</button>
        </div></div>`).join('')}
      <button class="btn block" data-act="add-sec">+ Add section</button>`;
    window.scrollTo(0, scroll);
    bindEditor(v);
    hydrateImages(v);
  }

  function qFields(it) {
    const f = (label, html, hint) => `<label class="field"><span>${label}</span>${html}${hint ? `<small>${hint}</small>` : ''}</label>`;
    let h = f('Question', `<textarea data-f="title" style="min-height:60px">${esc(it.title)}</textarea>`);
    h += f(it.type === 'text' ? 'Text' : 'Context / details (optional)', `<textarea data-f="help" style="min-height:${it.help ? 140 : 60}px">${esc(it.help || '')}</textarea>`, 'Shown under the question. Links to tiktok.com/@handle become clickable.');
    const imgs = it.images || [];
    h += `<div class="field"><span>Pictures (optional)</span>
      <div class="img-edit">${imgs.map((im, i) => `<div class="img-edit-item">
          <button type="button" class="qimg-frame" data-zoom="${esc(im.id)}" aria-label="Open picture full size"><img data-img="${esc(im.id)}" alt=""></button>
          <input type="text" data-imgcap="${i}" value="${esc(im.caption || '')}" placeholder="Caption (optional)" aria-label="Picture caption">
          <div class="row" style="gap:.2rem;flex-wrap:nowrap">
            <button class="btn sm ghost" data-act="img-up" data-i="${i}" title="Move earlier" ${i === 0 ? 'disabled' : ''}>←</button>
            <button class="btn sm ghost" data-act="img-down" data-i="${i}" title="Move later" ${i === imgs.length - 1 ? 'disabled' : ''}>→</button>
            <span class="spacer"></span><button class="btn sm ghost" data-act="img-del" data-i="${i}">Remove</button></div></div>`).join('')}
        <label class="img-drop" data-drop tabindex="0"><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple data-imgfile>
          <b>+ Add picture</b><span>Click to choose, drop a file here, or paste a screenshot (Ctrl+V)</span></label></div>
      <small>Shown under the question for candidates and in the PDF. Big pictures are resized automatically. Use screenshots with names blurred or removed.</small></div>`;
    if (it.type !== 'text') {
      h += `<div class="row">
        ${['mcq', 'para', 'grid'].includes(it.type) ? `<label class="field" style="width:130px"><span>Points</span><input type="number" min="0" max="100" step="0.5" data-f="points" value="${esc(it.points || 0)}"></label>` : ''}
        <label class="row small" style="gap:.4rem;margin-top:1.2rem"><input type="checkbox" data-f="required" ${it.required ? 'checked' : ''}> Required</label></div>`;
    }
    if (it.type === 'mcq') {
      h += `<div class="field"><span>Options · select the correct one</span>
        ${(it.choices || []).map((c, i) => `<div class="choice-row">
          <input type="radio" name="correct-${esc(it.id)}" data-correct="${i}" ${it.correct === i ? 'checked' : ''} title="Mark as correct">
          <input type="text" data-choice="${i}" value="${esc(c)}">
          <button class="btn sm ghost" data-act="ch-del" data-i="${i}" title="Remove option" ${(it.choices || []).length <= 2 ? 'disabled' : ''}>✕</button></div>`).join('')}
        <div><button class="btn sm" data-act="ch-add">+ Add option</button>
        ${typeof it.correct !== 'number' && scorable(it) ? '<span class="badge warn">No correct option selected</span>' : ''}</div></div>`;
    }
    if (it.type === 'grid') {
      h += f('Rows · one per line (creator handles like @name become links)', `<textarea data-f="rows" style="min-height:110px">${esc((it.rows || []).join('\n'))}</textarea>`);
      h += f('Columns · separate with |', `<input type="text" data-f="cols" value="${esc((it.cols || []).join(' | '))}">`);
      h += `<div class="field"><span>Expected answer per row (auto-scored, points split evenly)</span>
        <div class="tablewrap" style="max-height:none"><table class="data"><tbody>${(it.rows || []).map((r, i) => `<tr><td><b>${esc(r)}</b></td>
          <td><select data-exp="${i}"><option value="">(none)</option>${(it.cols || []).map(c => `<option ${(it.answers || [])[i] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></td></tr>`).join('')}
        </tbody></table></div></div>`;
    }
    if (['mcq', 'para', 'grid'].includes(it.type)) {
      h += f('Grading key (only graders see this)', `<textarea data-f="key" style="min-height:${it.key ? 130 : 70}px">${esc(it.key || '')}</textarea>`,
        it.type === 'para' ? 'What a full-marks answer includes, and how to split the points.' : 'Why the answer is right; shown to graders.');
    }
    return h;
  }

  function findQ(id) {
    const ed = A.ed;
    let list = ed.head, i = list.findIndex(x => x.id === id);
    if (i >= 0) return { list, i, it: list[i] };
    for (const s of ed.secs) { i = s.items.findIndex(x => x.id === id); if (i >= 0) return { list: s.items, i, it: s.items[i] }; }
    return null;
  }
  function markDirty() {
    A.ed.dirty = true;
    const d = $('#edDirty'); if (d) { d.textContent = 'Unsaved changes'; d.className = 'badge warn'; }
    const pts = edPoints(A.ed), e = $('#edPts'); if (e) { e.textContent = pts + ' / 100 pts'; e.className = 'badge ' + (pts === 100 ? 'ok' : 'warn'); }
    const dis = $('[data-act="discard"]'); if (dis) dis.disabled = false;
  }

  function bindEditor(v) {
    const ed = A.ed;
    v.oninput = e => {
      const t = e.target;
      if (t.dataset.pf) { ed.paper[t.dataset.pf] = t.dataset.pf === 'minutes' ? Number(t.value) : t.value; return markDirty(); }
      const secEl = t.closest('.ed-section'); const qEl = t.closest('.ed-q');
      if (t.dataset.sf && secEl) { ed.secs[+secEl.dataset.si].sec[t.dataset.sf] = t.value; return markDirty(); }
      if (!qEl) return;
      const it = findQ(qEl.dataset.qid).it;
      if (t.dataset.f === 'title') { it.title = t.value; $('.ed-title', qEl).textContent = t.value || '(untitled)'; }
      else if (t.dataset.f === 'help' || t.dataset.f === 'key') it[t.dataset.f] = t.value;
      else if (t.dataset.f === 'points') { it.points = Number(t.value || 0); }
      else if (t.dataset.choice !== undefined) it.choices[+t.dataset.choice] = t.value;
      else if (t.dataset.imgcap !== undefined) it.images[+t.dataset.imgcap].caption = t.value;
      else return;
      markDirty();
    };
    v.onchange = e => {
      const t = e.target; const qEl = t.closest('.ed-q'); if (!qEl) return;
      const it = findQ(qEl.dataset.qid).it;
      if (t.dataset.imgfile !== undefined) { const files = [...t.files]; t.value = ''; return addPictures(it, files, t.closest('[data-drop]')); }
      if (t.dataset.f === 'required') it.required = t.checked;
      else if (t.dataset.correct !== undefined) it.correct = +t.dataset.correct;
      else if (t.dataset.exp !== undefined) { it.answers = it.answers || []; it.answers[+t.dataset.exp] = t.value; }
      else if (t.dataset.f === 'rows' || t.dataset.f === 'cols') {
        const old = it.rows.slice();
        if (t.dataset.f === 'rows') {
          it.rows = t.value.split('\n').map(s => s.trim()).filter(Boolean);
          it.answers = it.rows.map(r => { const k = old.indexOf(r); return k >= 0 ? (it.answers || [])[k] || '' : ''; });
        } else {
          it.cols = t.value.split('|').map(s => s.trim()).filter(Boolean);
          it.answers = (it.answers || []).map(a => it.cols.includes(a) ? a : '');
        }
        markDirty(); return renderEditor();
      } else if (t.dataset.f === 'points') { markDirty(); return renderEditor(); }
      else return;
      markDirty();
    };
    v.onclick = async e => {
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      const act = b.dataset.act; const qEl = b.closest('.ed-q'); const secEl = b.closest('.ed-section');
      if (act !== 'toggle') e.stopPropagation();
      if (act === 'toggle') { if (e.target.closest('button')) return; const id = qEl.dataset.qid; ed.open.has(id) ? ed.open.delete(id) : ed.open.add(id); return renderEditor(); }
      if (act === 'expand') { const all = ed.head.concat(...ed.secs.map(s => s.items)).map(i => i.id); if (ed.open.size >= all.length) ed.open.clear(); else all.forEach(i => ed.open.add(i)); return renderEditor(); }
      if (act === 'pdf') return downloadPdf(edFlatten(ed), true, b);
      if (act === 'save') return saveEditor(b);
      if (act === 'discard') { if (await confirmBox('Discard changes?', 'Everything you changed since the last save will be lost.', 'Discard', true)) { A.ed = null; viewEditor(ed.paper.id); } return; }
      if (act === 'restore') return restoreOriginal(b);
      if (act === 'add-sec') {
        ed.secs.push({ sec: { id: newId(ed.paper), type: 'section', title: 'New section', help: '' }, items: [] });
        markDirty(); renderEditor(); window.scrollTo(0, document.body.scrollHeight); return;
      }
      if (qEl) {
        const q = findQ(qEl.dataset.qid); const { list, i, it } = q;
        if (act === 'q-up' && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
        else if (act === 'q-down' && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
        else if (act === 'q-dup') { const c = JSON.parse(JSON.stringify(it)); c.id = newId(ed.paper); c.title = it.title + ' (copy)'; list.splice(i + 1, 0, c); ed.open.add(c.id); }
        else if (act === 'q-del') { if (!(await confirmBox('Delete this question?', it.title.slice(0, 160), 'Delete question', true))) return; list.splice(i, 1); }
        else if (act === 'ch-add') { it.choices.push('New option'); }
        else if (act === 'img-up' || act === 'img-down') { const k = +b.dataset.i, j = act === 'img-up' ? k - 1 : k + 1; [it.images[k], it.images[j]] = [it.images[j], it.images[k]]; }
        else if (act === 'img-del') { it.images.splice(+b.dataset.i, 1); if (!it.images.length) delete it.images; }
        else if (act === 'ch-del') { const k = +b.dataset.i; it.choices.splice(k, 1); if (it.correct === k) delete it.correct; else if (it.correct > k) it.correct--; }
        else return;
        markDirty(); return renderEditor();
      }
      if (secEl) {
        const si = +secEl.dataset.si; const s = ed.secs[si];
        if (act === 'sec-up' && si > 0) [ed.secs[si - 1], ed.secs[si]] = [ed.secs[si], ed.secs[si - 1]];
        else if (act === 'sec-down' && si < ed.secs.length - 1) [ed.secs[si + 1], ed.secs[si]] = [ed.secs[si], ed.secs[si + 1]];
        else if (act === 'sec-del') { if (!(await confirmBox('Delete this section?', `"${s.sec.title}" and its ${s.items.length} question${s.items.length === 1 ? '' : 's'} will be removed from the paper.`, 'Delete section', true))) return; ed.secs.splice(si, 1); }
        else if (act === 'add-q') {
          const type = $('[data-newtype]', secEl).value;
          const it = { id: newId(ed.paper), type, title: 'New question', help: '', required: type !== 'text' && type !== 'short' };
          if (type === 'mcq') Object.assign(it, { points: 2, choices: ['Option A', 'Option B', 'Option C', 'Option D'], correct: 0, key: '' });
          if (type === 'para') Object.assign(it, { points: 5, key: '' });
          if (type === 'grid') Object.assign(it, { points: 4, rows: ['@creator_one', '@creator_two'], cols: ['Approve', 'Reject'], answers: ['', ''], key: '' });
          if (type === 'text') { it.title = 'Note'; delete it.required; }
          s.items.push(it); ed.open.add(it.id);
        } else return;
        markDirty(); return renderEditor();
      }
    };
    v.ondragover = e => { const z = e.target.closest('[data-drop]'); if (!z) return; e.preventDefault(); z.classList.add('over'); };
    v.ondragleave = e => { const z = e.target.closest('[data-drop]'); if (z) z.classList.remove('over'); };
    v.ondrop = e => {
      const z = e.target.closest('[data-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over');
      const qEl = z.closest('.ed-q'); addPictures(findQ(qEl.dataset.qid).it, [...e.dataTransfer.files], z);
    };
    v.onpaste = e => {
      const qEl = e.target.closest && e.target.closest('.ed-q.open'); if (!qEl) return;
      const files = [...(e.clipboardData ? e.clipboardData.files : [])].filter(f => /^image\//.test(f.type));
      if (!files.length) return;
      e.preventDefault();
      addPictures(findQ(qEl.dataset.qid).it, files, $('[data-drop]', qEl));
    };
  }

  /* ---------- pictures: shrink in the browser, store in the Sheet ---------- */
  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) return reject(new Error(`"${file.name}" is not a PNG, JPG, GIF or WebP picture.`));
      if (file.size > 25 * 1024 * 1024) return reject(new Error(`"${file.name}" is larger than 25 MB.`));
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const max = 1600, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * sc)), h = Math.max(1, Math.round(img.naturalHeight * sc));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d');
        const png = c.toDataURL && (g.drawImage(img, 0, 0, w, h), c.toDataURL('image/png'));
        g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        let q = 0.86, jpg = c.toDataURL('image/jpeg', q);
        while (jpg.length > 1400000 && q > 0.45) { q -= 0.12; jpg = c.toDataURL('image/jpeg', q); }
        // screenshots with flat colours stay sharper as PNG when that is not much bigger
        const dataUrl = file.type === 'image/png' && png.length < 1400000 && png.length < jpg.length * 1.6 ? png : jpg;
        resolve({ dataUrl, width: w, height: h });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`"${file.name}" could not be opened as a picture.`)); };
      img.src = url;
    });
  }
  async function addPictures(it, files, zone) {
    files = files.filter(Boolean); if (!files.length) return;
    const label = zone && zone.querySelector('b');
    if (zone) zone.classList.add('busy');
    let done = 0;
    for (const f of files) {
      if (label) label.textContent = `Uploading ${done + 1} of ${files.length}…`;
      try {
        const pic = await shrinkImage(f);
        const r = await call('admin.uploadImage', pic);
        (it.images = it.images || []).push({ id: r.id, caption: '', width: pic.width, height: pic.height });
        done++;
      } catch (e) {
        toast(/Unknown action/i.test(e.message) ? 'Update the backend to the latest version to add pictures.' : e.message, 'bad');
      }
    }
    if (done) { markDirty(); if (A.ed) renderEditor(); toast(`${done} picture${done > 1 ? 's' : ''} added. Save a new version to publish.`, 'ok'); }
    else if (zone) { zone.classList.remove('busy'); if (label) label.textContent = '+ Add picture'; }
  }

  function edProblems(ed) {
    const out = [];
    const all = ed.head.concat(...ed.secs.map(s => s.items));
    all.forEach(it => {
      if (!String(it.title || '').trim()) out.push('A question has no text.');
      if (it.type === 'mcq' && scorable(it) && typeof it.correct !== 'number') out.push(`No correct option for: "${it.title.slice(0, 60)}"`);
      if (it.type === 'grid' && scorable(it) && (it.answers || []).some(a => !a)) out.push(`Missing expected answers in grid: "${it.title.slice(0, 60)}"`);
    });
    return out;
  }

  async function saveEditor(btn) {
    const ed = A.ed;
    const problems = edProblems(ed); const pts = edPoints(ed);
    if (pts !== 100) problems.unshift(`Scored questions add up to ${pts} points, not 100. Rating bands assume 100.`);
    if (problems.length && !(await confirmBox('Save anyway?', problems.slice(0, 5).join('\n'), 'Save anyway'))) return;
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const r = await call('admin.savePaper', { paper: edFlatten(ed) });
      const idx = A.papers.findIndex(x => x.id === ed.paper.id); A.papers[idx] = r.paper;
      const open = ed.open; A.ed = edFrom(r.paper); A.ed.open = open;
      renderEditor(); toast(`Saved as version ${r.version}. New test links use it from now on.`, 'ok');
    } catch (e) { toast(e.message, 'bad'); btn.disabled = false; btn.textContent = 'Save new version'; }
  }
  async function restoreOriginal(btn) {
    const ed = A.ed;
    if (!(await confirmBox('Restore the original paper?', 'This saves the original questions as a new version. Your edited versions stay in the Sheet, and anyone already taking the test keeps their version.', 'Restore original', true))) return;
    btn.disabled = true;
    try {
      const r = await call('admin.resetPaper', { id: ed.paper.id });
      const idx = A.papers.findIndex(x => x.id === ed.paper.id); A.papers[idx] = r.paper;
      A.ed = edFrom(r.paper); renderEditor(); toast('Original restored as version ' + r.version, 'ok');
    } catch (e) { toast(e.message, 'bad'); btn.disabled = false; }
  }

  /* ================= test links ================= */
  const testLink = code => new URL('index.html?code=' + encodeURIComponent(code), location.href).href;
  function codeBadge(st) { return `<span class="badge ${st === 'submitted' ? 'ok' : st === 'in progress' ? 'warn' : ''}">${esc(st)}</span>`; }

  function viewLinks() {
    const v = shell('links');
    const created = A.created; A.created = null;
    const pre = new URLSearchParams(location.hash.split('?')[1] || '').get('paper');
    v.innerHTML = `${v1Banner()}
      <div class="page-head"><div><h1>Test links</h1><p>Each person gets their own one-time link. Once they submit, the link closes.</p></div></div>
      <div class="card stack" style="margin-bottom:1.25rem">
        <h3 style="margin:0">Create test links</h3>
        <label class="field" style="max-width:380px"><span>Paper</span><select id="cp">${A.papers.map(p => `<option value="${p.id}" ${pre === p.id ? 'selected' : ''}>${esc(shortTitle(p.title))} · ${p.minutes} min</option>`).join('')}</select></label>
        <label class="field"><span>People · one per line: Name, email (email optional)</span>
          <textarea id="cpeople" style="min-height:110px" placeholder="Ali Raza, ali@example.com&#10;Sana Khan"></textarea></label>
        <div class="row"><button class="btn primary" id="create">Create links</button><span class="small muted">Leave the box empty to make one unnamed link.</span></div>
        ${created ? `<div class="alert ok">Created ${created.length} link${created.length > 1 ? 's' : ''}. Copy them and send each person their own.</div>
          <div class="tablewrap" style="max-height:none"><table class="data"><thead><tr><th>Name</th><th>Code</th><th>Link</th><th></th></tr></thead><tbody>
          ${created.map(c => `<tr><td>${esc(c.name || '–')}</td><td class="mono">${esc(c.code)}</td><td class="small">${esc(testLink(c.code))}</td>
            <td><button class="btn sm" data-copy="${esc(testLink(c.code))}">Copy link</button></td></tr>`).join('')}</tbody></table></div>
          <div><button class="btn sm" id="copyAll">Copy all as text</button></div>` : ''}
      </div>
      <h2>All links</h2>
      ${A.codes.length ? `<div class="tablewrap"><table class="data"><thead><tr><th>Code</th><th>Name</th><th>Paper</th><th>Status</th><th>Created</th><th>Started</th><th></th></tr></thead><tbody>
        ${A.codes.map(c => `<tr><td class="mono">${esc(c.code)}</td><td>${esc(c.name || '–')}<div class="xs muted">${esc(c.email || '')}</div></td>
          <td>${esc(paperName(c.paper))}${c.paperVersion ? ` <span class="xs muted">v${esc(c.paperVersion)}</span>` : ''}</td><td>${codeBadge(c.status)}</td>
          <td class="small">${fmtDate(c.createdAt)}</td><td class="small">${fmtDate(c.startedAt)}</td>
          <td><div class="row" style="gap:.35rem;flex-wrap:nowrap;justify-content:flex-end">
            ${c.status === 'submitted' ? `<a class="btn sm" href="#sub/${encodeURIComponent(c.code)}">View submission</a>` : `<button class="btn sm" data-copy="${esc(testLink(c.code))}">Copy link</button>`}
            ${c.status !== 'not started' ? `<button class="btn sm ghost" data-reset="${esc(c.code)}" title="The earlier attempt is kept in the Sheet">Allow retake</button>` : ''}
            ${c.status === 'not started' ? `<button class="btn sm ghost" data-del="${esc(c.code)}">Delete</button>` : ''}
          </div></td></tr>`).join('')}</tbody></table></div>`
        : '<div class="card empty"><h3>No links yet</h3><p>Pick a paper, paste names above and click Create links.</p></div>'}`;
    $('#create').onclick = async () => {
      const people = $('#cpeople').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [name, email] = l.split(',').map(x => (x || '').trim()); return { name, email };
      });
      const b = $('#create'); b.disabled = true; b.textContent = 'Creating…';
      try { const r = await call('admin.createCodes', { paper: $('#cp').value, people }); await loadCodes(); A.created = r.created; viewLinks(); toast(`${r.created.length} link${r.created.length > 1 ? 's' : ''} created`, 'ok'); }
      catch (e) { toast(e.message, 'bad'); b.disabled = false; b.textContent = 'Create links'; }
    };
    $all('[data-copy]', v).forEach(b => b.onclick = () => copy(b.dataset.copy));
    if (created) $('#copyAll').onclick = () => copy(created.map(c => `${c.name || c.code}: ${testLink(c.code)}`).join('\n'));
    $all('[data-reset]', v).forEach(b => b.onclick = async () => {
      if (!(await confirmBox('Allow a retake?', `${b.dataset.reset} can take the test again from the start. The earlier attempt is kept in the Sheet as an old attempt.`, 'Allow retake'))) return;
      try { await call('admin.resetCode', { code: b.dataset.reset }); await Promise.all([loadCodes(), loadSubs()]); viewLinks(); toast('Retake allowed', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    });
    $all('[data-del]', v).forEach(b => b.onclick = async () => {
      if (!(await confirmBox('Delete this link?', `Code ${b.dataset.del} will stop working.`, 'Delete link', true))) return;
      try { await call('admin.deleteCode', { code: b.dataset.del }); await loadCodes(); viewLinks(); toast('Link deleted'); } catch (e) { toast(e.message, 'bad'); }
    });
  }
  function copy(text) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied', 'ok'), () => {
      modal(`<h2>Copy this</h2><textarea style="min-height:140px">${esc(text)}</textarea><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Close</button></div>`, (bg, close) => { $('textarea', bg).select(); $('[data-x]', bg).onclick = close; });
    });
  }

  /* ================= submissions ================= */
  function flags(s) {
    const out = [];
    if (s.late === 'YES') out.push('<span class="badge bad">Late</span>');
    if (Number(s.tabSwitches) > 0) out.push(`<span class="badge ${Number(s.tabSwitches) > 5 ? 'warn' : ''}">${s.tabSwitches} tab</span>`);
    if (Number(s.pasteEvents) > 0) out.push(`<span class="badge ${Number(s.pasteEvents) > 3 ? 'warn' : ''}">${s.pasteEvents} paste</span>`);
    return out.join(' ') || '<span class="muted small">–</span>';
  }
  const statusBadge = st => `<span class="badge ${st === 'Graded' ? 'ok' : st === 'In review' ? 'warn' : ''}">${esc(st)}</span>`;
  function ratingCell(s) {
    const r = s.rating || (s.status === 'Graded' ? ratingFor(Number(s.total || 0)) : '');
    if (!r) return '<span class="muted small">After grading</span>';
    return `<span class="badge ${ratingKind(r)}">${esc(r)}</span>${s.ratingOverride === 'YES' ? ' <span class="xs muted" title="Rating set by an admin">✎</span>' : ''}`;
  }
  function subsTable(list) {
    return `<div class="tablewrap"><table class="data"><thead><tr>
      <th>Name</th><th>Paper</th><th>Submitted</th><th>Flags</th><th class="num">Auto</th><th class="num">Written</th><th>Total</th><th>Rating</th><th>Status</th></tr></thead><tbody>
      ${list.map(s => `<tr class="click" data-c="${esc(s.code)}">
        <td><b>${esc(s.name || '(no name)')}</b><div class="xs muted">${esc(s.email || s.code)}</div></td>
        <td>${esc(paperName(s.paper))}</td><td class="small">${fmtDate(s.submittedAt)}<div class="xs muted">${esc(s.minutesTaken)} of ${esc(s.timeLimit)} min</div></td>
        <td>${flags(s)}</td>
        <td class="num">${esc(s.autoScore)}/${esc(s.autoMax)}</td>
        <td class="num">${s.manualScore === '' ? '–' : esc(s.manualScore)}/${esc(s.manualMax)}</td>
        <td><div class="row" style="gap:.5rem;flex-wrap:nowrap"><b class="num" style="min-width:2.4rem">${esc(s.total)}</b><div class="scorebar"><div style="width:${Math.min(100, Number(s.total || 0))}%"></div></div></div>
          ${Number(s.overrides) > 0 ? `<div class="xs muted">${s.overrides} override${s.overrides > 1 ? 's' : ''}</div>` : ''}</td>
        <td>${ratingCell(s)}</td><td>${statusBadge(s.status)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }
  function bindSubRows(root) { $all('tr.click', root).forEach(r => r.onclick = () => { location.hash = '#sub/' + encodeURIComponent(r.dataset.c); }); }
  function filtered() {
    const f = A.filter;
    return A.subs.filter(s => (!f.paper || s.paper === f.paper) && (!f.status || s.status === f.status) &&
      (!f.q || (String(s.name) + ' ' + s.email + ' ' + s.code).toLowerCase().includes(f.q.toLowerCase())));
  }

  function viewSubs() {
    const v = shell('subs');
    const f = A.filter;
    const graded = A.subs.filter(s => s.status === 'Graded');
    const avg = graded.length ? r1(graded.reduce((a, s) => a + Number(s.total || 0), 0) / graded.length) : '–';
    const flagged = A.subs.filter(s => s.late === 'YES' || Number(s.tabSwitches) > 5 || Number(s.pasteEvents) > 3).length;
    v.innerHTML = `${v1Banner()}
      <div class="page-head"><div><h1>Submissions</h1><p>Open any submission to see every answer, override scores and set the final rating.</p></div></div>
      <div class="kpis">
        <div class="kpi"><b>${A.subs.length}</b><span>Submissions</span></div>
        <div class="kpi"><b>${A.subs.filter(s => s.status !== 'Graded').length}</b><span>Waiting for grading</span></div>
        <div class="kpi"><b>${avg}</b><span>Average score (graded)</span></div>
        <div class="kpi"><b>${flagged}</b><span>Flagged: late, tab switches or pastes</span></div>
      </div>
      <div class="row" style="margin-bottom:.75rem">
        <input type="search" id="fq" placeholder="Search name, email or code" value="${esc(f.q)}" style="max-width:260px" aria-label="Search submissions">
        <select id="fp" style="max-width:260px" aria-label="Paper"><option value="">All papers</option>${A.papers.map(p => `<option value="${p.id}" ${f.paper === p.id ? 'selected' : ''}>${esc(paperName(p.id))}</option>`).join('')}</select>
        <select id="fs" style="max-width:180px" aria-label="Status"><option value="">Any status</option>${['Needs grading', 'In review', 'Graded'].map(s => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <span class="spacer"></span><button class="btn sm" id="csv">⤓ Export CSV</button>
      </div>
      <div id="subList"></div>`;
    const draw = () => {
      const list = filtered();
      $('#subList').innerHTML = list.length ? subsTable(list) : A.subs.length
        ? '<div class="card empty"><h3>No matches</h3><p>Try a different search or clear the filters.</p></div>'
        : '<div class="card empty"><h3>No submissions yet</h3><p>Results show up here as soon as someone submits a test.</p><a class="btn primary" href="#links">Create test links</a></div>';
      bindSubRows($('#subList'));
    };
    $('#fq').oninput = e => { f.q = e.target.value; draw(); };
    $('#fp').onchange = e => { f.paper = e.target.value; draw(); };
    $('#fs').onchange = e => { f.status = e.target.value; draw(); };
    $('#csv').onclick = () => exportCsv(filtered());
    draw();
  }

  function exportCsv(list) {
    const cols = ['name', 'email', 'code', 'paperTitle', 'paperVersion', 'role', 'months', 'submittedAt', 'minutesTaken', 'timeLimit', 'late', 'tabSwitches', 'pasteEvents', 'autoScore', 'autoMax', 'manualScore', 'manualMax', 'total', 'overrides', 'rating', 'ratingOverride', 'status', 'notes'];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [cols.join(',')].concat(list.map(s => cols.map(c => q(s[c])).join(','))).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'afflix-assessment-results.csv'; a.click();
  }

  /* ---------- one submission: review, override, rate ---------- */
  async function viewSub(code) {
    const v = shell('subs');
    v.innerHTML = '<div class="card muted">Loading submission…</div>';
    let d;
    try { d = await call('admin.get', { code }); } catch (e) { v.innerHTML = `<a class="btn sm ghost" href="#subs">← Submissions</a><div class="alert" style="margin-top:.75rem">${esc(e.message)}</div>`; return; }
    const { submission: s, paper, answers } = d;
    const canRate = !!d.ratings;
    const secs = sectionsOf(paper).filter(sec => sec.items.some(scorable) || !sec.intro);
    const order = filtered().map(x => x.code); const pos = order.indexOf(s.code);
    const prev = pos > 0 ? order[pos - 1] : null, next = pos >= 0 && pos < order.length - 1 ? order[pos + 1] : null;
    let n = 0;
    const details = sectionsOf(paper).find(x => x.intro);

    const qHtml = it => {
      if (it.type === 'text') return '';
      n++;
      const a = answers[it.id] || {};
      const raw = a.answer;
      let ansHtml = '', keyHtml = '', autoNote = '';
      if (it.type === 'mcq') {
        const correctText = typeof it.correct === 'number' ? it.choices[it.correct] : null;
        const right = correctText !== null && raw === correctText;
        ansHtml = raw ? `<div class="answer">${esc(raw)}</div>` : '<div class="answer empty">No answer</div>';
        if (correctText !== null) {
          autoNote = right ? '<span class="badge ok">Correct</span>' : '<span class="badge bad">Wrong</span>';
          if (!right) keyHtml = `<div class="keybox" style="margin-top:.5rem">Correct answer: ${esc(correctText)}</div>`;
        }
      } else if (it.type === 'grid') {
        let arr = []; try { arr = JSON.parse(raw || '[]') || []; } catch (e) {}
        const hits = (it.answers || []).filter((x, i) => x && arr[i] === x).length;
        ansHtml = `<div class="tablewrap" style="max-height:none"><table class="data"><thead><tr><th>Creator</th><th>Candidate chose</th><th>Expected</th><th></th></tr></thead><tbody>
          ${it.rows.map((r, i) => { const got = arr[i] || ''; const exp = (it.answers || [])[i] || ''; const ok = got && got === exp;
            return `<tr><td>${/^@/.test(r) ? `<a href="https://www.tiktok.com/${esc(r)}" target="_blank" rel="noopener">${esc(r)}</a>` : esc(r)}</td><td>${esc(got || '–')}</td><td>${esc(exp)}</td><td>${ok ? '<span class="badge ok">✓</span>' : '<span class="badge bad">✗</span>'}</td></tr>`; }).join('')}
          </tbody></table></div>`;
        autoNote = `<span class="badge info">${hits} of ${it.rows.length} rows match</span>`;
      } else {
        ansHtml = raw !== undefined && String(raw).trim() !== '' ? `<div class="answer">${esc(raw)}</div>` : '<div class="answer empty">No answer</div>';
      }
      if (it.key) keyHtml += `<details ${it.type === 'para' ? 'open' : ''} style="margin-top:.5rem"><summary>Grading key</summary><div class="keybox" style="margin-top:.4rem">${esc(it.key)}</div></details>`;
      const pastes = Number(a.pastes || 0) ? `<span class="badge warn">${a.pastes} paste${a.pastes > 1 ? 's' : ''}</span>` : '';
      const has = x => x !== '' && x !== undefined && x !== null;
      const scoreVal = has(a.score) ? a.score : '';
      const auto = has(a.autoScore) ? a.autoScore : '';
      const grade = scorable(it) ? `<div class="gradebar" data-gb="${esc(it.id)}">
          <label class="small row" style="gap:.4rem"><b>${isAuto(it) ? 'Score' : 'Your score'}</b>
            <input type="number" min="0" max="${it.points}" step="0.5" data-score="${esc(it.id)}" data-max="${it.points}" data-auto="${auto}" value="${scoreVal}" placeholder="${auto !== '' ? auto : '–'}" aria-label="Score for Q${n}"> / ${it.points}</label>
          ${isAuto(it) ? `<span class="xs muted" data-autolabel>Auto score ${auto === '' ? '–' : auto}</span><button class="btn sm ghost" data-resetauto="${esc(it.id)}">Reset to auto</button>` : ''}
          <span class="badge warn hidden" data-ovbadge>Overridden</span>
          ${autoNote} ${pastes}
          <input type="text" data-comment="${esc(it.id)}" placeholder="${isAuto(it) ? 'Reason for override (optional)' : 'Comment on this answer (optional)'}" value="${esc(a.comment || '')}">
        </div>` : '';
      return `<div class="q" id="gq-${esc(it.id)}"><div class="q-head"><div class="q-num">Q${n}</div><div style="flex:1;min-width:0">
        <div class="q-title">${esc(it.title)}</div>
        ${imagesHtml(it.images, true)}
        ${it.help && it.type !== 'grid' ? `<details><summary>Question details</summary><div class="q-help">${rich(it.help)}</div></details>` : ''}
        ${ansHtml}${keyHtml}${grade}</div></div></div>`;
    };

    const detailRows = details ? details.items.filter(i => i.type !== 'text').map(it => { n++; const a = answers[it.id] || {}; return `<div class="small"><span class="muted">${esc(it.title)}:</span> ${esc(a.answer || '–')}</div>`; }).join('') : '';
    const autoRating = ratingFor(Number(s.total || 0));
    v.innerHTML = `
      <div class="row" style="margin-bottom:.75rem">
        <a class="btn sm ghost" href="#subs">← Submissions</a><span class="spacer"></span>
        <span class="xs muted">${pos >= 0 ? `${pos + 1} of ${order.length}` : ''}</span>
        ${prev ? `<a class="btn sm" href="#sub/${encodeURIComponent(prev)}">← Previous</a>` : ''}
        ${next ? `<a class="btn sm" href="#sub/${encodeURIComponent(next)}">Next →</a>` : ''}
      </div>
      <div class="card" style="margin-bottom:1rem">
        <div class="row"><div><h1 style="margin:0">${esc(s.name || '(no name)')}</h1>
          <div class="muted small">${esc(s.email || '')}${s.email ? ' · ' : ''}<span class="mono">${esc(s.code)}</span>${s.role ? ' · ' + esc(s.role) : ''}${s.months !== '' && s.months !== undefined ? ' · ' + esc(s.months) + ' months on TikTok Shop' : ''}</div></div>
          <span class="spacer"></span><span class="badge accent">${esc(paperName(s.paper))}${s.paperVersion ? ' · v' + esc(s.paperVersion) : ''}</span></div>
        <div class="row small muted" style="margin-top:.6rem">Submitted ${fmtDate(s.submittedAt)} · took ${esc(s.minutesTaken)} of ${esc(s.timeLimit)} min · ${flags(s)}</div>
        ${detailRows ? `<details style="margin-top:.5rem"><summary>Candidate details</summary><div class="stack" style="margin-top:.4rem">${detailRows}</div></details>` : ''}
      </div>
      <div class="sticky-score"><div class="card scorecard">
        <div><div class="xs muted">Total</div><div class="bigscore"><span id="liveTotal">${esc(s.total)}</span><span class="muted" style="font-size:1rem"> / 100</span></div></div>
        <div style="flex:1;min-width:240px"><div class="secscore" id="secScores"></div><div class="xs muted" id="liveBreak" style="margin-top:.35rem"></div></div>
        ${canRate ? `<label class="field" style="min-width:210px"><span>Final rating</span><select id="rating">
          <option value="auto" ${s.ratingOverride === 'YES' ? '' : 'selected'} id="autoOpt">Auto: ${esc(autoRating)}</option>
          ${d.ratings.map(r => `<option value="${esc(r)}" ${s.ratingOverride === 'YES' && s.rating === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>` : ''}
        <label class="field" style="min-width:150px"><span>Status</span><select id="status">${['Needs grading', 'In review', 'Graded'].map(x => `<option ${x === s.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <button class="btn primary" id="saveG">Save grades</button>
      </div></div>
      ${secs.filter(sec => !sec.intro).map(sec => { const body = sec.items.map(qHtml).join(''); return `<div class="card" style="margin-bottom:1rem" data-sec="${esc(sec.title)}">
        <div class="row"><h3 style="margin:0">${esc(sec.title)}</h3><span class="spacer"></span><span class="badge" data-secbadge></span></div>${body}</div>`; }).join('')}
      <div class="card"><label class="field"><span>Overall notes about this candidate</span><textarea id="notes" style="min-height:90px" placeholder="Strengths, gaps, and what to coach next">${esc(s.notes || '')}</textarea></label></div>
      <div class="row" style="margin-top:1rem;justify-content:flex-end">
        <button class="btn primary" id="saveG2">Save grades</button>
        ${next ? `<button class="btn" id="saveNext">Save & next →</button>` : ''}</div>`;

    hydrateImages(v);
    const itemOf = id => paper.items.find(x => x.id === id);
    const recompute = () => {
      let total = 0, auto = 0, written = 0, missing = 0, ov = 0;
      const per = {};
      $all('[data-score]', v).forEach(inp => {
        const it = itemOf(inp.dataset.score);
        const hasAuto = inp.dataset.auto !== '';
        const val = inp.value !== '' ? Number(inp.value) : (hasAuto ? Number(inp.dataset.auto) : 0);
        total += val;
        const overridden = isAuto(it) && inp.value !== '' && hasAuto && Number(inp.value) !== Number(inp.dataset.auto);
        if (overridden) ov++;
        const gb = inp.closest('.gradebar'); gb.classList.toggle('overridden', overridden);
        $('[data-ovbadge]', gb).classList.toggle('hidden', !overridden);
        if (it.type === 'para') { if (inp.value === '') missing++; else written += val; } else auto += val;
        const sec = inp.closest('[data-sec]'); if (sec) { const k = sec.dataset.sec; per[k] = per[k] || [0, 0]; per[k][0] += val; per[k][1] += Number(it.points); }
      });
      total = r1(total);
      $('#liveTotal').textContent = total;
      $('#secScores').innerHTML = Object.keys(per).map(k => `<span class="badge" title="${esc(k)}">${esc(k.replace(/^SECTION\s*/i, '').replace(/\s*\(.*\)$/, '').slice(0, 28))}: ${r1(per[k][0])}/${per[k][1]}</span>`).join('');
      $all('[data-sec]', v).forEach(sec => { const p = per[sec.dataset.sec]; const b = $('[data-secbadge]', sec); if (b && p) b.textContent = `${r1(p[0])} / ${p[1]} pts`; });
      $('#liveBreak').innerHTML = `Auto-scored ${r1(auto)} · Written ${r1(written)}${ov ? ` · ${ov} auto score${ov > 1 ? 's' : ''} overridden` : ''}${missing ? ` · <b style="color:var(--warn)">${missing} written answer${missing > 1 ? 's' : ''} not scored yet</b>` : ''}`;
      const ao = $('#autoOpt'); if (ao) ao.textContent = 'Auto: ' + ratingFor(total);
      return missing;
    };
    $all('[data-score]', v).forEach(i => i.addEventListener('input', () => {
      if (i.value !== '' && Number(i.value) > Number(i.dataset.max)) i.value = i.dataset.max;
      if (i.value !== '' && Number(i.value) < 0) i.value = 0;
      if (!recompute() && $('#status').value === 'Needs grading') $('#status').value = 'Graded';
    }));
    $all('[data-resetauto]', v).forEach(b => b.onclick = () => { const i = $(`[data-score="${CSS.escape(b.dataset.resetauto)}"]`, v); i.value = ''; recompute(); });
    recompute();

    const saveIt = async (btn, goNext) => {
      const grades = {};
      $all('[data-score]', v).forEach(i => { grades[i.dataset.score] = { score: i.value }; });
      $all('[data-comment]', v).forEach(i => { (grades[i.dataset.comment] = grades[i.dataset.comment] || {}).comment = i.value; });
      const label = btn.textContent; btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const r = await call('admin.grade', { code: s.code, grades, notes: $('#notes').value, status: $('#status').value, rating: canRate ? $('#rating').value : undefined });
        const row = A.subs.find(x => x.code === s.code);
        if (row) Object.assign(row, { total: r.total, manualScore: r.manualScore, status: r.status, rating: r.rating || row.rating, ratingOverride: r.ratingOverride || '', overrides: r.overrides || 0 });
        toast(`Saved · ${r.total} / 100${r.rating ? ' · ' + r.rating : ''}`, 'ok');
        if (goNext && next) { location.hash = '#sub/' + encodeURIComponent(next); return; }
      } catch (e) { toast(e.message, 'bad'); }
      btn.disabled = false; btn.textContent = label;
    };
    $('#saveG').onclick = () => saveIt($('#saveG'));
    $('#saveG2').onclick = () => saveIt($('#saveG2'));
    if ($('#saveNext')) $('#saveNext').onclick = () => saveIt($('#saveNext'), true);
    window.scrollTo(0, 0);
  }

  if (A.pw) boot().catch(e => { sessionStorage.removeItem('afflix_pw'); A.pw = ''; screenLogin(e.message); });
  else screenLogin();
})();
