/* Candidate test app */
(function () {
  const { api, esc, rich, $, $all, sectionsOf, isAiSection } = window.AF;
  const app = $('#app');
  const S = { code: '', paper: null, sections: [], cur: 0, answers: {}, pastes: {}, tabSwitches: 0,
              startedAt: null, offset: 0, timerId: null, submitting: false, candidate: {} };

  const storeKey = () => 'afflix_' + S.code;
  function save() {
    try { localStorage.setItem(storeKey(), JSON.stringify({ answers: S.answers, pastes: S.pastes, cur: S.cur, tabSwitches: S.tabSwitches })); } catch (e) {}
  }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(storeKey()) || 'null'); if (d) Object.assign(S, d); } catch (e) {}
  }

  /* ---------------- screens ---------------- */
  let autoOpened = false;
  function screenCode(err) {
    const pre = new URLSearchParams(location.search).get('code') || '';
    app.innerHTML = `
      <div class="narrow">
        <div class="card stack">
          <h1>Team assessment</h1>
          <p class="muted">Enter the access code you were given to open your test.</p>
          ${err ? `<div class="alert">${esc(err)}</div>` : ''}
          <form id="codeForm" class="stack">
            <label class="field"><span>Access code</span>
              <input type="text" id="code" placeholder="AF-XXXXXX" value="${esc(pre)}" autocomplete="off" required style="text-transform:uppercase"></label>
            <button class="btn primary" type="submit" id="go">Open my test</button>
          </form>
        </div>
      </div>`;
    $('#codeForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('#go'); btn.disabled = true; btn.textContent = 'Opening…';
      S.code = $('#code').value.trim().toUpperCase();
      try {
        const r = await api('paper', { code: S.code });
        S.paper = r.paper; S.candidate = r.candidate || {};
        S.sections = sectionsOf(S.paper);
        S.offset = new Date(r.serverNow) - new Date();
        load();
        if (r.startedAt) { S.startedAt = new Date(r.startedAt); screenTest(); }
        else screenWelcome();
      } catch (err) { screenCode(err.message); }
    });
    if (pre && !err && !autoOpened) { autoOpened = true; $('#codeForm').requestSubmit(); }
  }

  function screenWelcome() {
    const p = S.paper;
    const qCount = p.items.filter(i => !['section', 'text'].includes(i.type)).length;
    app.innerHTML = `
      <div class="narrow">
        <div class="card stack">
          <span class="badge">${esc(p.title.replace('Afflix Assessment – ', ''))}</span>
          <h1>${S.candidate.name ? 'Welcome, ' + esc(S.candidate.name) : 'Welcome'}</h1>
          <p>${esc(p.description || '')}</p>
          <div class="grid2">
            <div class="kpi"><b>${p.minutes} min</b><span>Time limit</span></div>
            <div class="kpi"><b>${qCount}</b><span>Questions</span></div>
          </div>
          <div class="alert info">
            <b>Before you start</b><br>
            • The timer starts when you click Start and can't be paused. The test submits itself when time runs out.<br>
            • Your answers save automatically in this browser as you type.<br>
            • AI tools are allowed <b>only</b> in sections marked <span class="badge ai">AI allowed</span>. Pasting text and switching tabs are recorded in the other sections.<br>
            • Write replies exactly as you would send them. Tone and clarity count.
          </div>
          <button class="btn primary" id="start">Start the test</button>
        </div>
      </div>`;
    $('#start').addEventListener('click', async () => {
      const b = $('#start'); b.disabled = true; b.textContent = 'Starting…';
      try {
        const r = await api('start', { code: S.code });
        S.startedAt = new Date(r.startedAt); S.offset = new Date(r.serverNow) - new Date();
        screenTest();
      } catch (err) { b.disabled = false; b.textContent = 'Start the test'; alert(err.message); }
    });
  }

  function screenTest() {
    app.innerHTML = `
      <div class="progress"><div id="prog"></div></div>
      <div class="wrap">
        <div class="test">
          <aside class="sidenav card" style="padding:.75rem">
            <div class="small muted" style="padding:.2rem .7rem .5rem">${esc(S.paper.title.replace('Afflix Assessment – ', ''))}</div>
            <nav id="nav"></nav>
            <div style="padding:.75rem .7rem 0"><button class="btn primary" id="submitBtn" style="width:100%">Submit test</button></div>
          </aside>
          <main id="main" class="card"></main>
        </div>
      </div>`;
    $('#topActions').innerHTML = `<span class="small muted" id="saved"></span><span class="timer" id="timer">--:--</span>`;
    $('#submitBtn').addEventListener('click', confirmSubmit);
    renderNav(); renderSection();
    startTimer();
  }

  /* ---------------- rendering ---------------- */
  function answered(it) {
    const a = S.answers[it.id];
    if (it.type === 'grid') return Array.isArray(a) && it.rows.every((_, i) => a[i]);
    if (it.type === 'text') return true;
    return a !== undefined && a !== null && String(a).trim() !== '';
  }
  const questions = sec => sec.items.filter(i => i.type !== 'text');

  function renderNav() {
    $('#nav').innerHTML = S.sections.map((sec, i) => {
      const qs = questions(sec); const done = qs.filter(answered).length;
      const short = sec.title.replace(/\s*\(.*\)\s*$/, '');
      return `<button class="navitem ${i === S.cur ? 'active' : ''} ${done === qs.length ? 'done' : ''}" data-i="${i}">
                <span>${esc(short)}</span><span class="count">${done}/${qs.length}</span></button>`;
    }).join('');
    $all('.navitem').forEach(b => b.addEventListener('click', () => { S.cur = +b.dataset.i; save(); renderNav(); renderSection(); window.scrollTo(0, 0); }));
    const all = S.sections.flatMap(questions); const done = all.filter(answered).length;
    $('#prog').style.width = (all.length ? 100 * done / all.length : 0) + '%';
  }

  function renderSection() {
    const sec = S.sections[S.cur];
    const ai = isAiSection(sec.title);
    const main = $('#main');
    main.innerHTML = `
      <div class="section-head">
        <div class="row"><h2 style="margin:0">${esc(sec.title)}</h2>${ai ? '<span class="badge ai">AI allowed</span>' : ''}</div>
        ${sec.help ? `<div class="context" style="margin-top:.75rem">${rich(sec.help)}</div>` : ''}
      </div>
      <div id="qs">${sec.items.map(it => renderItem(it, ai)).join('')}</div>
      <div class="footer-nav">
        <button class="btn" id="prev" ${S.cur === 0 ? 'disabled' : ''}>← Previous</button>
        ${S.cur < S.sections.length - 1 ? '<button class="btn primary" id="next">Next section →</button>' : '<button class="btn primary" id="finish">Review & submit</button>'}
      </div>`;
    bindItems(main, ai);
    $('#prev') && $('#prev').addEventListener('click', () => go(-1));
    $('#next') && $('#next').addEventListener('click', () => go(1));
    $('#finish') && $('#finish').addEventListener('click', confirmSubmit);
  }

  function go(d) { S.cur = Math.max(0, Math.min(S.sections.length - 1, S.cur + d)); save(); renderNav(); renderSection(); window.scrollTo(0, 0); }

  function renderItem(it, ai) {
    const pts = it.points ? `<div class="q-meta">${it.points} point${it.points > 1 ? 's' : ''}</div>` : '';
    const help = it.help ? `<div class="q-help">${rich(it.help)}</div>` : '';
    const a = S.answers[it.id];
    if (it.type === 'text') return `<div class="q"><div class="alert info" style="white-space:pre-wrap"><b>${esc(it.title)}</b>\n${esc(it.help || '')}</div></div>`;
    let body = '';
    if (it.type === 'mcq') {
      body = it.choices.map((c, i) => `
        <label class="opt ${Number(a) === i && a !== undefined && a !== '' ? 'sel' : ''}">
          <input type="radio" name="${it.id}" value="${i}" ${Number(a) === i && a !== undefined && a !== '' ? 'checked' : ''}>
          <span>${esc(c)}</span></label>`).join('');
    } else if (it.type === 'short') {
      let v = a;
      if ((v === undefined || v === '') && /Full name/i.test(it.title) && S.candidate.name) { v = S.candidate.name; S.answers[it.id] = v; }
      body = `<input type="text" data-q="${it.id}" value="${esc(v || '')}">`;
    } else if (it.type === 'para') {
      body = `<textarea data-q="${it.id}" placeholder="Write your answer here…">${esc(a || '')}</textarea>
              <div class="charcount" data-cc="${it.id}">${(a || '').length} characters</div>`;
    } else if (it.type === 'grid') {
      const arr = Array.isArray(a) ? a : [];
      body = `<div class="gridwrap"><table class="gridq"><thead><tr><th></th>${it.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>
        ${it.rows.map((r, ri) => `<tr><td>${/^@[A-Za-z0-9._]+$/.test(r) ? `<a href="https://www.tiktok.com/${esc(r)}" target="_blank" rel="noopener">${esc(r)}</a>` : esc(r)}</td>${it.cols.map(c =>
          `<td><input type="radio" name="${it.id}__${ri}" data-grid="${it.id}" data-row="${ri}" value="${esc(c)}" ${arr[ri] === c ? 'checked' : ''} aria-label="${esc(r)}: ${esc(c)}"></td>`).join('')}</tr>`).join('')}
        </tbody></table></div>`;
    }
    return `<div class="q" id="q-${it.id}"><div class="q-title">${esc(it.title)}</div>${pts}${help}${body}</div>`;
  }

  let saveTimer = null;
  function touched() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { save(); const s = $('#saved'); if (s) s.textContent = 'Saved'; renderNav(); }, 400);
    const s = $('#saved'); if (s) s.textContent = 'Saving…';
  }

  function bindItems(root, ai) {
    $all('input[type=radio]:not([data-grid])', root).forEach(r => r.addEventListener('change', () => {
      S.answers[r.name] = Number(r.value);
      $all(`input[name="${r.name}"]`, root).forEach(x => x.closest('.opt').classList.toggle('sel', x.checked));
      touched();
    }));
    $all('input[data-grid]', root).forEach(r => r.addEventListener('change', () => {
      const id = r.dataset.grid; const arr = Array.isArray(S.answers[id]) ? S.answers[id] : [];
      arr[+r.dataset.row] = r.value; S.answers[id] = arr; touched();
    }));
    $all('[data-q]', root).forEach(el => {
      el.addEventListener('input', () => {
        S.answers[el.dataset.q] = el.value;
        const cc = $(`[data-cc="${el.dataset.q}"]`, root); if (cc) cc.textContent = el.value.length + ' characters';
        touched();
      });
      if (!ai) el.addEventListener('paste', () => { S.pastes[el.dataset.q] = (S.pastes[el.dataset.q] || 0) + 1; save(); });
    });
  }

  /* ---------------- timer & integrity ---------------- */
  function remainingMs() {
    const deadline = S.startedAt.getTime() + S.paper.minutes * 60000;
    return deadline - (Date.now() + S.offset);
  }
  function startTimer() {
    const tick = () => {
      const ms = remainingMs();
      const t = $('#timer'); if (!t) return;
      if (ms <= 0) { t.textContent = '00:00'; clearInterval(S.timerId); doSubmit(true); return; }
      const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000);
      t.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      t.classList.toggle('low', ms < 5 * 60000);
    };
    tick(); S.timerId = setInterval(tick, 1000);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.startedAt && !S.submitting) { S.tabSwitches++; save(); }
  });
  window.addEventListener('beforeunload', e => {
    if (S.startedAt && !S.submitting) { save(); e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------------- submit ---------------- */
  function confirmSubmit() {
    const all = S.sections.flatMap(questions);
    const left = all.filter(q => !answered(q));
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal stack" role="dialog" aria-modal="true">
        <h2>Submit your test?</h2>
        ${left.length ? `<div class="alert">You have <b>${left.length}</b> unanswered question${left.length > 1 ? 's' : ''}. You can go back and finish them first.</div>`
                      : '<div class="alert ok">All questions answered.</div>'}
        <p class="muted small">After you submit you can't change your answers.</p>
        <div class="row" style="justify-content:flex-end"><button class="btn" id="mCancel">Keep working</button><button class="btn primary" id="mOk">Submit now</button></div>
      </div>`;
    document.body.appendChild(bg);
    $('#mCancel', bg).onclick = () => bg.remove();
    $('#mOk', bg).onclick = () => { bg.remove(); doSubmit(false); };
  }

  async function doSubmit(auto) {
    if (S.submitting) return; S.submitting = true;
    clearInterval(S.timerId); save();
    app.innerHTML = `<div class="narrow"><div class="card stack"><h2>${auto ? 'Time is up. Submitting your answers…' : 'Submitting…'}</h2><p class="muted">Please keep this page open.</p></div></div>`;
    let tries = 0, err = null;
    while (tries < 3) {
      try {
        await api('submit', { code: S.code, answers: S.answers, meta: { tabSwitches: S.tabSwitches, pastes: S.pastes } });
        try { localStorage.removeItem(storeKey()); } catch (e) {}
        $('#topActions').innerHTML = '';
        app.innerHTML = `<div class="narrow"><div class="card stack"><span class="badge ok">Submitted</span><h1>Thank you!</h1>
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

  screenCode();
})();
