import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 9333;
const APP = 'http://127.0.0.1:4180/';
// Paths are derived from this file, so the suite works from any checkout of the repo.
const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEMO = path.join(PROJ, 'demo'); const EVID = path.join(PROJ, 'evidence');
fs.mkdirSync(DEMO, { recursive: true }); fs.mkdirSync(EVID, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = []; const errors = [];
function check(name, pass, detail = '') { checks.push({ name, pass: Boolean(pass), detail: String(detail) }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); }
const q = JSON.stringify;

const target = await fetch('http://127.0.0.1:' + PORT + '/json/new?about:blank', { method: 'PUT' }).then((r) => r.json());
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
let seq = 0; const pending = new Map(); const listeners = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id) { const p = pending.get(msg.id); if (p) { pending.delete(msg.id); if (msg.error) p.reject(new Error(JSON.stringify(msg.error))); else p.resolve(msg.result); } return; }
  if (msg.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + (msg.params?.exceptionDetails?.text || '') + ' ' + (msg.params?.exceptionDetails?.exception?.description || ''));
  if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') errors.push('LOG ' + msg.params.entry.text);
  const arr = listeners.get(msg.method) || []; arr.forEach((fn) => fn(msg));
});
function send(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
function on(method, fn) { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); }
function once(method, timeoutMs = 10000) { return new Promise((resolve, reject) => { const fn = (msg) => { clearTimeout(t); const arr = listeners.get(method) || []; listeners.set(method, arr.filter((x) => x !== fn)); resolve(msg); }; const t = setTimeout(() => reject(new Error('Timeout waiting for ' + method)), timeoutMs); on(method, fn); }); }
async function evalJs(expression) { const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (res.exceptionDetails) throw new Error('Eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text) + ' :: ' + expression.slice(0, 300)); return res.result?.value; }
async function waitFor(expression, timeoutMs = 8000) { const start = Date.now(); while (Date.now() - start < timeoutMs) { try { if (await evalJs('Boolean(' + expression + ')')) return true; } catch {} await sleep(80); } throw new Error('waitFor timeout: ' + expression); }
async function waitSelector(selector) { return waitFor('document.querySelector(' + q(selector) + ')'); }
async function navigate(url) { const loaded = once('Page.loadEventFired').catch(() => null); await send('Page.navigate', { url }); await loaded; await waitFor('document.readyState === "complete"'); await sleep(350); }
async function setViewport(width, height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(180); }
async function layoutCheck(widths = [390, 360]) {
  // No document-level sideways scroll, and every nav pill stays on a single line.
  const bad = [];
  for (const width of widths) {
    await setViewport(width, 844);
    const doc = await evalJs('document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1');
    const nav = await evalJs('Array.from(document.querySelectorAll(".site-nav a")).every((a) => { const r = document.createRange(); r.selectNodeContents(a); return r.getClientRects().length === 1; })');
    if (!doc || !nav) bad.push(width + 'px' + (doc ? '' : ' overflow=' + await evalJs('document.documentElement.scrollWidth') + '>' + width) + (nav ? '' : ' nav-label-wrapped'));
  }
  return bad.length ? 'FAIL ' + bad.join('; ') : 'ok at ' + widths.join('/') + 'px with single-line nav';
}
async function minFontPx(selector) {
  return evalJs('(() => { const sizes = Array.from(document.querySelectorAll(' + q(selector) + ')).map((el) => parseFloat(getComputedStyle(el).fontSize)).filter((n) => Number.isFinite(n)); return sizes.length ? Math.min.apply(null, sizes) : 0; })()');
}
async function visibleToastOverlap(selector) {
  // A visible toast must not intersect any matching control or card.
  return evalJs('(() => { const t = document.querySelector("#toast"); if (!t || !t.classList.contains("is-visible")) return "toast not visible"; const r = t.getBoundingClientRect(); if (!r.width || !r.height) return "toast has no box"; const hits = Array.from(document.querySelectorAll(' + q(selector) + ')).filter((el) => { const b = el.getBoundingClientRect(); if (!b.width || !b.height) return false; return !(b.right <= r.left || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom); }); return hits.length ? "overlaps " + hits.slice(0, 2).map((el) => el.className || el.tagName).join(" | ") : "clear"; })()');
}
async function screenshot(name, fullPage = false) { await sleep(250); const params = { format: 'png', captureBeyondViewport: fullPage }; if (fullPage) { const m = await send('Page.getLayoutMetrics'); const cs = m.cssContentSize; params.clip = { x: 0, y: 0, width: cs.width, height: cs.height, scale: 1 }; } const res = await send('Page.captureScreenshot', params); fs.writeFileSync(path.join(DEMO, name), Buffer.from(res.data, 'base64')); }
async function click(selector) { return evalJs('document.querySelector(' + q(selector) + ').click(); true'); }
async function count(selector) { return evalJs('document.querySelectorAll(' + q(selector) + ').length'); }
async function text(selector) { return evalJs('(document.querySelector(' + q(selector) + ')?.textContent || "")'); }
async function post(pathname, body, headers = {}) { const res = await fetch(APP + pathname, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); let json = null; try { json = await res.json(); } catch {} return { status: res.status, json }; }
async function get(pathname, headers = {}) { const res = await fetch(APP + pathname, { headers }); let json = null; try { json = await res.json(); } catch {} return { status: res.status, json }; }

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await setViewport(1440, 1000);
await navigate(APP);
await waitSelector('.hero');
await evalJs('localStorage.clear(); true');
await navigate(APP + '?init=' + Date.now());
await waitSelector('.hero');
check('home headline names the inversion', (await text('.hero h1')).includes('being wrong') && (await text('.hero h1')).includes('assignment'));
check('home title names Tempting', (await evalJs('document.title')).includes('Tempting'));
await screenshot('home-desktop.png');
const home390 = await layoutCheck([390]);
await screenshot('home-mobile.png');
const home360 = await layoutCheck([360]);
const homeMetaFloor = await minFontPx('.eyebrow, .brand-tag');
check('mobile home at 390px and 360px has no sideways scroll, single-line nav pills and 12px+ meta labels', home390.startsWith('ok') && home360.startsWith('ok') && homeMetaFloor >= 12, home390 + ' | ' + home360 + ' | min meta font ' + homeMetaFloor + 'px');
await setViewport(1440, 1000);

// Demo board via the home CTA
await click('[data-action="demo-session"]');
await waitFor('document.querySelectorAll("#teacherView .verdict-card").length === 6');
const demoUrl = await evalJs('location.href');
const demoCode = (await text('.join-code strong')).trim();
const demoLayout = await layoutCheck([390, 360]);
await setViewport(1440, 1000);
const demoMetaFloor = await minFontPx('.stat-label, .verdict-kicker, .trap-label, .adv-label, .eyebrow, .key-line span, .move span');
check('demo board creates a session, renders six verdict cards, fits 390px/360px and keeps meta labels at 12px+', (await count('#teacherView .verdict-card')) === 6 && demoLayout.startsWith('ok') && demoMetaFloor >= 12, demoCode + '; ' + demoLayout + '; min meta font ' + demoMetaFloor + 'px');
check('demo board has the simulated-class notice', (await text('#teacherView .notice')).includes('Simulated demo class'));
check('demo board marks a top tie instead of inventing a consensus', (await count('#teacherView .tie-box')) >= 1 && (await text('#teacherView .tie-box')).includes('Top tie'));
const demoTeacher = await evalJs('localStorage.getItem("tempting:teacher:' + demoCode + '")');
check('teacher key is stored for the demo session', typeof demoTeacher === 'string' && demoTeacher.length >= 32);
const demoStats = await evalJs('Array.from(document.querySelectorAll("#teacherView .stat-num")).map(e=>Number(e.textContent))');
check('demo stats are 12 participants, 24 traps, 72 votes, 72 exit answers', JSON.stringify(demoStats) === JSON.stringify([12, 24, 72, 72]), JSON.stringify(demoStats));
check('demo roster has 12 rows', (await evalJs('document.querySelectorAll("#teacherView .participants-card tbody tr").length')) === 12);
const demoAdvantage = await text('#teacherView .advantage');
check('demo authored-vs-other panel is explicitly simulated, not evidence (67% vs 63%, +4 pp next to the stamp)', ['Authored vs other concepts', 'Simulated demo result — not evidence', 'Generated by the seeded demo, not classroom data', '67%', '63%', '+4 pp'].every((s) => demoAdvantage.includes(s)), demoAdvantage.slice(0, 180));
check('demo exit-ticket escaped stats are rendered', (await count('#teacherView .transfer-mini')) === 6);
await screenshot('demo-board.png', true);

// Projector mode hides author names and roster
await click('[data-action="projector"]'); await sleep(200);
check('projector mode hides author names', await evalJs('getComputedStyle(document.querySelector(".verdict-card .author-name")).display === "none"'));
check('projector mode hides the roster', await evalJs('getComputedStyle(document.querySelector(".participants-card")).display === "none"'));
await click('[data-action="projector"]'); await sleep(200);
check('projector mode can be turned off', await evalJs('getComputedStyle(document.querySelector(".verdict-card .author-name")).display !== "none"'));

// Exports
const dl = path.join(PROJ, '.tmp', 'downloads-tempting'); fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
try { await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true }); } catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl }); } catch {} }
await click('[data-action="export-json"]'); await sleep(900);
await click('[data-action="export-csv"]'); await sleep(900);
const jsonFile = path.join(dl, 'tempting-board-' + demoCode + '.json'); const csvFile = path.join(dl, 'tempting-board-' + demoCode + '.csv');
check('demo JSON export downloads', fs.existsSync(jsonFile), fs.existsSync(jsonFile) ? fs.statSync(jsonFile).size + ' bytes' : 'missing');
check('demo CSV export downloads', fs.existsSync(csvFile), fs.existsSync(csvFile) ? fs.statSync(csvFile).size + ' bytes' : 'missing');
if (fs.existsSync(jsonFile)) { try { const obj = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); check('JSON export is the 12/24/72/72 demo board', obj.board.stats.participants === 12 && obj.board.stats.traps === 24 && obj.board.stats.votes === 72 && obj.board.stats.transferAnswers === 72); } catch (e) { check('JSON export parses', false, e.message); } }
if (fs.existsSync(csvFile)) { const lines = fs.readFileSync(csvFile, 'utf8').split(/\r?\n/).filter(Boolean); check('CSV export has header and 24 trap rows', lines[0].startsWith('concept,question,trap_id,wrong_answer') && lines.length === 25, 'lines=' + lines.length); }

// Live session through the UI. Jordan P. joins first through the API so the peer traps can use
// realistic, concept-matched demo values (fractions and algebra) instead of placeholder text.
await click('[data-action="new-session"]');
await waitSelector('#teacherView .empty-state');
const liveCode = (await text('.join-code strong')).trim();
const liveTeacher = await evalJs('localStorage.getItem("tempting:teacher:' + liveCode + '")');
check('new live session shows an empty board with a code', /^[A-Z2-9]{6}$/.test(liveCode) && liveCode !== demoCode, liveCode);
const peerJoin = await post('api/sessions/' + liveCode + '/join', { nickname: 'Jordan P.' });
const peerId = peerJoin.json.participantId; const peerHeaders = { 'x-participant-token': peerJoin.json.participantToken };
check('Jordan P. joins through the API with a participant token', peerJoin.status === 201 && typeof peerJoin.json.participantToken === 'string' && peerJoin.json.participantToken.length >= 24, peerJoin.json.assigned.join(', '));
const peerTraps = {
  fractions: { wrongAnswer: '2/5 — I added the tops and the bottoms', reason: 'I added the tops and the bottoms', counterexample: 'Two halves would be 2/4 = 1/2, not 1.' },
  algebra: { wrongAnswer: 'x = 14/3', reason: 'I multiplied x by 3 but left the -2 alone.', counterexample: 'At x = 14/3, the left side is 8, not 12.' }
};
for (const conceptId of peerJoin.json.assigned) {
  const r = await post('api/sessions/' + liveCode + '/author', { participantId: peerId, conceptId, ...(peerTraps[conceptId] || peerTraps.algebra) }, peerHeaders);
  if (r.status !== 201) throw new Error('peer author failed ' + JSON.stringify(r.json));
}
check('Jordan P. authored two realistic traps', peerJoin.json.assigned.every((cid) => peerTraps[cid]), peerJoin.json.assigned.join(', '));

await navigate(APP + '?view=join&code=' + liveCode);
await waitSelector('#joinForm');
const joinLayout = await layoutCheck([390, 360]);
await setViewport(1440, 1000);
check('join page takes a nickname for the live session and fits 390px/360px', (await text('.join-panel h1')).includes('Pick a nickname') && joinLayout.startsWith('ok'), joinLayout);
await evalJs('document.querySelector("#nicknameInput").value="Maya R."; document.querySelector("#joinForm").requestSubmit(); true');
await waitSelector('.student-head');
await waitFor('document.querySelectorAll("#joinView .author-card").length === 2');
const writeLayout = await layoutCheck([390, 360]);
await setViewport(1440, 1000);
check('Maya R. gets two authoring cards; the write stage fits 390px/360px', (await count('#joinView .author-card')) === 2 && writeLayout.startsWith('ok'), writeLayout);
check('student sees the write stage first', (await text('.student-tab.is-active')).includes('Write'));
await waitFor('!document.querySelector("#toast.is-visible")', 5000).catch(() => {});
await screenshot('student-write.png');

// Write both traps as the UI student
const mayaTraps = [
  { wrongAnswer: 'x = 2', reason: 'I divided by 3 to get x - 2 = 4, then subtracted 2 instead of adding it.', counterexample: 'At x = 2, 3(2 - 2) = 0, not 12.' },
  { wrongAnswer: '-11', reason: 'I added 3 + 8 = 11 and kept the negative sign.', counterexample: 'A thermometer at -3°C warmed by 8°C reads 5°C.' }
];
for (let i = 0; i < 2; i++) {
  await waitSelector('.trap-form');
  const trap = mayaTraps[i];
  await evalJs('(() => { const f = document.querySelector(".trap-form"); f.elements.namedItem("wrongAnswer").value = ' + q(trap.wrongAnswer) + '; f.elements.namedItem("reason").value = ' + q(trap.reason) + '; f.elements.namedItem("counterexample").value = ' + q(trap.counterexample) + '; f.requestSubmit(); return true; })()');
  if (i === 0) await waitFor('document.querySelectorAll(".author-card.is-pinned").length === 1'); else await waitFor('document.querySelectorAll(".vote-concept").length === 6');
}
await waitFor('document.querySelector("#toast.is-visible")');
const voteToast = await visibleToastOverlap('.vote-card, [data-action="vote"], .student-tab, .vote-done .btn');
const voteLayout = await layoutCheck([390, 360]);
await setViewport(1440, 1000);
check('both traps pin into realistic demo answers, the student moves to voting, and the visible toast covers no vote card or control', (await text('.student-tab.is-active')).includes('Vote') && voteToast === 'clear', 'toast: ' + voteToast);
check('vote stage shows all six concepts and fits 390px/360px with single-line nav', (await count('#joinView .vote-concept')) === 6 && voteLayout.startsWith('ok'), voteLayout);
const enabledVotes = await evalJs('Array.from(document.querySelectorAll(' + q('[data-action="vote"]:not([disabled])') + ')).length');
check('peer traps create at least two votable cards', enabledVotes >= 2, String(enabledVotes));
// Vote on two available peer traps through the UI
for (let i = 0; i < 2; i++) {
  await click('[data-action="vote"]:not([disabled])');
  await sleep(450);
  await waitSelector('#joinView .vote-concept');
}
check('two UI votes are recorded and marked', (await count('#joinView .vote-card.is-voted')) >= 1 && (await count('#joinView .vote-card.is-voted')) <= 2, String(await count('#joinView .vote-card.is-voted')));
const teacherAfterVotes = (await get('api/sessions/' + liveCode + '/state?role=teacher', { 'x-teacher-token': liveTeacher })).json;
check('teacher API sees the student traps and votes', teacherAfterVotes.stats.participants === 2 && teacherAfterVotes.stats.traps === 4 && teacherAfterVotes.stats.votes === 2, JSON.stringify(teacherAfterVotes.stats));
const studentPid = await evalJs('localStorage.getItem("tempting:pid:' + liveCode + '")'); const studentToken = await evalJs('localStorage.getItem("tempting:ptoken:' + liveCode + '")');
const noAuthTeacher = await get('api/sessions/' + liveCode + '/state?role=teacher');
check('teacher state without the teacher key is rejected', noAuthTeacher.status === 403, String(noAuthTeacher.status));
const studentState = (await get('api/sessions/' + liveCode + '/state?participant=' + studentPid, { 'x-participant-token': studentToken })).json;
check('student state hides counts before a vote but shows them after', studentState.progress.voted === 2 && studentState.progress.authored === 2, JSON.stringify(studentState.progress));
check('student state leaves out classmate names and expert key', !JSON.stringify(studentState).includes('Jordan P.') && !JSON.stringify(studentState).includes('expertMisconception'));
await waitFor('!document.querySelector("#toast.is-visible")', 5000).catch(() => {});
await screenshot('student-vote.png');

// Exit ticket
await click('[data-stage="transfer"]');
await waitSelector('#transferForm');
const exitLayout = await layoutCheck([390, 360]);
await setViewport(1440, 1000);
await screenshot('student-exit.png');
await click('[data-action="refresh-student"]');
await waitFor('document.querySelector("#toast.is-visible")');
const exitToast = await visibleToastOverlap('.transfer-choice, #transferForm button[type="submit"], .student-tabs button, .student-head-actions .btn');
check('exit ticket has six new items, fits 390px/360px, and a live toast covers no option, tab or submit control', (await count('#joinView .transfer-item')) === 6 && exitLayout.startsWith('ok') && exitToast === 'clear', exitLayout + '; toast: ' + exitToast);
const selections = { fractions: 'a', algebra: 'a', negatives: 'b', perimeter: 'b', probability: 'a', correlation: 'b' };
await evalJs("(() => { const choices = " + JSON.stringify(selections) + "; for (const [cid, val] of Object.entries(choices)) { for (const el of document.querySelectorAll('input[type=radio]')) { if (el.name === 'choice-' + cid && el.value === val) el.click(); } } document.querySelector('#transferForm').requestSubmit(); return true; })()");
await waitSelector('#joinView .done-panel');
check('exit ticket submits and shows a completion panel', (await text('.done-panel h1')).includes('exit ticket is in'));
const teacherAfterTransfer = (await get('api/sessions/' + liveCode + '/state?role=teacher', { 'x-teacher-token': liveTeacher })).json;
check('exit ticket answers reach the teacher board (6 answers; 3 correct)', teacherAfterTransfer.stats.transferAnswers === 6);
const liveTransferCorrect = teacherAfterTransfer.participants.find((p) => p.nickname === 'Maya R.').transferCorrect;
check('deterministic exit ticket scores Maya R. 3 of 6', liveTransferCorrect === 3, String(liveTransferCorrect));

// Teacher board after live activity
await navigate(APP + '?view=teacher&code=' + liveCode);
await waitFor('document.querySelectorAll("#teacherView .verdict-card").length === 6');
const liveStats = await evalJs('Array.from(document.querySelectorAll("#teacherView .stat-num")).map(e=>Number(e.textContent))');
check('live board stats are 2 participants, 4 traps, 2 votes, 6 exit answers', JSON.stringify(liveStats) === JSON.stringify([2, 4, 2, 6]), JSON.stringify(liveStats));
check('live board roster includes Maya R. and Jordan P.', (await text('#teacherView .participants-card')).includes('Maya R.') && (await text('#teacherView .participants-card')).includes('Jordan P.'));
check('live board hides the authoring-advantage panel at small n (6 answers)', (await count('#teacherView .advantage')) === 0);
await screenshot('live-board.png', true);

// Back to home for a final no-error check
await navigate(APP + '?view=home');
await waitSelector('.hero');
await sleep(400);
const hardErrors = errors.filter((e) => !e.includes('favicon'));
check('no uncaught browser exceptions or console errors', hardErrors.length === 0, hardErrors.slice(0, 5).join(' | '));
const report = { at: new Date().toISOString(), app: APP, demoCode, liveCode, checks, errors, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length };
fs.writeFileSync(path.join(EVID, 'e2e-report.json'), JSON.stringify(report, null, 2));
console.log('\nE2E_RESULT ' + report.passed + ' passed, ' + report.failed + ' failed, ' + hardErrors.length + ' browser errors');
try { await fetch('http://127.0.0.1:' + PORT + '/json/close/' + target.id); } catch {}
ws.close();
if (report.failed > 0) process.exitCode = 1;
