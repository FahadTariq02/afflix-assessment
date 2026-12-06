/* Public home page + candidate test */
(function () {
  const { api, esc, rich, $, $all, sectionsOf, isAiSection, shortTitle, funnelHtml, toast, modal, imagesHtml, hydrateImages } = window.AF;
  const app = $('#app');
  const S = { code: '', paper: null, sections: [], cur: 0, answers: {}, pastes: {}, tabSwitches: 0,
              startedAt: null, offset: 0, timerId: null, submitting: false, candidate: {} };

  const PAPERS = [
    { name: 'Level 1', who: 'Freshers / new APCs', min: 60, covers: 'Platform basics, creator DMs, sample approvals, spotting a good video, first analytical cases, using AI for follow-ups.' },
    { name: 'Level 2', who: 'APCs, 2–3 months in', min: 90, covers: 'GMV Max judgment, client Slack replies, real creator profiles, creative brief, reading shop data, tool prompting.' },
    { name: 'Level 3', who: 'Senior APCs & Team Leads', min: 120, covers: 'Hard client threads, coaching a junior, prioritisation, out-of-stock and refund cases, building AI systems.' },
    { name: 'Ads Manager', who: 'Ads team', min: 90, covers: 'Break-even ROI, reading a campaign, client pushback, ad codes and creative rules, paid collab ROI.' }
  ];

  const storeKey = () => 'afflix_' + S.code;
  function save() {
    try { localStorage.setItem(storeKey(), JSON.stringify({ answers: S.answers, pastes: S.pastes, cur: S.cur, tabSwitches: S.tabSwitches })); } catch (e) {}
  }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(storeKey()) || 'null'); if (d) Object.assign(S, d); } catch (e) {}
  }

  /* ---------------- home page ---------------- */
  function screenHome(err) {
    const pre = new URLSearchParams(location.search).get('code') || '';
    $('#topActions').innerHTML = `<a class="btn sm ghost" href="#how">How it works</a><a class="btn sm" href="admin.html">Admin panel</a>`;
    app.innerHTML = `
      <section class="hero"><div class="hero-inner">
        <div>
          <div class="eyebrow">Afflix Media</div>
          <h1>Team assessment for TikTok Shop operators</h1>
          <p class="lead">Real client threads, real creator DMs and real shop data, with names removed. Four papers test platform knowledge, judgment, writing, analysis and AI skills, from freshers to Team Leads and Ads Managers.</p>
          <div class="row" style="margin-top:1.25rem"><a class="btn dark" href="#how">See how it works</a><a class="btn" href="admin.html">Open admin panel</a></div>
        </div>
        <div class="card" style="box-shadow:var(--shadow-lg)">
          <div class="card-head"><h2>Start your test</h2></div>
          <p class="muted small">Enter the access code from your invite. If you got a link, it opens your test directly.</p>
          ${err ? `<div class="alert" style="margin-bottom:.75rem">${esc(err)}</div>` : ''}
          <form id="codeForm" class="stack">
            <label class="field"><span>Access code</span>
              <input type="text" id="code" placeholder="AF-XXXXXX" value="${esc(pre)}" autocomplete="off" required style="text-transform:uppercase;letter-spacing:.06em;font-weight:600"></label>
            <button class="btn primary block lg" type="submit" id="go">Open my test</button>
          </form>
        </div>
      </div></section>

      <div class="wrap">
        <div id="how" class="section-title"><div class="eyebrow">The whole process</div><h2>How the system works, from link to result</h2>
          <p class="muted">Admins pick and send the test, candidates take it, the system scores what it can, and admins grade the rest.</p></div>
        ${funnelHtml()}

        <div class="section-title"><div class="eyebrow">Four papers</div><h2>One paper per tier</h2>
          <p class="muted">Every paper is out of 100. Admins can download each paper and its answer key as PDF, or edit the questions, from the admin panel.</p></div>
        <div class="grid4">${PAPERS.map(p => `
          <div class="card paper-tile">
            <div class="row"><h3 style="margin:0">${esc(p.name)}</h3><span class="spacer"></span><span class="badge">${p.min} min</span></div>
            <div class="small" style="font-weight:600">${esc(p.who)}</div>
            <p class="small muted" style="margin:0">${esc(p.covers)}</p>
            <div class="row" style="margin-top:auto;padding-top:.5rem">
              <a class="btn sm" href="admin.html#papers">PDF</a><a class="btn sm ghost" href="admin.html#papers">Edit</a></div>
          </div>`).join('')}</div>

        <div class="section-title"><div class="eyebrow">For candidates</div><h2>Before you start</h2></div>
        <div class="grid4">
          <div class="feature"><div class="dot">⏱</div><div><b>Timed, no pause</b><p class="small muted">The timer starts when you click Start and the test submits itself at zero.</p></div></div>
          <div class="feature"><div class="dot">✓</div><div><b>Saves as you type</b><p class="small muted">If the page reloads, your answers are still there on the same device.</p></div></div>
          <div class="feature"><div class="dot">AI</div><div><b>AI only where marked</b><p class="small muted">Use AI only in sections marked "AI allowed". Pastes and tab switches elsewhere are recorded.</p></div></div>
          <div class="feature"><div class="dot">✎</div><div><b>Write it for real</b><p class="small muted">Write replies exactly as you would send them. Tone, clarity and judgment all count.</p></div></div>
        </div>
      </div>
      <div class="footer">Afflix Media · Team assessment · <a href="admin.html">Admin panel</a></div>`;
    $('#codeForm').addEventListener('submit', e => { e.preventDefault(); openCode($('#code').value); });
  }

  async function openCode(raw) {
    const btn = $('#go'); if (btn) { btn.disabled = true; btn.textContent = 'Opening…'; }
    S.code = String(raw || '').trim().toUpperCase();
    try {
      const r = await api('paper', { code: S.code });
      S.paper = r.paper; S.candidate = r.candidate || {};
      S.sections = sectionsOf(S.paper);
      S.offset = new Date(r.serverNow) - new Date();
      load();
      if (r.startedAt) { S.startedAt = new Date(r.startedAt); screenTest(); }
      else screenWelcome();
    } catch (err) { screenHome(err.message); window.scrollTo(0, 0); }
  }

  function screenWelcome() {
    const p = S.paper;
    const qCount = p.items.filter(i => !['section', 'text'].includes(i.type)).length;
    const secs = S.sections.filter(s => !s.intro);
    $('#topActions').innerHTML = '';
    app.innerHTML = `
      <div class="narrow" style="max-width:680px">
        <div class="card stack">
          <span class="badge accent">${esc(shortTitle(p.title))}</span>
          <h1>${S.candidate.name ? 'Welcome, ' + esc(S.candidate.name) : 'Welcome'}</h1>
          <p class="muted">${esc(p.description || '')}</p>
          <div class="grid3">
            <div class="kpi"><b>${p.minutes} min</b><span>Time limit</span></div>
            <div class="kpi"><b>${qCount}</b><span>Questions</span></div>
            <div class="kpi"><b>${secs.length}</b><span>Sections</span></div>
          </div>
          <div>
            <div class="small" style="font-weight:600;margin-bottom:.4rem">Sections</div>
            ${secs.map((s, i) => `<div class="row small" style="padding:.3rem 0;border-bottom:1px solid var(--line)"><span class="muted">${i + 1}.</span> ${esc(s.title.replace(/\s*\(.*\)\s*$/, ''))}<span class="spacer"></span>${isAiSection(s.title) ? '<span class="badge ai">AI allowed</span>' : ''}</div>`).join('')}
          </div>
          <div class="alert info">
            <b>Before you start:</b> the timer can't be paused and the test submits itself when time runs out. Answers save in this browser as you type. Use AI only in sections marked <b>AI allowed</b>; pastes and tab switches elsewhere are recorded. Write replies exactly as you would send them.
          </div>
          <button class="btn primary lg block" id="start">Start the test</button>
        </div>
      </div>`;
    $('#start').addEventListener('click', async () => {
      const b = $('#start'); b.disabled = true; b.textContent = 'Starting…';
      try {
        const r = await api('start', { code: S.code });
        S.startedAt = new Date(r.startedAt); S.offset = new Date(r.serverNow) - new Date();
        screenTest();
      } catch (err) { b.disabled = false; b.textContent = 'Start the test'; toast(err.message, 'bad'); }
    });
  }

  /* ---------------- test ---------------- */
  function screenTest() {
    app.innerHTML = `
      <div class="progress"><div id="prog"></div></div>
      <div class="wrap">
        <div class="test">
          <aside class="sidenav card">
            <div class="small" style="padding:.2rem .7rem .2rem;font-weight:700">${esc(shortTitle(S.paper.title))}</div>
            <div class="xs muted" style="padding:0 .7rem .6rem" id="answeredCount"></div>
            <nav id="nav"></nav>
            <div style="padding:.75rem .5rem 0"><button class="btn primary block" id="submitBtn">Submit test</button></div>
          </aside>
          <main id="main" class="card"></main>
        </div>
      </div>`;
    $('#topActions').innerHTML = `<span class="savestate" id="saved"></span><span class="timer" id="timer" title="Time left">--:--</span>`;
    $('#submitBtn').addEventListener('click', confirmSubmit);
    renderNav(); renderSection();
    startTimer();
  }

  function answered(it) {
    const a = S.answers[it.id];
    if (it.type === 'grid') return Array.isArray(a) && it.rows.every((_, i) => a[i]);
    if (it.type === 'text') return true;
    return a !== undefined && a !== null && String(a).trim() !== '';
  }
  const questions = sec => sec.items.filter(i => i.type !== 'text');

  function renderNav() {
    if (!$('#nav')) return;
    $('#nav').innerHTML = S.sections.map((sec, i) => {
      const qs = questions(sec); const done = qs.filter(answered).length;
      const short = sec.title.replace(/\s*\(.*\)\s*$/, '');
      return `<button class="navitem ${i === S.cur ? 'active' : ''} ${done === qs.length ? 'done' : ''}" data-i="${i}">
                <span>${esc(short)}</span><span class="count">${done}/${qs.length}</span></button>`;
    }).join('');
    $all('.navitem').forEach(b => b.addEventListener('click', () => { S.cur = +b.dataset.i; save(); renderNav(); renderSection(); window.scrollTo(0, 0); }));
    const all = S.sections.flatMap(questions); const done = all.filter(answered).length;
    $('#prog').style.width = (all.length ? 100 * done / all.length : 0) + '%';
    $('#answeredCount').textContent = `${done} of ${all.length} answered`;
  }

  function renderSection() {
    const sec = S.sections[S.cur];
    const ai = isAiSection(sec.title);
    const main = $('#main');
    let n = 0;
    const offset = S.sections.slice(0, S.cur).reduce((a, s) => a + questions(s).length, 0);
    main.innerHTML = `
      <div style="margin-bottom:1rem">
        <div class="row"><span class="xs muted">Section ${S.cur + 1} of ${S.sections.length}</span>${ai ? '<span class="badge ai">AI allowed</span>' : ''}</div>
        <h2 style="margin:.3rem 0 0">${esc(sec.title)}</h2>
        ${sec.help ? `<div class="context" style="margin-top:.9rem">${rich(sec.help)}</div>` : ''}
      </div>
      <div id="qs">${sec.items.map(it => renderItem(it, it.type === 'text' ? 0 : offset + (++n))).join('')}</div>
      <div class="footer-nav">
        <button class="btn" id="prev" ${S.cur === 0 ? 'disabled' : ''}>← Previous</button>
        ${S.cur < S.sections.length - 1 ? '<button class="btn primary" id="next">Next section →</button>' : '<button class="btn primary" id="finish">Review & submit</button>'}
      </div>`;
    bindItems(main, ai);
    hydrateImages(main);
    $('#prev') && $('#prev').addEventListener('click', () => go(-1));
    $('#next') && $('#next').addEventListener('click', () => go(1));
    $('#finish') && $('#finish').addEventListener('click', confirmSubmit);
  }

  function go(d) { S.cur = Math.max(0, Math.min(S.sections.length - 1, S.cur + d)); save(); renderNav(); renderSection(); window.scrollTo(0, 0); }

  function renderItem(it, num) {
    const a = S.answers[it.id];
    if (it.type === 'text') return `<div class="q"><div class="alert info" style="white-space:pre-wrap"><b>${esc(it.title)}</b>\n${esc(it.help || '')}</div>${imagesHtml(it.images)}</div>`;
    const pts = it.points ? `<span class="q-meta">${it.points} point${it.points > 1 ? 's' : ''}</span>` : '';
    const help = it.help ? `<div class="q-help">${rich(it.help)}</div>` : '';
    const has = v => v !== undefined && v !== '' && v !== null;
    let body = '';
    if (it.type === 'mcq') {
      body = it.choices.map((c, i) => `
        <label class="opt ${has(a) && Number(a) === i ? 'sel' : ''}">
          <input type="radio" name="${it.id}" value="${i}" ${has(a) && Number(a) === i ? 'checked' : ''}>
          <span class="letter">${'ABCDEFGH'[i]}</span><span>${esc(c)}</span></label>`).join('');
    } else if (it.type === 'short') {
      let v = a;
      if (!has(v) && /Full name/i.test(it.title) && S.candidate.name) { v = S.candidate.name; S.answers[it.id] = v; }
      body = `<input type="text" data-q="${it.id}" value="${esc(v || '')}">`;
    } else if (it.type === 'para') {
      body = `<textarea data-q="${it.id}" placeholder="Write your answer here…">${esc(a || '')}</textarea>
              <div class="charcount" data-cc="${it.id}">${(a || '').trim() ? (a || '').trim().split(/\s+/).length : 0} words</div>`;
    } else if (it.type === 'grid') {
      const arr = Array.isArray(a) ? a : [];
      body = `<div class="gridwrap"><table class="gridq"><thead><tr><th></th>${it.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>
        ${it.rows.map((r, ri) => `<tr><td>${/^@[A-Za-z0-9._]+$/.test(r) ? `<a href="https://www.tiktok.com/${esc(r)}" target="_blank" rel="noopener">${esc(r)} ↗</a>` : esc(r)}</td>${it.cols.map(c =>
          `<td><input type="radio" name="${it.id}__${ri}" data-grid="${it.id}" data-row="${ri}" value="${esc(c)}" ${arr[ri] === c ? 'checked' : ''} aria-label="${esc(r)}: ${esc(c)}"></td>`).join('')}</tr>`).join('')}
        </tbody></table></div>`;
    }
    return `<div class="q ${answered(it) ? 'answered' : ''}" id="q-${it.id}">
      <div class="q-head"><div class="q-num">Q${num}</div><div style="flex:1"><div class="q-title">${esc(it.title)}</div>${pts}</div></div>
      <div class="q-body">${help}${imagesHtml(it.images)}${body}</div></div>`;
  }

  let saveTimer = null;
  function touched(id) {
    clearTimeout(saveTimer);
    const s = $('#saved'); if (s) s.textContent = 'Saving…';
    const q = id && $('#q-' + CSS.escape(id)); const it = id && S.paper.items.find(x => x.id === id);
    if (q && it) q.classList.toggle('answered', answered(it));
    saveTimer = setTimeout(() => { save(); const s2 = $('#saved'); if (s2) s2.textContent = 'All changes saved'; renderNav(); }, 400);
  }

  function bindItems(root, ai) {
    $all('input[type=radio]:not([data-grid])', root).forEach(r => r.addEventListener('change', () => {
      S.answers[r.name] = Number(r.value);
      $all(`input[name="${r.name}"]`, root).forEach(x => x.closest('.opt').classList.toggle('sel', x.checked));
      touched(r.name);
    }));
    $all('input[data-grid]', root).forEach(r => r.addEventListener('change', () => {
      const id = r.dataset.grid; const arr = Array.isArray(S.answers[id]) ? S.answers[id] : [];
      arr[+r.dataset.row] = r.value; S.answers[id] = arr; touched(id);
    }));
    $all('[data-q]', root).forEach(el => {
      el.addEventListener('input', () => {
        S.answers[el.dataset.q] = el.value;
        const cc = $(`[data-cc="${el.dataset.q}"]`, root); if (cc) cc.textContent = (el.value.trim() ? el.value.trim().split(/\s+/).length : 0) + ' words';
        touched(el.dataset.q);
      });
      if (!ai) el.addEventListener('paste', () => { S.pastes[el.dataset.q] = (S.pastes[el.dataset.q] || 0) + 1; save(); });
    });
  }

  function remainingMs() {
    const deadline = S.startedAt.getTime() + S.paper.minutes * 60000;
    return deadline - (Date.now() + S.offset);
  }
  function startTimer() {
    let warned = false;
    const tick = () => {
      const ms = remainingMs();
      const t = $('#timer'); if (!t) return;
      if (ms <= 0) { t.textContent = '00:00'; clearInterval(S.timerId); doSubmit(true); return; }
      const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000);
      t.textContent = (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      t.classList.toggle('low', ms < 5 * 60000);
      if (ms < 5 * 60000 && !warned) { warned = true; toast('5 minutes left. The test submits itself at 00:00.'); }
    };
    tick(); S.timerId = setInterval(tick, 1000);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.startedAt && !S.submitting) { S.tabSwitches++; save(); }
  });
  window.addEventListener('beforeunload', e => {
    if (S.startedAt && !S.submitting) { save(); e.preventDefault(); e.returnValue = ''; }
  });

  function confirmSubmit() {
    const left = S.sections.map((s, i) => ({ i, title: s.title.replace(/\s*\(.*\)\s*$/, ''), n: questions(s).filter(q => !answered(q)).length })).filter(x => x.n);
    const total = left.reduce((a, x) => a + x.n, 0);
    modal(`<h2>Submit your test?</h2>
      ${total ? `<div class="alert warn">You have <b>${total}</b> unanswered question${total > 1 ? 's' : ''}:</div>
        <div>${left.map(x => `<button class="btn sm ghost" data-jump="${x.i}">${esc(x.title)} · ${x.n} left →</button>`).join('')}</div>`
              : '<div class="alert ok">All questions answered. Nice work.</div>'}
      <p class="muted small">After you submit you can't change your answers.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Keep working</button><button class="btn primary" data-ok>Submit now</button></div>`,
      (bg, close) => {
        $('[data-x]', bg).onclick = close;
        $('[data-ok]', bg).onclick = () => { close(); doSubmit(false); };
        $all('[data-jump]', bg).forEach(b => b.onclick = () => { close(); S.cur = +b.dataset.jump; renderNav(); renderSection(); window.scrollTo(0, 0); });
      });
  }

  async function doSubmit(auto) {
    if (S.submitting) return; S.submitting = true; clearTimeout(saveTimer);
    clearInterval(S.timerId); save();
    $('#topActions').innerHTML = '';
    app.innerHTML = `<div class="narrow"><div class="card stack"><h2>${auto ? 'Time is up. Submitting your answers…' : 'Submitting…'}</h2><p class="muted">Please keep this page open.</p></div></div>`;
    let tries = 0, err = null;
    while (tries < 3) {
      try {
        await api('submit', { code: S.code, answers: S.answers, meta: { tabSwitches: S.tabSwitches, pastes: S.pastes } });
        try { localStorage.removeItem(storeKey()); } catch (e) {}
        app.innerHTML = `<div class="narrow"><div class="card stack" style="text-align:center">
          <div style="font-size:2.4rem">✓</div><h1>Thank you!</h1>
          <p>Your answers have been received. The team will review your written answers and get back to you.</p>
          <p class="muted small">You can close this tab now.</p></div></div>`;
        return;
      } catch (e) { err = e; tries++; await new Promise(r => setTimeout(r, 1500 * tries)); }
    }
    S.submitting = false;
    app.innerHTML = `<div class="narrow"><div class="card stack"><h2>We couldn't submit yet</h2>
      <div class="alert">${esc(err && err.message)}</div>
      <p>Your answers are saved in this browser. Check your internet connection and try again.</p>
      <button class="btn primary" id="retry">Try again</button></div></div>`;
    $('#retry').onclick = () => doSubmit(auto);
  }

  const pre = new URLSearchParams(location.search).get('code');
  if (pre) { app.innerHTML = '<div class="narrow"><div class="card muted">Opening your test…</div></div>'; openCode(pre); }
  else screenHome();
})();
