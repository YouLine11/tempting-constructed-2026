import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONCEPTS, CONCEPT_BY_ID } from './concepts.js';
import {
  createEmptySession, seedDemoSession, computeBoard, studentState, publicInfo,
  normalizeNickname, validateTrapInput, assignConcepts, scoreTransfer, ValidationError
} from './engine.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const sessions = new Map();

class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

const MAX_SESSIONS = 200;
function pruneSessions() {
  while (sessions.size >= MAX_SESSIONS) {
    let oldest = null;
    for (const s of sessions.values()) if (!oldest || s.createdAt < oldest.createdAt) oldest = s;
    if (!oldest) break;
    sessions.delete(oldest.code);
  }
}

function newCode() {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    if (!sessions.has(code)) return code;
  }
  throw new Error('Could not allocate a session code');
}

function newParticipantId() { return 'p_' + crypto.randomBytes(5).toString('hex'); }
function newTrapId() { return 't_' + crypto.randomBytes(6).toString('hex'); }
function now() { return Date.now(); }
function getSession(code) { const s = sessions.get(String(code || '').toUpperCase()); if (!s) throw new ApiError(404, 'SESSION_NOT_FOUND', 'That session code does not exist. Check the code and try again.'); return s; }
function getParticipant(session, participantId) {
  const p = session.participants[participantId];
  if (!p) throw new ApiError(404, 'PARTICIPANT_NOT_FOUND', 'Your participant record was not found. Re-enter the session code and join again.');
  return p;
}
function sameSecret(a, b) { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); }
function requireTeacher(req, session) {
  if (!sameSecret(req.headers['x-teacher-token'], session.teacherToken)) throw new ApiError(403, 'TEACHER_AUTH_REQUIRED', 'The teacher key for this session is missing or wrong. Open the board from the device that created it.');
}
function requireParticipant(req, session, participantId) {
  const p = getParticipant(session, participantId);
  if (!sameSecret(req.headers['x-participant-token'], p.token)) throw new ApiError(403, 'PARTICIPANT_AUTH_REQUIRED', 'Your participant key is missing or wrong. Re-enter the session code and join again.');
  return p;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (chunk) => { size += chunk.length; if (size > 16384) { reject(new ApiError(413, 'BODY_TOO_LARGE', 'Request body is too large.')); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => { if (!chunks.length) { resolve({}); return; } try { const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(parsed && typeof parsed === 'object' ? parsed : {}); } catch { reject(new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.')); } });
    req.on('error', reject);
  });
}
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
function sendError(res, error) {
  if (error instanceof ApiError) { sendJson(res, error.status, { error: { code: error.code, message: error.message } }); return; }
  if (error instanceof ValidationError) { sendJson(res, 400, { error: { code: error.code, message: error.message } }); return; }
  console.error('Unhandled API error', error);
  sendJson(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server.' } });
}

async function handleApi(req, res, url) {
  if (req.method === 'POST' && url.pathname === '/api/sessions') {
    pruneSessions();
    const code = newCode(); const session = createEmptySession(code); session.teacherToken = crypto.randomBytes(24).toString('hex'); sessions.set(code, session);
    sendJson(res, 201, { code, isDemo: false, teacherToken: session.teacherToken }); return;
  }
  if (req.method === 'POST' && url.pathname === '/api/sessions/demo') {
    pruneSessions();
    const code = newCode(); const session = seedDemoSession(createEmptySession(code)); session.teacherToken = crypto.randomBytes(24).toString('hex'); sessions.set(code, session);
    sendJson(res, 201, { code, isDemo: true, teacherToken: session.teacherToken }); return;
  }
  const match = url.pathname.match(/^\/api\/sessions\/([A-Z0-9]{6})\/(info|state|join|author|vote|transfer)$/);
  if (!match) throw new ApiError(404, 'NOT_FOUND', 'API route not found.');
  const code = match[1]; const action = match[2];
  if (req.method === 'GET' && action === 'info') { const session = getSession(code); sendJson(res, 200, publicInfo(session)); return; }
  if (req.method === 'GET' && action === 'state') {
    const session = getSession(code); const participantId = url.searchParams.get('participant');
    if (participantId) { requireParticipant(req, session, participantId); sendJson(res, 200, studentState(session, participantId)); return; }
    if (url.searchParams.get('role') === 'teacher') { requireTeacher(req, session); sendJson(res, 200, computeBoard(session)); return; }
    throw new ApiError(400, 'ROLE_REQUIRED', 'Specify role=teacher or a participant id.');
  }
  if (req.method !== 'POST') throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Use GET for state and info, POST for changes.');
  const body = await readJson(req);
  if (action === 'join') {
    const session = getSession(code);
    if (session.isDemo) throw new ApiError(409, 'DEMO_SESSION', 'The demo class is read-only. Start a live session to invite students.');
    const nickname = normalizeNickname(body.nickname);
    const taken = Object.values(session.participants).some((p) => p.nickname.toLowerCase() === nickname.toLowerCase());
    if (taken) throw new ApiError(409, 'NICKNAME_TAKEN', 'That nickname is already in this session. Add a number or initial.');
    const index = Object.keys(session.participants).length;
    const id = newParticipantId(); const assigned = assignConcepts(index); const participantToken = crypto.randomBytes(18).toString('hex');
    session.participants[id] = { id, nickname, token: participantToken, joinedAt: now(), assigned, authoredConceptIds: [] };
    sendJson(res, 201, { participantId: id, participantToken, nickname, assigned, code }); return;
  }
  const session = getSession(code);
  if (session.isDemo) throw new ApiError(403, 'DEMO_READ_ONLY', 'The demo class is read-only. Start a live session to write, vote or answer.');
  const p = requireParticipant(req, session, body.participantId);
  if (action === 'author') {
    if (session.isDemo) throw new ApiError(403, 'DEMO_READ_ONLY', 'The demo class cannot be edited.');
    if (!p.assigned.includes(body.conceptId)) throw new ApiError(403, 'NOT_ASSIGNED', 'You can only write traps for your two assigned concepts.');
    const input = validateTrapInput(body.conceptId, body);
    const existing = Object.values(session.traps).find((t) => t.participantId === p.id && t.conceptId === body.conceptId);
    if (existing) {
      const votes = Object.values(session.votes).filter((v) => v[body.conceptId] === existing.id).length;
      if (existing.lockedAt || votes > 0) throw new ApiError(409, 'TRAP_LOCKED', 'This trap already has votes and can no longer be edited.');
      Object.assign(existing, input, { updatedAt: now() });
      sendJson(res, 200, { trap: existing, updated: true }); return;
    }
    const trap = { id: newTrapId(), ...input, participantId: p.id, createdAt: now(), updatedAt: now() };
    session.traps[trap.id] = trap; p.authoredConceptIds.push(trap.conceptId);
    sendJson(res, 201, { trap, updated: false }); return;
  }
  if (action === 'vote') {
    const trap = session.traps[body.trapId];
    if (!trap || trap.conceptId !== body.conceptId) throw new ApiError(404, 'TRAP_NOT_FOUND', 'That trap is no longer available.');
    if (trap.participantId === p.id) throw new ApiError(403, 'OWN_TRAP', 'Vote for a classmate’s trap, not your own.');
    if (session.votes[p.id]?.[body.conceptId]) throw new ApiError(409, 'VOTE_LOCKED', 'Your vote for this concept is already locked. Votes cannot be changed.');
    if (!session.votes[p.id]) session.votes[p.id] = {};
    session.votes[p.id][body.conceptId] = trap.id;
    if (!trap.lockedAt) trap.lockedAt = now();
    sendJson(res, 200, { ok: true, conceptId: body.conceptId, trapId: trap.id }); return;
  }
  if (action === 'transfer') {
    const conceptId = String(body.itemId || '').replace(/-transfer$/, '');
    const concept = CONCEPT_BY_ID.get(conceptId);
    if (!concept) throw new ApiError(400, 'UNKNOWN_ITEM', 'Unknown transfer item.');
    scoreTransfer(conceptId, body.choiceId);
    if (session.transfer[p.id]?.[conceptId]) throw new ApiError(409, 'TRANSFER_LOCKED', 'Your exit-ticket answer for this concept is already locked.');
    if (!session.transfer[p.id]) session.transfer[p.id] = {};
    session.transfer[p.id][conceptId] = body.choiceId;
    sendJson(res, 200, { ok: true, itemId: concept.id + '-transfer' }); return;
  }
  throw new ApiError(404, 'NOT_FOUND', 'API action not found.');
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Method not allowed'); return; }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Bad request'); return; }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.resolve(ROOT, '.' + pathname);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Forbidden'); return; }
  let stat; try { stat = fs.statSync(filePath); } catch { stat = null; }
  if (!stat || !stat.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
}

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) { await handleApi(req, res, url); return; }
      serveStatic(req, res, url);
    } catch (error) { if (!res.headersSent) sendError(res, error); else res.end(); }
  });
}

function lanUrls(port, host) {
  if (host && host !== '0.0.0.0' && host !== '::') return ['http://' + host + ':' + port];
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const iface of list || []) if (iface.family === 'IPv4' && !iface.internal) out.push('http://' + iface.address + ':' + port);
  return out;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 4180);
  const host = process.env.HOST || '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    console.log('Tempting is running.');
    console.log('  Local:   http://127.0.0.1:' + port + '/');
    for (const url of lanUrls(port, host)) console.log('  Network: ' + url + '/');
    console.log('Sessions are stored in memory; restarting the server clears them.');
  });
}
