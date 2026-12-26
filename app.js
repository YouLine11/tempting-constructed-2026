const $ = (sel, root = document) => root.querySelector(sel);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x) => Math.round((Number(x) || 0) * 100) + '%';
const clampPct = (x) => Math.max(0, Math.min(100, Math.round((Number(x) || 0) * 100)));

let view = 'home';
let code = '';
let participantId = null;
let state = null;
let info = null;
let error = null;
let studentStage = 'write';
let projector = false;
let pollTimer = null;
let lastSignature = '';
let toastTimer = null;
let teacherToken = '';
let participantToken = '';

function ensureToast() {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast'; el.className = 'toast';
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-atomic', 'true');
    $('#main').prepend(el);
  }
  return el;
}
function toast(message) {
  const el = ensureToast();
  // Student-flow messages live inside the active stage, in normal flow: they push content down and can never cover a vote card, exit-ticket option or button.
  const host = (!$('#joinView').hidden && $('#studentStageBody')) || $('#main');
  if (el.parentElement !== host || host.firstElementChild !== el) host.prepend(el);
  el.textContent = message;
  el.classList.remove('is-visible');
  void el.offsetWidth;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
  const rect = el.getBoundingClientRect();
  if (host !== $('#main') && (rect.top < 0 || rect.bottom > window.innerHeight)) el.scrollIntoView({ block: 'nearest' });
}

async function api(path, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  if (teacherToken) init.headers['x-teacher-token'] = teacherToken;
  if (participantToken) init.headers['x-participant-token'] = participantToken;
  if (options.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(options.body); }
  let res;
  try { res = await fetch(path, init); } catch { throw new Error('The server is not reachable. Check your connection and try again.'); }
  let data = null; try { data = await res.json(); } catch { /* non-JSON error */ }
  if (!res.ok) {
    const err = new Error(data?.error?.message || ('Request failed (' + res.status + ')'));
    err.code = data?.error?.code; err.status = res.status; throw err;
  }
  return data;
}

function joinUrl() { return location.origin + '/?view=join&code=' + encodeURIComponent(code); }
function getStoredPid(c) { try { return localStorage.getItem('tempting:pid:' + c); } catch { return null; } }
function setStoredPid(c, pid) { try { if (pid) localStorage.setItem('tempting:pid:' + c, pid); else localStorage.removeItem('tempting:pid:' + c); } catch { /* ignore */ } }
function getLocal(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }
function setLocal(key, value) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* ignore */ } }

function go(nextView, nextCode = '', nextStage = '') {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('view', nextView);
  if (nextCode) url.searchParams.set('code', nextCode);
  if (nextStage) url.searchParams.set('stage', nextStage);
  history.pushState({}, '', url);
  route();
}

function showOnly(id) {
  for (const v of ['homeView', 'teacherView', 'joinView']) { const el = $('#' + v); if (el) el.hidden = v !== id; }
  const toastEl = $('#toast');
  if (toastEl && id !== 'joinView') $('#main').prepend(toastEl);
  document.querySelectorAll('[data-nav]').forEach((a) => { if (a.dataset.nav === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

function route() {
  clearTimeout(pollTimer); pollTimer = null;
  const p = new URLSearchParams(location.search);
  view = ['home', 'teacher', 'join'].includes(p.get('view')) ? p.get('view') : 'home';
  code = (p.get('code') || '').toUpperCase().trim();
  state = null; info = null; error = null; projector = false; lastSignature = ''; teacherToken = ''; participantToken = '';
  if (view === 'home') { showOnly('homeView'); window.scrollTo(0, 0); return; }
  if (view === 'teacher') { teacherToken = code ? getLocal('tempting:teacher:' + code) : ''; loadTeacher(); return; }
  participantId = code ? getStoredPid(code) : null;
  participantToken = code ? getLocal('tempting:ptoken:' + code) : '';
  if (!participantToken) participantId = null;
  studentStage = p.get('stage') || 'auto';
  loadJoin();
}
window.addEventListener('popstate', route);

/* ---------- Teacher ---------- */

async function loadTeacher() {
  showOnly('teacherView');
  if (!code) { state = null; renderTeacherSetup(); return; }
  try { state = await api('/api/sessions/' + code + '/state?role=teacher'); error = null; lastSignature = JSON.stringify(state); renderTeacher(); scheduleTeacherPoll(); }
  catch (err) { state = null; error = err.message; renderTeacherSetup(error); }
  window.scrollTo(0, 0);
}

function scheduleTeacherPoll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    if (view !== 'teacher' || !code) return;
    try {
      const fresh = await api('/api/sessions/' + code + '/state?role=teacher');
      const sig = JSON.stringify(fresh);
      if (sig !== lastSignature) { state = fresh; lastSignature = sig; renderTeacher(); }
    } catch (err) { /* keep the last good board */ }
    scheduleTeacherPoll();
  }, 1600);
}

function renderTeacherSetup(message = '') {
  const root = $('#teacherView');
  root.classList.remove('projector');
  root.innerHTML = `
    <div class="panel setup-panel">
      <p class="eyebrow">Teacher board</p>
      <h1>Open a live session.</h1>
      <p class="lede">Students join on their own devices with a nickname. They write two tempting traps, vote on the class’s traps, and later take a short exit ticket. This board updates while you watch.</p>
      ${message ? `<div class="alert alert-error">${esc(message)}</div>` : ''}
      <div class="setup-actions">
        <button type="button" class="btn btn-primary" data-action="new-session">Start a live session</button>
        <button type="button" class="btn btn-ghost" data-action="demo-session">Load the simulated demo class</button>
      </div>
      <div class="setup-note"><strong>No accounts.</strong> Nicknames only. The server keeps this session in memory and never sends student data anywhere. The demo class is simulated and labelled.</div>
    </div>`;
}

function authoringAdvantageHtml() {
  const a = state.authoringAdvantage;
  if (!a || a.authored.n < 8 || a.other.n < 8) return '';
  const deltaPct = Math.round(a.delta * 100);
  const simulated = state.isDemo;
  const deltaText = (deltaPct >= 0 ? '+' : '') + deltaPct + ' pp';
  const kicker = simulated ? 'Simulated demo result — not evidence' : 'Descriptive result · exit ticket';
  const explanation = simulated
    ? `The ${pct(a.authored.rate)} vs ${pct(a.other.rate)} (${deltaText}) numbers below are generated by the seeded demo of 12 simulated students — not classroom data. The panel shows how the calculation works; it is not evidence that authoring causes learning, and students were not randomly assigned to concepts.`
    : 'A first look at the “authoring advantage”. It is a descriptive association, not proof that authoring caused the difference; students were not randomly assigned to concepts in this prototype. This is live classroom data and may be noisy.';
  return `
    <section class="advantage${simulated ? ' advantage-simulated' : ''}"${simulated ? ' aria-label="Simulated demo result — not evidence"' : ''}>
      <div>
        <p class="eyebrow">${kicker}</p>
        <h2>Authored vs other concepts</h2>
        <p class="fineprint">${explanation}</p>
      </div>
      <div class="advantage-numbers">
        ${simulated ? '<div class="sim-flag"><strong>Simulated demo result — not evidence</strong><span>Generated by the seeded demo, not classroom data. Not a learning result.</span></div>' : ''}
        <div><span class="adv-label">Authored concepts</span><strong>${pct(a.authored.rate)}</strong><span class="adv-foot">${a.authored.correct} of ${a.authored.n} exit answers correct</span></div>
        <div><span class="adv-label">Other concepts</span><strong>${pct(a.other.rate)}</strong><span class="adv-foot">${a.other.correct} of ${a.other.n} exit answers correct</span></div>
        <div class="adv-delta"><span class="adv-label">Difference</span><strong>${deltaPct >= 0 ? '+' : ''}${deltaPct} pp</strong><span class="adv-foot">authored minus other</span></div>
      </div>
    </section>`;
}

function participantsHtml() {
  if (!state.participants.length) return '';
  return `
    <section class="card participants-card">
      <div class="card-head"><div><p class="eyebrow">Class roster</p><h2>Who has done what</h2></div><span class="muted">Nicknames only · no accounts</span></div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Nickname</th><th>Traps written</th><th>Votes cast</th><th>Exit ticket</th></tr></thead><tbody>
        ${state.participants.map((p) => `<tr><td><strong class="participant-name">${esc(p.nickname)}</strong>${p.demo ? ' <span class="demo-tag">demo</span>' : ''}</td><td>${p.authoredConceptIds.length} of 2</td><td>${p.votesCast} of ${state.concepts.length}</td><td>${p.transferAnswered ? p.transferCorrect + ' of ' + p.transferAnswered + ' correct' : '<span class="muted">Not yet</span>'}</td></tr>`).join('')}
      </tbody></table></div>
    </section>`;
}

function verdictTrapHtml(c) {
  if (!c.topVotes) return '<p class="muted no-trap-yet">No votes yet. Share the join link and let the class vote.</p>';
  if (c.isTie) {
    return `<div class="tie-box"><span class="trap-label">Top tie · ${c.tieCount} traps at ${c.topVotes} of ${c.totalVotes} votes (${pct(c.topShare)})</span><p class="tie-note">No single class trap. The class is split — use these as a discussion set, not a consensus.</p><div class="tie-list">${c.topTwo.map((t) => `<div class="tie-item"><p class="trap-answer">${esc(t.wrongAnswer)}</p><p class="trap-reason">${esc(t.reason)}</p><p class="author-line"><span class="author-name">${esc(t.authorName)}</span></p></div>`).join('')}</div></div>`;
  }
  const t = c.topTrap; const runner = c.topTwo[1];
  return `<div class="trap-quote"><span class="trap-label">Most-voted trap${c.topShare < 0.5 ? ' · plurality' : ''}</span><p class="trap-answer">${esc(t.wrongAnswer)}</p><p class="trap-reason">${esc(t.reason)}</p>${t.counterexample ? `<p class="trap-check"><strong>Check:</strong> ${esc(t.counterexample)}</p>` : ''}</div><div class="vote-line"><div class="bar"><i style="width:${clampPct(c.topShare)}%"></i></div><span>${t.votes} of ${c.totalVotes} votes · ${pct(c.topShare)}</span></div>${c.topShare < 0.5 ? '<p class="plurality-note">Less than half of voters chose this trap. Treat it as the most tempting idea, not a class consensus.</p>' : ''}${runner ? `<p class="runner-up"><strong>Runner-up:</strong> ${esc(runner.wrongAnswer)} (${runner.votes} vote${runner.votes === 1 ? '' : 's'})</p>` : ''}<p class="author-line"><span class="author-name">Written by ${esc(t.authorName)}</span><span class="projector-only">Trap author hidden in projector mode</span></p>`;
}

function renderTeacher() {
  const root = $('#teacherView');
  if (!state) { renderTeacherSetup(error || ''); return; }
  root.classList.toggle('projector', projector);
  const join = joinUrl();
  const hasData = state.stats.participants > 0;
  const verdicts = state.concepts.map((c, index) => `
    <article class="verdict-card${c.topVotes ? '' : ' is-empty'}">
      <div class="verdict-kicker"><span class="verdict-num">${String(index + 1).padStart(2, '0')}</span><span>${esc(c.name)}</span></div>
      ${verdictTrapHtml(c)}
      <div class="key-line"><span>Correct answer</span>${esc(c.correctAnswer)}</div>
      <div class="key-line"><span>Expert misconception</span>${esc(c.expertMisconception)}</div>
      <div class="move"><span>10-minute next move</span><p>${esc(c.teacherMove)}</p></div>
      ${c.transfer.answered ? `<div class="transfer-mini"><span>Exit ticket · ${c.transfer.correct} of ${c.transfer.answered} escaped</span><div class="bar bar-green"><i style="width:${clampPct(c.transfer.escapedRate)}%"></i></div></div>` : '<p class="fineprint">Exit ticket: not answered yet.</p>'}
    </article>`).join('');

  const allTraps = state.concepts.map((c) => `
    <details class="traps-detail">
      <summary><span>${esc(c.name)}</span><span>${c.traps.length} trap${c.traps.length === 1 ? '' : 's'} · ${c.totalVotes} vote${c.totalVotes === 1 ? '' : 's'}</span></summary>
      ${c.traps.length ? `<div class="trap-list">${c.traps.map((t) => `
        <div class="trap-row">
          <div class="trap-row-main"><p class="trap-row-answer">${esc(t.wrongAnswer)}</p><p class="trap-row-reason">${esc(t.reason)}</p>${t.counterexample ? `<p class="trap-row-check"><strong>Check:</strong> ${esc(t.counterexample)}</p>` : ''}</div>
          <div class="trap-row-meta"><strong>${t.votes} vote${t.votes === 1 ? '' : 's'}</strong><span>${pct(t.voteShare)}</span><span class="author-name">${esc(t.authorName)}</span></div>
        </div>`).join('')}</div>` : '<p class="muted">No traps yet.</p>'}
    </details>`).join('');

  root.innerHTML = `
    <div class="board-head">
      <div>
        <p class="eyebrow">Live teacher board</p>
        <h1>What would fool this class?</h1>
        <p class="lede">Every trap below was written by a student. The votes tell you which wrong idea the class finds most tempting — and the exit ticket tells you who escaped it.</p>
      </div>
      <div class="board-tools">
        <button type="button" class="btn btn-primary" data-action="new-session">New live session</button>
        <button type="button" class="btn btn-ghost" data-action="copy-link">Copy join link</button>
        <label class="switch"><input type="checkbox" data-action="projector" ${projector ? 'checked' : ''}><span>Projector mode</span></label>
        <button type="button" class="btn btn-ghost" data-action="export-json">Export JSON</button>
        <button type="button" class="btn btn-ghost" data-action="export-csv" ${hasData ? '' : 'disabled'}>Export CSV</button>
      </div>
    </div>
    <div class="join-strip">
      <div class="join-code"><span>Session code</span><strong>${esc(code)}</strong></div>
      <div class="join-link"><span>Students open</span><code>${esc(join)}</code></div>
      <button type="button" class="btn btn-small" data-action="copy-link">Copy</button>
    </div>
    ${state.isDemo ? '<div class="notice"><strong>Simulated demo class.</strong> These 12 simulated students, 24 traps, 72 votes and 72 exit-ticket answers are generated to show the full loop. They are not real classroom data. Start a new live session to collect real responses.</div>' : ''}
    ${!hasData ? `
      <div class="empty-state">
        <p class="eyebrow">Waiting for the class</p>
        <h2>Share the code and watch the board fill.</h2>
        <p>Students open <strong>${esc(join)}</strong>, enter a nickname, and write two tempting traps. No app, account, or email needed.</p>
        <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="copy-link">Copy join link</button><button type="button" class="btn btn-ghost" data-action="demo-session">Load demo class instead</button></div>
      </div>` : `
      <section class="stat-grid" aria-label="Session summary">
        <div class="stat-card"><span class="stat-label">Participants</span><span class="stat-num">${state.stats.participants}</span><span class="stat-foot">nicknames only</span></div>
        <div class="stat-card stat-red"><span class="stat-label">Traps written</span><span class="stat-num">${state.stats.traps}</span><span class="stat-foot">wrong answers + tempting reasons</span></div>
        <div class="stat-card stat-amber"><span class="stat-label">Peer votes</span><span class="stat-num">${state.stats.votes}</span><span class="stat-foot">one per student per concept</span></div>
        <div class="stat-card stat-green"><span class="stat-label">Exit-ticket answers</span><span class="stat-num">${state.stats.transferAnswers}</span><span class="stat-foot">six new items, one per concept</span></div>
      </section>
      ${authoringAdvantageHtml()}
      <section class="verdict-section">
        <div class="section-head"><div><p class="eyebrow">Teacher verdict</p><h2>Six concepts. Most-voted traps and ties.</h2></div><span class="muted">A top trap with 25% of votes is a plurality, not a consensus. Ties are shown as ties.</span></div>
        <div class="verdict-grid">${verdicts}</div>
      </section>
      <section class="all-traps">
        <div class="section-head"><div><p class="eyebrow">Every trap</p><h2>All student thinking, not just the winners</h2></div><span class="muted">Open a concept to see every authored trap.</span></div>
        ${allTraps}
      </section>
      ${participantsHtml()}
      <section class="legend">
        <h2>What the numbers mean</h2>
        <div class="legend-grid">
          <div><span class="legend-dot red"></span><strong>Vote share</strong><p>Share of votes cast in that concept that picked this trap. High share means the class finds the wrong idea tempting.</p></div>
          <div><span class="legend-dot green"></span><strong>Escaped</strong><p>The student answered a new exit-ticket item for the same concept correctly. It is scored automatically, not by an LLM.</p></div>
          <div><span class="legend-dot amber"></span><strong>Authoring advantage</strong><p>Descriptive gap between exit-ticket accuracy on concepts a student authored and concepts they did not. Not causal.${state.isDemo ? ' The panel above is a simulated demo result, not evidence.' : ''}</p></div>
        </div>
      </section>
      <p class="fineprint">Data stays in this server’s memory for this session. Export before you close the server. Tempting is a classroom prototype, not a validated assessment.</p>
    `}`;
}

function teacherExportCsv() {
  if (!state) return;
  const rows = [['concept', 'question', 'trap_id', 'wrong_answer', 'tempting_reason', 'counterexample', 'author', 'votes', 'vote_share', 'correct_answer', 'expert_misconception']];
  for (const c of state.concepts) for (const t of c.traps) rows.push([c.name, c.question, t.id, t.wrongAnswer, t.reason, t.counterexample || '', t.authorName, t.votes, t.voteShare, c.correctAnswer, c.expertMisconception]);
  const csv = rows.map((row) => row.map((v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  download('tempting-board-' + code + '.csv', csv, 'text/csv;charset=utf-8');
}
function teacherExportJson() {
  if (!state) return;
  download('tempting-board-' + code + '.json', JSON.stringify({ exportedAt: new Date().toISOString(), board: state }, null, 2), 'application/json');
}
function download(filename, content, type) {
  const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copyJoinLink() {
  if (!code) return;
  const text = joinUrl();
  try { await navigator.clipboard.writeText(text); toast('Join link copied.'); }
  catch { const input = document.createElement('input'); input.value = text; document.body.appendChild(input); input.select(); try { document.execCommand('copy'); toast('Join link copied.'); } catch { toast('Copy failed. Select the link above.'); } input.remove(); }
}
async function createSession(kind) {
  try { const data = await api('/api/sessions' + (kind === 'demo' ? '/demo' : ''), { method: 'POST', body: {} }); teacherToken = data.teacherToken; setLocal('tempting:teacher:' + data.code, teacherToken); studentStage = 'write'; go('teacher', data.code); }
  catch (err) { toast(err.message); }
}

/* ---------- Join / student ---------- */

async function loadJoin() {
  showOnly('joinView');
  const root = $('#joinView');
  if (!code) { renderCodeForm(); return; }
  if (participantId) {
    try { state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId)); error = null; setStoredPid(code, participantId); if (studentStage === 'auto') studentStage = defaultStudentStage(); renderStudent(); return; }
    catch (err) { if (err.status === 404 || err.status === 403) { setStoredPid(code, null); setLocal('tempting:ptoken:' + code, ''); participantId = null; participantToken = ''; } else { error = err.message; } }
  }
  try {
    info = await api('/api/sessions/' + code + '/info'); error = null; state = null;
    if (info.isDemo) { renderJoinForm(true); return; }
    renderJoinForm(false);
  } catch (err) { error = err.message; info = null; root.innerHTML = joinErrorHtml(); }
}

function defaultStudentStage() {
  const p = state.progress;
  if (p.authored < state.me.assigned.length) return 'write';
  if (p.transferAnswered > 0) return 'transfer';
  if (p.voted >= state.concepts.length) return 'transfer';
  return 'vote';
}

function joinErrorHtml() {
  return `<div class="panel"><p class="eyebrow">Join a session</p><h1>That code did not work.</h1><p class="lede">${esc(error || 'Check the code on the teacher’s board and try again.')}</p><button type="button" class="btn btn-primary" data-action="change-code">Try another code</button></div>`;
}

function renderCodeForm() {
  $('#joinView').innerHTML = `
    <div class="panel join-panel">
      <p class="eyebrow">Student · join</p>
      <h1>Enter the session code.</h1>
      <p class="lede">Your teacher’s board shows a six-character code. No account, email, or app needed — just a nickname.</p>
      <form id="codeForm" class="code-form">
        <label for="codeInput">Session code</label>
        <div class="form-row"><input id="codeInput" name="code" type="text" maxlength="6" placeholder="e.g. K7M2QX" autocomplete="off" autocapitalize="characters" required><button class="btn btn-primary" type="submit">Continue</button></div>
      </form>
    </div>`;
}
function renderJoinForm(isDemo) {
  const codeUpper = esc(code);
  $('#joinView').innerHTML = `
    <div class="panel join-panel">
      <p class="eyebrow">Student · join session ${codeUpper}</p>
      <h1>${isDemo ? 'This is the demo class.' : 'Pick a nickname. Write a trap.'}</h1>
      <p class="lede">${isDemo ? 'The demo class is read-only so everyone sees the same example. Start a live session on the teacher board to write and vote.' : 'You will get two concepts. For each one, write the wrong answer a classmate might pick and the flawed rule that makes it tempting. Then vote on your class’s traps.'}</p>
      ${isDemo ? '<div class="alert alert-info">Demo class is read-only.</div><div class="setup-actions"><button type="button" class="btn btn-primary" data-action="change-code">Enter a live code</button></div>' : `
      <form id="joinForm" class="code-form">
        <label for="nicknameInput">Nickname (shown only to your teacher; hidden on the projector)</label>
        <div class="form-row"><input id="nicknameInput" name="nickname" type="text" maxlength="24" placeholder="e.g. Maya R." autocomplete="off" required><button class="btn btn-primary" type="submit">Join session</button></div>
        <p class="fineprint">No account. Your nickname and responses are kept for this session only. A local copy keeps them on this computer; this hosted demo keeps them on the server.</p>
      </form>`}
    </div>`;
}

function studentTabs() {
  const p = state.progress;
  const tabs = [
    { id: 'write', label: '1 · Write', note: p.authored + '/2' },
    { id: 'vote', label: '2 · Vote', note: p.voted + '/6' },
    { id: 'transfer', label: '3 · Exit ticket', note: p.transferAnswered + '/6' }
  ];
  return '<nav class="student-tabs" aria-label="Student steps">' + tabs.map((t) => `<button type="button" class="student-tab${studentStage === t.id ? ' is-active' : ''}" data-action="stage" data-stage="${t.id}"><span>${t.label}</span><small>${t.note}</small></button>`).join('') + '</nav>';
}

function renderStudent() {
  const root = $('#joinView');
  const toastEl = ensureToast();
  const p = state.progress;
  const isComplete = p.authored >= state.me.assigned.length && p.voted >= state.concepts.length && p.transferAnswered >= state.concepts.length;
  root.innerHTML = `
    <div class="student-head">
      <div><p class="eyebrow">Session ${esc(code)} · student</p><h1>Welcome, ${esc(state.me.nickname)}.</h1></div>
      <div class="student-head-actions"><button type="button" class="btn btn-ghost btn-small" data-action="refresh-student">Refresh board</button></div>
    </div>
    ${studentTabs()}
    <div id="studentStageBody">${studentStage === 'write' ? writeStageHtml() : studentStage === 'vote' ? voteStageHtml() : transferStageHtml()}</div>
    ${isComplete ? '<p class="done-note">You finished all three steps. You can close this tab — your teacher has your responses.</p>' : ''}
    <p class="fineprint">Tempting is a classroom prototype. Your nickname is visible only on the teacher board and is hidden in projector mode.</p>`;
  const stageBody = $('#studentStageBody');
  if (stageBody) stageBody.prepend(toastEl);
}

function writeStageHtml() {
  const assigned = state.me.assigned;
  const cards = assigned.map((cid, i) => {
    const c = state.concepts.find((x) => x.id === cid);
    const mine = c.traps.find((t) => t.mine);
    if (mine) {
      return `<article class="author-card is-pinned">
        <div class="author-kicker"><span>Concept ${i + 1} · pinned</span><span>${esc(c.name)}</span></div>
        <h2>${esc(c.question)}</h2>
        <div class="pinned-trap"><span class="trap-label">Your tempting trap</span><p class="trap-answer">${esc(mine.wrongAnswer)}</p><p class="trap-reason">${esc(mine.reason)}</p>${mine.counterexample ? `<p class="trap-check"><strong>Check:</strong> ${esc(mine.counterexample)}</p>` : ''}</div>
        <p class="fineprint">Pinned. It locks after the first classmate vote.</p>
      </article>`;
    }
    return `<article class="author-card">
      <div class="author-kicker"><span>Concept ${i + 1} of 2</span><span>${esc(c.name)}</span></div>
      <h2>${esc(c.question)}</h2>
      <p class="correct-hint">Correct answer: <strong>${esc(c.correctAnswer)}</strong>. Do not write it — write the answer that would tempt a classmate.</p>
      <form class="trap-form" data-concept="${esc(c.id)}">
        <label for="wrong-${esc(c.id)}">Tempting wrong answer</label>
        <input id="wrong-${esc(c.id)}" name="wrongAnswer" type="text" maxlength="80" placeholder="The wrong answer a classmate might pick" required>
        <label for="reason-${esc(c.id)}">Why is it tempting? Name the flawed rule.</label>
        <textarea id="reason-${esc(c.id)}" name="reason" maxlength="280" rows="3" placeholder="Because it feels right to..." required></textarea>
        <label for="check-${esc(c.id)}">Optional: a quick check that would expose it</label>
        <input id="check-${esc(c.id)}" name="counterexample" type="text" maxlength="200" placeholder="e.g. Test with x = 2...">
        <button type="submit" class="btn btn-primary">Pin this trap</button>
      </form>
    </article>`;
  }).join('');
  return `<div class="stage-intro"><p class="eyebrow">Step 1 · be wrong on purpose</p><p>You are assigned two concepts. Write one trap for each: a plausible wrong answer and the flawed rule that makes it feel right. Your name stays off the trap card.</p></div>${cards}`;
}

function voteStageHtml() {
  const concepts = state.concepts.map((c) => {
    const myVote = state.me.myVotes[c.id] || null;
    const otherTraps = c.traps.filter((t) => !t.mine).length;
    const cards = c.traps.map((t) => {
      const voted = myVote === t.id;
      const countText = t.votes === null ? '<span class="vote-count muted">Counts hidden until you vote</span>' : `<span class="vote-count">${t.votes} vote${t.votes === 1 ? '' : 's'}</span>`;
      let footer;
      if (t.mine) footer = '<span class="badge-mine">Your trap</span>' + countText;
      else footer = `<button type="button" class="btn btn-small${voted ? ' btn-voted' : ''}" data-action="vote" data-concept="${esc(c.id)}" data-trap="${esc(t.id)}" ${myVote ? 'disabled' : ''}>${voted ? 'Your vote ✓' : myVote ? 'Voted for another trap' : 'This would fool most'}</button>` + countText;
      return `<article class="vote-card${voted ? ' is-voted' : ''}${t.mine ? ' is-mine' : ''}">
        <p class="trap-answer">${esc(t.wrongAnswer)}</p>
        <p class="trap-reason">${esc(t.reason)}</p>
        ${t.counterexample ? `<p class="trap-check"><strong>Check:</strong> ${esc(t.counterexample)}</p>` : ''}
        <div class="vote-footer">${footer}</div>
      </article>`;
    }).join('');
    const note = !c.traps.length ? '<p class="muted">No traps for this concept yet.</p>' : (!otherTraps && !myVote && c.traps.some((t) => t.mine) ? '<p class="fineprint">Waiting for a classmate to author another trap for this concept.</p>' : '');
    return `<section class="vote-concept"><div class="vote-concept-head"><div><p class="eyebrow">${esc(c.name)}</p><h2>${esc(c.question)}</h2></div>${myVote ? '<span class="voted-chip">Voted</span>' : ''}</div><div class="vote-grid">${cards || '<p class="muted">No traps yet.</p>'}</div>${note}</section>`;
  }).join('');
  return `<div class="stage-intro"><p class="eyebrow">Step 2 · vote on your class’s traps</p><p>One vote per concept, locked once cast. Do not vote for your own trap. Vote counts stay hidden until you have voted on that concept, so early votes do not sway you.</p></div>${concepts}${state.progress.voted >= state.concepts.length ? '<div class="vote-done"><strong>All six votes are in.</strong><button type="button" class="btn btn-primary" data-action="stage" data-stage="transfer">Go to the exit ticket <span aria-hidden="true">→</span></button></div>' : ''}`;
}

function transferStageHtml() {
  const answered = state.progress.transferAnswered;
  if (answered >= state.concepts.length) {
    return `<div class="panel done-panel"><p class="eyebrow">Step 3 · exit ticket complete</p><h1>Your exit ticket is in.</h1><p class="lede">You answered all six exit-ticket questions. Your teacher sees the class picture; this is not a grade, and the answer key stays with the teacher for now.</p></div>`;
  }
  const fields = state.concepts.map((c) => `<fieldset class="transfer-item"><legend><span>${esc(c.name)}</span>${esc(c.transfer.prompt)}</legend>${c.transfer.choices.map((ch) => `<label class="transfer-choice"><input type="radio" name="choice-${esc(c.id)}" value="${esc(ch.id)}" ${state.me.myTransfer[c.id] === ch.id ? 'checked' : ''}><span>${esc(ch.text)}</span></label>`).join('')}</fieldset>`).join('');
  return `<div class="stage-intro"><p class="eyebrow">Step 3 · exit ticket</p><p>Six new questions, one per concept — not the questions your class wrote traps for. Answer on your own. Your teacher sees the class picture.</p></div>
    <form id="transferForm" class="transfer-form"><input type="hidden" name="answered" value="${answered}">${fields}<button type="submit" class="btn btn-primary">Submit exit ticket</button></form>`;
}

/* ---------- Global events ---------- */

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'new-session') { await createSession('live'); return; }
  if (action === 'demo-session') { await createSession('demo'); return; }
  if (action === 'copy-link') { await copyJoinLink(); return; }
  if (action === 'export-csv') { teacherExportCsv(); return; }
  if (action === 'export-json') { teacherExportJson(); return; }
  if (action === 'change-code') { code = ''; participantId = null; state = null; info = null; studentStage = 'write'; renderCodeForm(); return; }
  if (action === 'stage') { studentStage = target.dataset.stage || 'write'; renderStudent(); window.scrollTo({ top: 0, behavior: 'auto' }); return; }
  if (action === 'refresh-student') { await refreshStudent(); toast('Board refreshed.'); return; }
  if (action === 'vote') { await submitVote(target.dataset.concept, target.dataset.trap); return; }
});

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-action="projector"]')) { projector = event.target.checked; renderTeacher(); }
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id === 'codeForm') { event.preventDefault(); const value = String(new FormData(form).get('code') || '').trim().toUpperCase(); if (value.length !== 6) { toast('Enter the six-character code.'); return; } studentStage = 'write'; go('join', value); return; }
  if (form.id === 'joinForm') {
    event.preventDefault(); const nickname = String(new FormData(form).get('nickname') || '').trim();
    if (nickname.length < 2) { toast('Use a nickname with at least 2 characters.'); return; }
    const btn = form.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
    try { const data = await api('/api/sessions/' + code + '/join', { method: 'POST', body: { nickname } }); participantId = data.participantId; participantToken = data.participantToken; setStoredPid(code, participantId); setLocal('tempting:ptoken:' + code, participantToken); studentStage = 'write'; state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId)); renderStudent(); toast('You are in. Write your first trap.'); }
    catch (err) { toast(err.message); if (btn) btn.disabled = false; }
    return;
  }
  if (form.matches('.trap-form')) {
    event.preventDefault(); const conceptId = form.dataset.concept; const fd = new FormData(form);
    const payload = { participantId, conceptId, wrongAnswer: String(fd.get('wrongAnswer') || ''), reason: String(fd.get('reason') || ''), counterexample: String(fd.get('counterexample') || '') };
    const btn = form.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
    try {
      await api('/api/sessions/' + code + '/author', { method: 'POST', body: payload });
      state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId));
      if (state.progress.authored >= state.me.assigned.length && studentStage === 'write') { studentStage = 'vote'; toast('Both traps pinned. Now vote on your class’s traps.'); } else { toast('Trap pinned.'); }
      renderStudent();
    } catch (err) { toast(err.message); if (btn) btn.disabled = false; }
    return;
  }
  if (form.id === 'transferForm') {
    event.preventDefault(); const fd = new FormData(form); const answers = [];
    for (const c of state.concepts) { const choice = String(fd.get('choice-' + c.id) || ''); if (!choice) { toast('Answer all six exit-ticket questions before submitting.'); return; } answers.push({ conceptId: c.id, itemId: c.id + '-transfer', choiceId: choice }); }
    const btn = form.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
    try {
      const already = new Set(Object.keys(state?.me?.myTransfer || {}));
      for (const answer of answers) {
        if (already.has(answer.itemId)) continue;
        try { await api('/api/sessions/' + code + '/transfer', { method: 'POST', body: { participantId, itemId: answer.itemId, choiceId: answer.choiceId } }); }
        catch (err) { if (err.status !== 409) throw err; }
      }
      state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId));
      if (state.progress && state.progress.transferAnswered >= state.concepts.length) { toast('Exit ticket submitted.'); renderStudent(); window.scrollTo({ top: 0, behavior: 'auto' }); }
      else { toast('Some answers did not send. Press Submit again.'); if (btn) btn.disabled = false; }
    } catch (err) { toast(err.message); if (btn) btn.disabled = false; }
  }
});

async function submitVote(conceptId, trapId) {
  if (!participantId) return;
  try {
    await api('/api/sessions/' + code + '/vote', { method: 'POST', body: { participantId, conceptId, trapId } });
    state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId));
    renderStudent();
  } catch (err) { toast(err.message); }
}
async function refreshStudent() {
  if (!participantId) return;
  try { state = await api('/api/sessions/' + code + '/state?participant=' + encodeURIComponent(participantId)); renderStudent(); } catch (err) { toast(err.message); }
}

route();
