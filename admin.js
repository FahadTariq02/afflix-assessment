/* Admin panel */
(function () {
  const { api, esc, rich, $, $all, fmtDate, sectionsOf } = window.AF;
  const app = $('#app');
  const A = { pw: sessionStorage.getItem('afflix_pw') || '', tab: 'subs', subs: [], codes: [], papers: [], filter: { paper: '', status: '', q: '' } };
  const call = (action, p) => api(action, Object.assign({ password: A.pw }, p || {}));
  const paperName = id => { const p = A.papers.find(x => x.id === id); return p ? p.title.replace('Afflix Assessment – ', '') : id; };

  /* ---------------- login ---------------- */
  function screenLogin(err) {
    $('#topActions').innerHTML = '';
    app.innerHTML = `<div class="narrow"><div class="card stack">
      <h1>Admin panel</h1><p class="muted">Sign in to create test links and grade submissions.</p>
      ${err ? `<div class="alert">${esc(err)}</div>` : ''}
      <form id="lf" class="stack"><label class="field"><span>Admin password</span><input type="password" id="pw" required autocomplete="current-password"></label>
      <button class="btn primary" id="lb">Sign in</button></form></div></div>`;
    $('#lf').addEventListener('submit', async e => {
      e.preventDefault(); A.pw = $('#pw').value; $('#lb').disabled = true;
      try { await boot(); sessionStorage.setItem('afflix_pw', A.pw); } catch (er) { A.pw = ''; screenLogin(er.message); }
    });
  }

  async function boot() {
    const p = await call('admin.papers'); A.papers = p.papers;
    await Promise.all([loadSubs(), loadCodes()]);
    $('#topActions').innerHTML = `<button class="btn sm ghost" id="refresh">Refresh</button><button class="btn sm" id="logout">Sign out</button>`;
    $('#refresh').onclick = async () => { await Promise.all([loadSubs(), loadCodes()]); render(); };
    $('#logout').onclick = () => { sessionStorage.removeItem('afflix_pw'); A.pw = ''; screenLogin(); };
    render();
  }
  async function loadSubs() { A.subs = (await call('admin.list')).submissions.filter(s => !String(s.code).includes('~old')); }
  async function loadCodes() { A.codes = (await call('admin.codes')).codes; }

  function render() {
    app.innerHTML = `<div class="wrap">
      <div class="tabs"><button class="tab ${A.tab === 'subs' ? 'active' : ''}" data-t="subs">Submissions</button>
      <button class="tab ${A.tab === 'codes' ? 'active' : ''}" data-t="codes">Test links & codes</button></div>
      <div id="view"></div></div>`;
    $all('.tab').forEach(t => t.onclick = () => { A.tab = t.dataset.t; render(); });
    A.tab === 'subs' ? renderSubs() : renderCodes();
  }

  /* ---------------- submissions list ---------------- */
  function renderSubs() {
    const f = A.filter;
    const list = A.subs.filter(s => (!f.paper || s.paper === f.paper) && (!f.status || s.status === f.status) &&
      (!f.q || (String(s.name) + ' ' + s.email + ' ' + s.code).toLowerCase().includes(f.q.toLowerCase())));
    const graded = A.subs.filter(s => s.status === 'Graded');
    const avg = graded.length ? (graded.reduce((a, s) => a + Number(s.total || 0), 0) / graded.length).toFixed(1) : '–';
    const flagged = A.subs.filter(s => s.late === 'YES' || Number(s.tabSwitches) > 5 || Number(s.pasteEvents) > 3).length;
    $('#view').innerHTML = `
      <div class="kpis">
        <div class="kpi"><b>${A.subs.length}</b><span>Submissions</span></div>
        <div class="kpi"><b>${A.subs.filter(s => s.status !== 'Graded').length}</b><span>Waiting for grading</span></div>
        <div class="kpi"><b>${avg}</b><span>Average score (graded)</span></div>
        <div class="kpi"><b>${flagged}</b><span>Flagged (late / tab switches / pastes)</span></div>
      </div>
      <div class="row" style="margin-bottom:.75rem">
        <input type="text" id="fq" placeholder="Search name, email or code" value="${esc(f.q)}" style="max-width:260px">
        <select id="fp" style="max-width:240px"><option value="">All papers</option>${A.papers.map(p => `<option value="${p.id}" ${f.paper === p.id ? 'selected' : ''}>${esc(paperName(p.id))}</option>`).join('')}</select>
        <select id="fs" style="max-width:180px"><option value="">Any status</option>${['Needs grading', 'In review', 'Graded'].map(s => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <span class="spacer"></span><button class="btn sm" id="csv">Export CSV</button>
      </div>
      ${list.length ? `<div class="tablewrap"><table class="data"><thead><tr>
        <th>Name</th><th>Paper</th><th>Submitted</th><th class="num">Time</th><th>Flags</th>
        <th class="num">Auto</th><th class="num">Written</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>
        ${list.map(s => `<tr class="click" data-c="${esc(s.code)}">
          <td><b>${esc(s.name || '(no name)')}</b><div class="small muted">${esc(s.email || s.code)}</div></td>
          <td>${esc(paperName(s.paper))}</td><td>${fmtDate(s.submittedAt)}</td>
          <td class="num">${esc(s.minutesTaken)} / ${esc(s.timeLimit)}m</td>
          <td>${flags(s)}</td>
          <td class="num">${esc(s.autoScore)}/${esc(s.autoMax)}</td>
          <td class="num">${s.manualScore === '' ? '–' : esc(s.manualScore)}/${esc(s.manualMax)}</td>
          <td class="num"><b>${esc(s.total)}</b></td>
          <td>${statusBadge(s.status)}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="card muted">No submissions yet. Create test links in the "Test links & codes" tab.</div>`}`;
    $('#fq').oninput = e => { f.q = e.target.value; renderSubsKeepFocus(); };
    $('#fp').onchange = e => { f.paper = e.target.value; renderSubs(); };
    $('#fs').onchange = e => { f.status = e.target.value; renderSubs(); };
    $('#csv').onclick = () => exportCsv(list);
    $all('tr.click').forEach(r => r.onclick = () => openSub(r.dataset.c));
  }
  function renderSubsKeepFocus() { const pos = $('#fq').selectionStart; renderSubs(); const i = $('#fq'); i.focus(); i.setSelectionRange(pos, pos); }
  function flags(s) {
    const out = [];
    if (s.late === 'YES') out.push('<span class="badge bad">Late</span>');
    if (Number(s.tabSwitches) > 0) out.push(`<span class="badge ${Number(s.tabSwitches) > 5 ? 'warn' : ''}">${s.tabSwitches} tab</span>`);
    if (Number(s.pasteEvents) > 0) out.push(`<span class="badge ${Number(s.pasteEvents) > 3 ? 'warn' : ''}">${s.pasteEvents} paste</span>`);
    return out.join(' ') || '<span class="muted small">–</span>';
  }
  function codeBadge(st) { return `<span class="badge ${st === 'submitted' ? 'ok' : st === 'in progress' ? 'warn' : ''}">${esc(st)}</span>`; }
  function statusBadge(st) { return `<span class="badge ${st === 'Graded' ? 'ok' : st === 'In review' ? 'warn' : ''}">${esc(st)}</span>`; }

  function exportCsv(list) {
    const cols = ['name', 'email', 'code', 'paperTitle', 'role', 'months', 'submittedAt', 'minutesTaken', 'timeLimit', 'late', 'tabSwitches', 'pasteEvents', 'autoScore', 'autoMax', 'manualScore', 'manualMax', 'total', 'status', 'notes'];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [cols.join(',')].concat(list.map(s => cols.map(c => q(s[c])).join(','))).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'afflix-assessment-results.csv'; a.click();
  }

  /* ---------------- submission detail / grading ---------------- */
  async function openSub(code) {
    $('#view').innerHTML = '<div class="card muted">Loading…</div>';
    let d;
    try { d = await call('admin.get', { code }); } catch (e) { $('#view').innerHTML = `<div class="alert">${esc(e.message)}</div>`; return; }
    const { submission: s, paper, answers } = d;
    const secs = sectionsOf(paper);
    const scorable = it => ['mcq', 'para', 'grid'].includes(it.type) && it.points;

    const qHtml = it => {
      const a = answers[it.id] || {};
      const raw = a.answer;
      let ansHtml = '', keyHtml = '', autoNote = '';
      if (it.type === 'mcq') {
        const correctText = typeof it.correct === 'number' ? it.choices[it.correct] : null;
        const right = correctText !== null && raw === correctText;
        ansHtml = raw ? `<div class="answer">${esc(raw)}</div>` : '<div class="answer empty">No answer</div>';
        if (correctText !== null) {
          autoNote = right ? '<span class="badge ok">Correct</span>' : '<span class="badge bad">Wrong</span>';
          if (!right) keyHtml = `<div class="keybox">Correct answer: ${esc(correctText)}</div>`;
        }
      } else if (it.type === 'grid') {
        let arr = []; try { arr = JSON.parse(raw || '[]') || []; } catch (e) {}
        ansHtml = `<div class="tablewrap" style="max-height:none"><table class="data"><thead><tr><th>Creator</th><th>Candidate chose</th><th>Expected</th><th></th></tr></thead><tbody>
          ${it.rows.map((r, i) => { const got = arr[i] || ''; const exp = (it.answers || [])[i] || ''; const ok = got && got === exp;
            return `<tr><td>${esc(r)}</td><td>${esc(got || '–')}</td><td>${esc(exp)}</td><td>${ok ? '<span class="badge ok">✓</span>' : '<span class="badge bad">✗</span>'}</td></tr>`; }).join('')}
          </tbody></table></div>`;
        autoNote = '<span class="badge">Auto-scored; adjust if the reasoning justifies an alternative</span>';
      } else {
        ansHtml = raw !== undefined && String(raw).trim() !== '' ? `<div class="answer">${esc(raw)}</div>` : '<div class="answer empty">No answer</div>';
      }
      if (it.key) keyHtml += `<details ${it.type === 'para' ? 'open' : ''}><summary>Grading key</summary><div class="keybox" style="margin-top:.4rem">${esc(it.key)}</div></details>`;
      const pastes = Number(a.pastes || 0) ? `<span class="badge warn">${a.pastes} paste${a.pastes > 1 ? 's' : ''}</span>` : '';
      const scoreVal = a.score !== '' && a.score !== undefined && a.score !== null ? a.score : '';
      const auto = a.autoScore !== '' && a.autoScore !== undefined ? a.autoScore : '';
      const grade = scorable(it) ? `<div class="gradebar">
          <label class="small"><b>Score</b> <input type="number" min="0" max="${it.points}" step="0.5" data-score="${it.id}" data-max="${it.points}" data-auto="${auto}" value="${scoreVal}" placeholder="${auto !== '' ? auto : ''}"> / ${it.points}</label>
          ${it.type === 'para' ? `<input type="text" data-comment="${it.id}" placeholder="Comment for this answer (optional)" value="${esc(a.comment || '')}">` : ''}
          ${autoNote} ${pastes}</div>` : '';
      return `<div class="q"><div class="q-title">${esc(it.title)}</div>
        ${it.help && it.type !== 'grid' ? `<details><summary>Show question details</summary><div class="q-help">${rich(it.help)}</div></details>` : ''}
        ${ansHtml}${keyHtml}${grade}</div>`;
    };

    $('#view').innerHTML = `
      <button class="btn sm ghost" id="back">← All submissions</button>
      <div class="card" style="margin-top:.5rem">
        <div class="row"><div><h2 style="margin:0">${esc(s.name || '(no name)')}</h2>
        <div class="muted small">${esc(s.email || '')} · ${esc(s.code)} · ${esc(s.role || '')}${s.months !== '' ? ' · ' + esc(s.months) + ' months on TikTok Shop' : ''}</div></div>
        <span class="spacer"></span><span class="badge">${esc(paperName(s.paper))}</span></div>
        <div class="row small muted" style="margin-top:.6rem">Submitted ${fmtDate(s.submittedAt)} · took ${esc(s.minutesTaken)} of ${esc(s.timeLimit)} min · ${flags(s)}</div>
      </div>
      <div class="sticky-score"><div class="card row" style="padding:.75rem 1rem">
        <div><span class="muted small">Total</span><div style="font-size:1.5rem;font-weight:800" id="liveTotal">${esc(s.total)}</div></div>
        <div class="small muted" id="liveBreak"></div>
        <span class="spacer"></span>
        <select id="status" style="width:auto">${['Needs grading', 'In review', 'Graded'].map(x => `<option ${x === s.status ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <button class="btn primary" id="saveG">Save grades</button></div></div>
      ${secs.map(sec => `<div class="card"><h3>${esc(sec.title)}</h3>${sec.items.filter(i => i.type !== 'text').map(qHtml).join('')}</div>`).join('')}
      <div class="card"><label class="field"><span>Overall notes about this candidate</span><textarea id="notes" style="min-height:90px">${esc(s.notes || '')}</textarea></label></div>
      <div class="row" style="margin-top:1rem;justify-content:flex-end"><button class="btn primary" id="saveG2">Save grades</button></div>`;

    const recompute = () => {
      let total = 0, auto = 0, written = 0, missing = 0;
      $all('[data-score]').forEach(inp => {
        const it = paper.items.find(x => x.id === inp.dataset.score);
        const v = inp.value !== '' ? Number(inp.value) : (inp.dataset.auto !== '' ? Number(inp.dataset.auto) : 0);
        total += v;
        if (it.type === 'para') { if (inp.value === '') missing++; else written += v; } else auto += v;
      });
      $('#liveTotal').textContent = (Math.round(total * 10) / 10) + ' / 100';
      $('#liveBreak').innerHTML = `Auto-scored ${Math.round(auto * 10) / 10} · Written ${Math.round(written * 10) / 10}${missing ? ` · <b>${missing} written answer${missing > 1 ? 's' : ''} not scored yet</b>` : ''}`;
      return missing;
    };
    $all('[data-score]').forEach(i => i.addEventListener('input', () => {
      if (i.value !== '' && Number(i.value) > Number(i.dataset.max)) i.value = i.dataset.max;
      if (i.value !== '' && Number(i.value) < 0) i.value = 0;
      if (!recompute() && $('#status').value === 'Needs grading') $('#status').value = 'Graded';
    }));
    recompute();
    $('#back').onclick = async () => { await loadSubs(); render(); };
    const saveIt = async (btn) => {
      const grades = {};
      $all('[data-score]').forEach(i => { grades[i.dataset.score] = { score: i.value }; });
      $all('[data-comment]').forEach(i => { (grades[i.dataset.comment] = grades[i.dataset.comment] || {}).comment = i.value; });
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const r = await call('admin.grade', { code: s.code, grades, notes: $('#notes').value, status: $('#status').value });
        btn.textContent = 'Saved ✓'; setTimeout(() => { btn.textContent = 'Save grades'; btn.disabled = false; }, 1400);
        const row = A.subs.find(x => x.code === s.code); if (row) Object.assign(row, { total: r.total, manualScore: r.manualScore, status: r.status });
      } catch (e) { alert(e.message); btn.textContent = 'Save grades'; btn.disabled = false; }
    };
    $('#saveG').onclick = () => saveIt($('#saveG'));
    $('#saveG2').onclick = () => saveIt($('#saveG2'));
    window.scrollTo(0, 0);
  }

  /* ---------------- codes ---------------- */
  function testLink(code) { return new URL('index.html?code=' + encodeURIComponent(code), location.href).href; }

  function renderCodes(created) {
    $('#view').innerHTML = `
      <div class="card stack">
        <h3>Create test links</h3>
        <p class="muted small">Each person gets their own code. A code works once: after the candidate submits, it closes.</p>
        <div class="grid2">
          <label class="field"><span>Paper</span><select id="cp">${A.papers.map(p => `<option value="${p.id}">${esc(paperName(p.id))} (${p.minutes} min)</option>`).join('')}</select></label>
          <div></div>
        </div>
        <label class="field"><span>People: one per line, "Name, email" (email optional)</span>
          <textarea id="cpeople" style="min-height:110px" placeholder="Ali Raza, ali@example.com&#10;Sana Khan"></textarea></label>
        <div class="row"><button class="btn primary" id="create">Create links</button><span class="small muted">Leave the box empty to make one blank code.</span></div>
        ${created ? `<div class="alert ok">Created ${created.length} link${created.length > 1 ? 's' : ''}. Copy and send them to each person.</div>
          <div class="tablewrap" style="max-height:none"><table class="data"><thead><tr><th>Name</th><th>Code</th><th>Link</th><th></th></tr></thead><tbody>
          ${created.map(c => `<tr><td>${esc(c.name || '–')}</td><td class="mono">${esc(c.code)}</td><td class="small">${esc(testLink(c.code))}</td>
            <td><button class="btn sm" data-copy="${esc(testLink(c.code))}">Copy link</button></td></tr>`).join('')}</tbody></table></div>
          <button class="btn sm" id="copyAll">Copy all as text</button>` : ''}
      </div>
      <div class="card">
        <h3>All codes</h3>
        ${A.codes.length ? `<div class="tablewrap"><table class="data"><thead><tr><th>Code</th><th>Name</th><th>Paper</th><th>Status</th><th>Created</th><th>Started</th><th></th></tr></thead><tbody>
          ${A.codes.map(c => `<tr><td class="mono">${esc(c.code)}</td><td>${esc(c.name || '–')}<div class="small muted">${esc(c.email || '')}</div></td>
            <td>${esc(paperName(c.paper))}</td><td>${codeBadge(c.status)}</td>
            <td class="small">${fmtDate(c.createdAt)}</td><td class="small">${fmtDate(c.startedAt)}</td>
            <td><div class="row" style="gap:.35rem;flex-wrap:nowrap">
              <button class="btn sm" data-copy="${esc(testLink(c.code))}">Copy link</button>
              ${c.status !== 'not started' ? `<button class="btn sm" data-reset="${esc(c.code)}" title="Let this person take the test again; the old attempt is kept">Allow retake</button>` : ''}
              ${c.status === 'not started' ? `<button class="btn sm ghost" data-del="${esc(c.code)}">Delete</button>` : ''}
            </div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No codes yet.</p>'}
      </div>`;
    $('#create').onclick = async () => {
      const people = $('#cpeople').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [name, email] = l.split(',').map(x => (x || '').trim()); return { name, email };
      });
      const b = $('#create'); b.disabled = true; b.textContent = 'Creating…';
      try { const r = await call('admin.createCodes', { paper: $('#cp').value, people }); await loadCodes(); renderCodes(r.created); }
      catch (e) { alert(e.message); b.disabled = false; b.textContent = 'Create links'; }
    };
    $all('[data-copy]').forEach(b => b.onclick = () => copy(b.dataset.copy, b));
    $('#copyAll') && ($('#copyAll').onclick = () => copy(created.map(c => `${c.name || c.code}: ${testLink(c.code)}`).join('\n'), $('#copyAll')));
    $all('[data-reset]').forEach(b => b.onclick = async () => {
      if (!confirm('Allow ' + b.dataset.reset + ' to take the test again? Their earlier attempt is kept in the Sheet as an old attempt.')) return;
      await call('admin.resetCode', { code: b.dataset.reset }); await Promise.all([loadCodes(), loadSubs()]); renderCodes();
    });
    $all('[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Delete code ' + b.dataset.del + '? This only works for codes that were never used.')) return;
      await call('admin.deleteCode', { code: b.dataset.del }); await loadCodes(); renderCodes();
    });
  }
  function copy(text, btn) {
    navigator.clipboard.writeText(text).then(() => { const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = t, 1200); });
  }

  if (A.pw) boot().catch(e => { sessionStorage.removeItem('afflix_pw'); A.pw = ''; screenLogin(e.message); });
  else screenLogin();
})();
