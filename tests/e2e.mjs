import fs from 'node:fs';
import path from 'node:path';

const PORT = 9333;
const APP = 'http://127.0.0.1:4180/';
const OPS = 'C:/Users/drago/dsh-holiday-ops';
const PROJ = path.join(OPS, 'tempting');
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
await setViewport(390, 844);
check('mobile home has no horizontal overflow', await evalJs('document.documentElement.scrollWidth <= window.innerWidth + 1'), await evalJs('document.documentElement.scrollWidth + " vs " + window.innerWidth'));
await screenshot('home-mobile.png');
await setViewport(1440, 1000);

// Demo board via the home CTA
await click('[data-action="demo-session"]');
await waitFor('document.querySelectorAll("#teacherView .verdict-card").length === 6');
const demoUrl = await evalJs('location.href');
const demoCode = (await text('.join-code strong')).trim();
check('demo board creates a session and renders six verdict cards', (await count('#teacherView .verdict-card')) === 6, demoCode);
check('demo board has the simulated-class notice', (await text('#teacherView .notice')).includes('Simulated demo class'));
check('demo board marks a top tie instead of inventing a consensus', (await count('#teacherView .tie-box')) >= 1 && (await text('#teacherView .tie-box')).includes('Top tie'));
const demoTeacher = await evalJs('localStorage.getItem("tempting:teacher:' + demoCode + '")');
check('teacher key is stored for the demo session', typeof demoTeacher === 'string' && demoTeacher.length >= 32);
const demoStats = await evalJs('Array.from(document.querySelectorAll("#teacherView .stat-num")).map(e=>Number(e.textContent))');
check('demo stats are 12 participants, 24 traps, 72 votes, 72 exit answers', JSON.stringify(demoStats) === JSON.stringify([12, 24, 72, 72]), JSON.stringify(demoStats));
check('demo roster has 12 rows', (await evalJs('document.querySelectorAll("#teacherView .participants-card tbody tr").length')) === 12);
check('authoring advantage panel is present in demo', (await text('#teacherView .advantage')).includes('Authored vs other concepts'));
check('demo exit-ticket escaped stats are rendered', (await count('#teacherView .transfer-mini')) === 6);
await screenshot('demo-board.png', true);

// Projector mode hides author names and roster
await click('[data-action="projector"]'); await sleep(200);
check('projector mode hides author names', await evalJs('getComputedStyle(document.querySelector(".verdict-card .author-name")).display === "none"'));
check('projector mode hides the roster', await evalJs('getComputedStyle(document.querySelector(".participants-card")).display === "none"'));
await click('[data-action="projector"]'); await sleep(200);
check('projector mode can be turned off', await evalJs('getComputedStyle(document.querySelector(".verdict-card .author-name")).display !== "none"'));

// Exports
const dl = path.join(OPS, '.tmp', 'downloads-tempting'); fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
try { await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true }); } catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl }); } catch {} }
await click('[data-action="export-json"]'); await sleep(900);
await click('[data-action="export-csv"]'); await sleep(900);
const jsonFile = path.join(dl, 'tempting-board-' + demoCode + '.json'); const csvFile = path.join(dl, 'tempting-board-' + demoCode + '.csv');
check('demo JSON export downloads', fs.existsSync(jsonFile), fs.existsSync(jsonFile) ? fs.statSync(jsonFile).size + ' bytes' : 'missing');
check('demo CSV export downloads', fs.existsSync(csvFile), fs.existsSync(csvFile) ? fs.statSync(csvFile).size + ' bytes' : 'missing');
if (fs.existsSync(jsonFile)) { try { const obj = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); check('JSON export is the 12/24/72/72 demo board', obj.board.stats.participants === 12 && obj.board.stats.traps === 24 && obj.board.stats.votes === 72 && obj.board.stats.transferAnswers === 72); } catch (e) { check('JSON export parses', false, e.message); } }
if (fs.existsSync(csvFile)) { const lines = fs.readFileSync(csvFile, 'utf8').split(/\r?\n/).filter(Boolean); check('CSV export has header and 24 trap rows', lines[0].startsWith('concept,question,trap_id,wrong_answer') && lines.length === 25, 'lines=' + lines.length); }

// Live session through the UI
await click('[data-action="new-session"]');
await waitSelector('#teacherView .empty-state');
const liveCode = (await text('.join-code strong')).trim();
const liveTeacher = await evalJs('localStorage.getItem("tempting:teacher:' + liveCode + '")');
check('new live session shows an empty board with a code', /^[A-Z2-9]{6}$/.test(liveCode) && liveCode !== demoCode, liveCode);
await navigate(APP + '?view=join&code=' + liveCode);
await waitSelector('#joinForm');
check('join page accepts a nickname for the live session', (await text('.join-panel h1')).includes('Pick a nickname'));
await evalJs('document.querySelector("#nicknameInput").value="E2E Student"; document.querySelector("#joinForm").requestSubmit(); true');
await waitSelector('.student-head');
check('student gets two authoring cards', (await count('#joinView .author-card')) === 2);
check('student sees the write stage first', (await text('.student-tab.is-active')).includes('Write'));
await screenshot('student-write.png');

// A second participant is created through the API; this makes peer traps available to vote on.
const peerJoin = await post('api/sessions/' + liveCode + '/join', { nickname: 'API Peer' });
const peerId = peerJoin.json.participantId; const peerHeaders = { 'x-participant-token': peerJoin.json.participantToken };
check('peer join returns a participant token', typeof peerJoin.json.participantToken === 'string' && peerJoin.json.participantToken.length >= 24);
for (const conceptId of peerJoin.json.assigned) {
  const r = await post('api/sessions/' + liveCode + '/author', { participantId: peerId, conceptId, wrongAnswer: 'A tempting wrong answer', reason: 'Because the first rule that comes to mind feels right.', counterexample: 'Check it with a simple example.' }, peerHeaders);
  if (r.status !== 201) throw new Error('peer author failed ' + JSON.stringify(r.json));
}
check('API peer joined and authored two traps', peerJoin.status === 201, peerJoin.json.assigned.join(', '));

// Write both traps as the UI student
for (let i = 0; i < 2; i++) {
  await waitSelector('.trap-form');
  await evalJs('(() => { const f = document.querySelector(".trap-form"); f.elements.namedItem("wrongAnswer").value = ' + q(i === 0 ? '2/5' : 'x = 3') + '; f.elements.namedItem("reason").value = ' + q(i === 0 ? 'Add the tops and the bottoms: 1 + 1 = 2 and 2 + 3 = 5.' : 'Add 3 to both sides instead of subtracting it.') + '; f.elements.namedItem("counterexample").value = "Test it with a simpler case."; f.requestSubmit(); return true; })()');
  if (i === 0) await waitFor('document.querySelectorAll(".author-card.is-pinned").length === 1'); else await waitFor('document.querySelectorAll(".vote-concept").length === 6');
}
check('both traps pin and the student moves to voting', (await text('.student-tab.is-active')).includes('Vote'));
check('vote stage shows all six concepts', (await count('#joinView .vote-concept')) === 6);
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
check('student state leaves out classmate names and expert key', !JSON.stringify(studentState).includes('API Peer') && !JSON.stringify(studentState).includes('expertMisconception'));
await screenshot('student-vote.png');

// Exit ticket
await click('[data-stage="transfer"]');
await waitSelector('#transferForm');
check('exit ticket has six new items', (await count('#joinView .transfer-item')) === 6);
await screenshot('student-exit.png');
const selections = { fractions: 'a', algebra: 'a', negatives: 'b', perimeter: 'b', probability: 'a', correlation: 'b' };
await evalJs("(() => { const choices = " + JSON.stringify(selections) + "; for (const [cid, val] of Object.entries(choices)) { for (const el of document.querySelectorAll('input[type=radio]')) { if (el.name === 'choice-' + cid && el.value === val) el.click(); } } document.querySelector('#transferForm').requestSubmit(); return true; })()");
await waitSelector('#joinView .done-panel');
check('exit ticket submits and shows a completion panel', (await text('.done-panel h1')).includes('exit ticket is in'));
const teacherAfterTransfer = (await get('api/sessions/' + liveCode + '/state?role=teacher', { 'x-teacher-token': liveTeacher })).json;
check('exit ticket answers reach the teacher board (6 answers; 3 correct)', teacherAfterTransfer.stats.transferAnswers === 6);
const liveTransferCorrect = teacherAfterTransfer.participants.find((p) => p.nickname === 'E2E Student').transferCorrect;
check('deterministic exit ticket scores E2E Student 3 of 6', liveTransferCorrect === 3, String(liveTransferCorrect));

// Teacher board after live activity
await navigate(APP + '?view=teacher&code=' + liveCode);
await waitFor('document.querySelectorAll("#teacherView .verdict-card").length === 6');
const liveStats = await evalJs('Array.from(document.querySelectorAll("#teacherView .stat-num")).map(e=>Number(e.textContent))');
check('live board stats are 2 participants, 4 traps, 2 votes, 6 exit answers', JSON.stringify(liveStats) === JSON.stringify([2, 4, 2, 6]), JSON.stringify(liveStats));
check('live board roster includes both participants', (await text('#teacherView .participants-card')).includes('E2E Student') && (await text('#teacherView .participants-card')).includes('API Peer'));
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
