import { CONCEPTS } from '../concepts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';

async function boot() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(method, path, body, expected, headers = {}) {
    const res = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null; try { json = await res.json(); } catch {}
    if (expected !== undefined) assert.equal(res.status, expected, method + ' ' + path + ' => ' + JSON.stringify(json));
    return { status: res.status, json };
  }
  return { server, base, api };
}

test('live session API: tokens, authoring, immutable vote/transfer, lock, privacy and board', async () => {
  const { server, api } = await boot();
  try {
    const created = await api('POST', '/api/sessions', {}, 201);
    const code = created.json.code; const teacher = { 'x-teacher-token': created.json.teacherToken };
    assert.match(code, /^[A-Z2-9]{6}$/); assert.ok(created.json.teacherToken && created.json.teacherToken.length >= 32);
    const info = await api('GET', '/api/sessions/' + code + '/info', undefined, 200);
    assert.equal(info.json.exists, true); assert.equal(info.json.concepts.length, 6);

    const noAuthBoard = await api('GET', '/api/sessions/' + code + '/state?role=teacher', undefined, 403);
    assert.equal(noAuthBoard.json.error.code, 'TEACHER_AUTH_REQUIRED');
    const emptyBoard = await api('GET', '/api/sessions/' + code + '/state?role=teacher', undefined, 200, teacher);
    assert.equal(emptyBoard.json.stats.participants, 0);

    const p1 = await api('POST', '/api/sessions/' + code + '/join', { nickname: 'Maya R.' }, 201);
    const p2 = await api('POST', '/api/sessions/' + code + '/join', { nickname: 'Diego S.' }, 201);
    assert.equal(p1.json.assigned.length, 2); assert.ok(p1.json.participantId); assert.ok(p1.json.participantToken && p1.json.participantToken.length >= 24);
    const p1Auth = { 'x-participant-token': p1.json.participantToken }; const p2Auth = { 'x-participant-token': p2.json.participantToken };
    const dup = await api('POST', '/api/sessions/' + code + '/join', { nickname: 'maya r.' }, 409);
    assert.equal(dup.json.error.code, 'NICKNAME_TAKEN');
    const badNick = await api('POST', '/api/sessions/' + code + '/join', { nickname: 'a' }, 400);
    assert.equal(badNick.json.error.code, 'NICKNAME_TOO_SHORT');

    const cA = p1.json.assigned[0]; const cB = p1.json.assigned[1];
    const notAssigned = info.json.concepts.find((c) => !p1.json.assigned.includes(c.id));
    const noToken = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cA, wrongAnswer: 'x', reason: 'because' }, 403);
    assert.equal(noToken.json.error.code, 'PARTICIPANT_AUTH_REQUIRED');
    const denied = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: notAssigned.id, wrongAnswer: 'x', reason: 'because' }, 403, p1Auth);
    assert.equal(denied.json.error.code, 'NOT_ASSIGNED');
    const notWrong = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cA, wrongAnswer: CONCEPTS.find((c) => c.id === cA).correctAnswer, reason: 'It is correct.' }, 400, p1Auth);
    assert.equal(notWrong.json.error.code, 'NOT_WRONG');
    const equiv = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cA, wrongAnswer: '10/12', reason: 'Equivalent fraction.' }, 400, p1Auth);
    assert.equal(equiv.json.error.code, 'NOT_WRONG');

    const t1 = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cA, wrongAnswer: '2/5', reason: 'Add tops and bottoms.', counterexample: 'Two halves become one whole.' }, 201, p1Auth);
    const t2 = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cB, wrongAnswer: 'x = 2', reason: 'Subtract 2 instead of adding it.' }, 201, p1Auth);
    assert.equal(t1.json.updated, false);
    const edit = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cA, wrongAnswer: '2/5', reason: 'Add tops and bottoms, not the whole fractions.' }, 200, p1Auth);
    assert.equal(edit.json.updated, true);
    const p2trap = await api('POST', '/api/sessions/' + code + '/author', { participantId: p2.json.participantId, conceptId: cB, wrongAnswer: 'x = 3', reason: 'Add the 3 instead of subtracting it.' }, 201, p2Auth);

    const ownVote = await api('POST', '/api/sessions/' + code + '/vote', { participantId: p1.json.participantId, conceptId: cB, trapId: t2.json.trap.id }, 403, p1Auth);
    assert.equal(ownVote.json.error.code, 'OWN_TRAP');
    const vote = await api('POST', '/api/sessions/' + code + '/vote', { participantId: p1.json.participantId, conceptId: cB, trapId: p2trap.json.trap.id }, 200, p1Auth);
    assert.equal(vote.json.ok, true);
    const revote = await api('POST', '/api/sessions/' + code + '/vote', { participantId: p1.json.participantId, conceptId: cB, trapId: p2trap.json.trap.id }, 409, p1Auth);
    assert.equal(revote.json.error.code, 'VOTE_LOCKED');
    const p2Vote = await api('POST', '/api/sessions/' + code + '/vote', { participantId: p2.json.participantId, conceptId: cB, trapId: t2.json.trap.id }, 200, p2Auth);
    assert.equal(p2Vote.json.ok, true);
    const locked = await api('POST', '/api/sessions/' + code + '/author', { participantId: p1.json.participantId, conceptId: cB, wrongAnswer: 'x = 2', reason: 'Try to edit after a vote.' }, 409, p1Auth);
    assert.equal(locked.json.error.code, 'TRAP_LOCKED');

    const transfer = await api('POST', '/api/sessions/' + code + '/transfer', { participantId: p1.json.participantId, itemId: cA + '-transfer', choiceId: cA === 'fractions' ? 'b' : 'a' }, 200, p1Auth);
    assert.equal(transfer.json.ok, true); assert.ok(!('correct' in transfer.json), 'transfer response must not reveal correctness');
    const retry = await api('POST', '/api/sessions/' + code + '/transfer', { participantId: p1.json.participantId, itemId: cA + '-transfer', choiceId: cA === 'fractions' ? 'a' : 'a' }, 409, p1Auth);
    assert.equal(retry.json.error.code, 'TRANSFER_LOCKED');
    const badChoice = await api('POST', '/api/sessions/' + code + '/transfer', { participantId: p2.json.participantId, itemId: cB + '-transfer', choiceId: 'zzz' }, 400, p2Auth);
    assert.equal(badChoice.json.error.code, 'UNKNOWN_CHOICE');

    const teacherBoard = await api('GET', '/api/sessions/' + code + '/state?role=teacher', undefined, 200, teacher);
    const board = teacherBoard.json;
    assert.equal(board.stats.participants, 2); assert.equal(board.stats.traps, 3); assert.equal(board.stats.votes, 2); assert.equal(board.stats.transferAnswers, 1);
    const shared = board.concepts.find((c) => c.id === cB);
    assert.ok(shared.traps.some((t) => t.authorName === 'Diego S.' && t.votes === 1));
    assert.ok(shared.traps.every((t) => !('authorId' in t)));
    assert.ok(board.participants.every((p) => !('id' in p)));
    assert.equal(board.concepts.find((c) => c.id === cA).transfer.answered, 1);

    const noStudentToken = await api('GET', '/api/sessions/' + code + '/state?participant=' + p1.json.participantId, undefined, 403);
    assert.equal(noStudentToken.json.error.code, 'PARTICIPANT_AUTH_REQUIRED');
    const student = await api('GET', '/api/sessions/' + code + '/state?participant=' + p1.json.participantId, undefined, 200, p1Auth);
    assert.equal(student.json.me.nickname, 'Maya R.');
    assert.ok(!JSON.stringify(student.json).includes('Diego S.'), 'student view must not reveal classmate names');
    assert.ok(!JSON.stringify(student.json).includes('expertMisconception'));
    assert.ok(!JSON.stringify(student.json).includes('"correct"'));
    const cAState = student.json.concepts.find((c) => c.id === cA);
    const cBState = student.json.concepts.find((c) => c.id === cB);
    assert.ok(cAState.traps.every((t) => t.votes === null), 'unvoted concept counts must stay hidden');
    assert.ok(cBState.traps.every((t) => t.votes !== null), 'counts visible after this student voted on that concept');
    assert.ok(cBState.traps.some((t) => t.mine === true));
    assert.equal(student.json.progress.authored, 2); assert.equal(student.json.progress.voted, 1); assert.equal(student.json.progress.transferAnswered, 1);
    assert.equal(student.json.concepts.find((c) => c.id === cA).correctAnswer !== null, true, 'assigned concept answer is visible');
    const unassigned = student.json.concepts.find((c) => !student.json.me.assigned.includes(c.id));
    assert.equal(unassigned.correctAnswer, null, 'non-assigned concept answer is withheld from the student state');

    const missing = await api('GET', '/api/sessions/ZZZZZZ/info', undefined, 404);
    assert.equal(missing.json.error.code, 'SESSION_NOT_FOUND');
    const role = await api('GET', '/api/sessions/' + code + '/state', undefined, 400);
    assert.equal(role.json.error.code, 'ROLE_REQUIRED');
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('demo session API: token-gated board, seeded, read-only', async () => {
  const { server, api } = await boot();
  try {
    const demo = await api('POST', '/api/sessions/demo', {}, 201);
    assert.equal(demo.json.isDemo, true); assert.ok(demo.json.teacherToken);
    const teacher = { 'x-teacher-token': demo.json.teacherToken };
    const noAuth = await api('GET', '/api/sessions/' + demo.json.code + '/state?role=teacher', undefined, 403);
    assert.equal(noAuth.json.error.code, 'TEACHER_AUTH_REQUIRED');
    const board = await api('GET', '/api/sessions/' + demo.json.code + '/state?role=teacher', undefined, 200, teacher);
    assert.equal(board.json.isDemo, true);
    assert.deepEqual(board.json.stats, { participants: 12, traps: 24, votes: 72, transferAnswers: 72 });
    assert.equal(board.json.authoringAdvantage.authored.n, 24);
    assert.equal(board.json.authoringAdvantage.other.n, 48);
    const join = await api('POST', '/api/sessions/' + demo.json.code + '/join', { nickname: 'Live Student' }, 409);
    assert.equal(join.json.error.code, 'DEMO_SESSION');
    const author = await api('POST', '/api/sessions/' + demo.json.code + '/author', { participantId: 'demo-01', conceptId: 'fractions', wrongAnswer: 'x', reason: 'because' }, 403);
    assert.equal(author.json.error.code, 'DEMO_READ_ONLY');
    const vote = await api('POST', '/api/sessions/' + demo.json.code + '/vote', { participantId: 'demo-01', conceptId: 'fractions', trapId: 'demo-trap-fractions-0' }, 403);
    assert.equal(vote.json.error.code, 'DEMO_READ_ONLY');
  } finally { await new Promise((resolve) => server.close(resolve)); }
});
