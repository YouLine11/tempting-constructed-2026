import test from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPTS } from '../concepts.js';
import {
  createEmptySession, seedDemoSession, computeBoard, studentState, publicInfo,
  validateTrapInput, normalizeNickname, assignConcepts, scoreTransfer, ValidationError
} from '../engine.js';

test('concept bank has 6 concepts with distinct transfer keys and 4 demo traps each', () => {
  assert.equal(CONCEPTS.length, 6);
  for (const c of CONCEPTS) {
    assert.equal(c.transfer.choices.filter((x) => x.id === c.transfer.correct).length, 1, c.id);
    assert.equal(new Set(c.transfer.choices.map((x) => x.id)).size, c.transfer.choices.length, c.id + ' choice ids');
    assert.equal(c.demoTraps.length, 4, c.id + ' demo traps');
    assert.ok(c.teacherMove && c.expertMisconception && c.question && c.correctAnswer, c.id);
    for (const t of c.demoTraps) assert.ok(t.wrongAnswer && t.reason && t.counterexample, c.id + ' trap fields');
  }
});

test('assignConcepts gives every concept equal share across two rounds', () => {
  const counts = Object.fromEntries(CONCEPTS.map((c) => [c.id, 0]));
  for (let i = 0; i < 12; i++) {
    const a = assignConcepts(i);
    assert.equal(a.length, 2); assert.notEqual(a[0], a[1]);
    a.forEach((id) => { counts[id] += 1; });
  }
  assert.deepEqual(Object.values(counts), [4, 4, 4, 4, 4, 4]);
});

test('nickname and trap validation fail closed with explicit codes', () => {
  assert.equal(normalizeNickname('  Maya   R.  '), 'Maya R.');
  assert.throws(() => normalizeNickname('a'), (e) => e instanceof ValidationError && e.code === 'NICKNAME_TOO_SHORT');
  assert.throws(() => normalizeNickname('x'.repeat(25)), (e) => e.code === 'NICKNAME_TOO_LONG');
  const ok = validateTrapInput('fractions', { wrongAnswer: '2/5', reason: 'Add tops and bottoms.', counterexample: 'Two halves would be 2/4.' });
  assert.equal(ok.wrongAnswer, '2/5');
  assert.throws(() => validateTrapInput('nope', { wrongAnswer: 'x', reason: 'y' }), (e) => e.code === 'UNKNOWN_CONCEPT');
  assert.throws(() => validateTrapInput('fractions', { wrongAnswer: '', reason: 'x' }), (e) => e.code === 'WRONG_ANSWER_REQUIRED');
  assert.throws(() => validateTrapInput('fractions', { wrongAnswer: '5/6', reason: 'It is correct.' }), (e) => e.code === 'NOT_WRONG');
  for (const [cid, text] of [['fractions', '10/12'], ['fractions', '0.5'], ['algebra', 'x=6.0'], ['negatives', '5.0'], ['probability', '50%']]) {
    const isCorrectEquivalent = (cid === 'probability' && text === '50%') || (cid === 'fractions' && text === '10/12') || (cid === 'algebra' && text === 'x=6.0') || (cid === 'negatives' && text === '5.0');
    if (isCorrectEquivalent) assert.throws(() => validateTrapInput(cid, { wrongAnswer: text, reason: 'Equivalent to the correct answer.' }), (e) => e.code === 'NOT_WRONG', cid + ' ' + text);
    else assert.doesNotThrow(() => validateTrapInput(cid, { wrongAnswer: text, reason: 'A genuinely wrong answer.' }));
  }
  const equivalentCorrect = [
    ['fractions', '5/6'], ['fractions', '10/12'], ['fractions', '0.833333333'], ['fractions', '0.8333'],
    ['algebra', 'x = 6'], ['algebra', '6'], ['algebra', '18/3'],
    ['negatives', '+5'], ['negatives', '5.0'],
    ['perimeter', '20cm'], ['perimeter', '20 cm'], ['perimeter', '20.0 cm'], ['perimeter', '20'],
    ['probability', '1/2'], ['probability', '0.5'], ['probability', '50%'],
    ['correlation', 'Correlation does not imply causation.'],
    ['probability', '.5'], ['algebra', 'six'], ['fractions', 'five sixths'], ['perimeter', 'twenty'], ['fractions', '0.83'],
  ];
  for (const [cid, text] of equivalentCorrect) {
    assert.throws(() => validateTrapInput(cid, { wrongAnswer: text, reason: 'Equivalent to the correct answer.' }), (e) => e.code === 'NOT_WRONG', cid + ' ' + text);
  }
  const stillWrong = [
    ['fractions', '2/5'], ['algebra', 'x = 14/3'], ['negatives', '-11'],
    ['perimeter', '24 cm'], ['perimeter', '24cm'], ['probability', '1/32'],
    ['correlation', 'Breakfast causes higher scores.'], ['negatives', '-5'], ['fractions', '-5/6'], ['perimeter', '-20 cm'], ['probability', '-1/2'], ['fractions', 'two fifths'],
  ];
  for (const [cid, text] of stillWrong) {
    assert.doesNotThrow(() => validateTrapInput(cid, { wrongAnswer: text, reason: 'A tempting wrong answer.' }), cid + ' ' + text);
  }
  assert.throws(() => validateTrapInput('fractions', { wrongAnswer: 'x'.repeat(81), reason: 'x' }), (e) => e.code === 'WRONG_ANSWER_TOO_LONG');
  assert.throws(() => validateTrapInput('fractions', { wrongAnswer: '2/5', reason: 'x'.repeat(281) }), (e) => e.code === 'REASON_TOO_LONG');
  assert.throws(() => validateTrapInput('fractions', { wrongAnswer: '2/5', reason: 'x', counterexample: 'y'.repeat(201) }), (e) => e.code === 'COUNTEREXAMPLE_TOO_LONG');
});

test('transfer scoring is deterministic and rejects unknown ids', () => {
  assert.equal(scoreTransfer('fractions', 'a'), true);
  assert.equal(scoreTransfer('fractions', 'b'), false);
  assert.throws(() => scoreTransfer('fractions', 'z'), (e) => e.code === 'UNKNOWN_CHOICE');
  assert.throws(() => scoreTransfer('nope', 'a'), (e) => e.code === 'UNKNOWN_CONCEPT');
});

test('demo class is deterministic, labelled, and internally consistent', () => {
  const a = seedDemoSession(createEmptySession('AAAAAA', 123));
  const b = seedDemoSession(createEmptySession('AAAAAA', 123));
  assert.deepEqual(a, b);
  const board = computeBoard(a);
  assert.equal(board.isDemo, true);
  assert.deepEqual(board.stats, { participants: 12, traps: 24, votes: 72, transferAnswers: 72 });
  assert.equal(board.participants.length, 12);
  for (const p of board.participants) { assert.equal(p.authoredConceptIds.length, 2); assert.equal(p.votesCast, 6); assert.equal(p.transferAnswered, 6); }
  assert.equal(board.concepts.length, 6);
  let tieConcepts = 0;
  for (const c of board.concepts) {
    assert.equal(c.traps.length, 4); assert.equal(c.totalVotes, 12); assert.equal(c.transfer.answered, 12);
    const maxVotes = Math.max(...c.traps.map((t) => t.votes));
    assert.equal(c.topVotes, maxVotes); assert.ok(c.topVotes > 0);
    assert.equal(c.topShare > 0 && c.topShare <= 1, true);
    if (c.isTie) {
      tieConcepts += 1;
      assert.equal(c.topTrap, null, 'a tie must not be presented as a single top trap');
      assert.ok(c.tieCount > 1 && c.tieCount === c.topTwo.length);
      for (const t of c.topTwo) assert.equal(t.votes, maxVotes);
    } else {
      assert.ok(c.topTrap);
      assert.equal(c.topTrap.id, c.traps[0].id);
      assert.equal(c.topTrap.votes, maxVotes);
      assert.equal(c.tieCount, 1);
    }
  }
  assert.ok(tieConcepts >= 1, 'the current seeded demo contains a top-tie and must exercise it');
  const selfVotes = Object.entries(a.votes).flatMap(([pid, byConcept]) => Object.entries(byConcept).filter(([cid, tid]) => a.traps[tid]?.participantId === pid));
  assert.equal(selfVotes.length, 0);
  assert.equal(board.authoringAdvantage.authored.n, 24);
  assert.equal(board.authoringAdvantage.other.n, 48);
  assert.ok(board.authoringAdvantage.delta > 0, 'simulated demo should show a positive authored-minus-other difference');
});

test('empty session board is safe', () => {
  const b = computeBoard(createEmptySession('BBBBBB'));
  assert.deepEqual(b.stats, { participants: 0, traps: 0, votes: 0, transferAnswers: 0 });
  assert.equal(b.concepts.length, 6);
  for (const c of b.concepts) { assert.equal(c.topTrap, null); assert.equal(c.topShare, 0); assert.equal(c.transfer.answered, 0); assert.equal(c.transfer.escapedRate, 0); }
  assert.equal(b.authoringAdvantage.authored.n, 0);
  assert.equal(b.authoringAdvantage.delta, 0);
});

test('student state hides author names, expert key and vote counts until the student votes', () => {
  const s = seedDemoSession(createEmptySession('CCCCCC'));
  const pid = Object.keys(s.participants)[0];
  const st = studentState(s, pid);
  assert.equal(st.me.nickname, s.participants[pid].nickname);
  assert.equal(st.me.authoredConceptIds.length, 2);
  assert.equal(st.concepts.length, 6);
  const flat = JSON.stringify(st);
  assert.ok(!flat.includes('expertMisconception'));
  assert.ok(!flat.includes('authorName'));
  assert.ok(!flat.includes('demo-02'), 'other participant ids must not appear in student state');
  assert.equal(st.concepts.find((c) => c.id === 'fractions').correctAnswer, '5/6');
  assert.equal(st.concepts.find((c) => c.id === 'correlation').correctAnswer, null);
  for (const c of st.concepts) {
    for (const t of c.traps) { assert.equal('authorName' in t, false); assert.equal('authorId' in t, false); assert.equal(typeof t.mine, 'boolean'); }
    // The demo seeded votes for every concept, so counts are visible; build a cleaner session to check hiding.
  }
  const live = createEmptySession('DDDDDD');
  live.participants.p1 = { id: 'p1', nickname: 'A', joinedAt: 1, assigned: ['fractions', 'algebra'], authoredConceptIds: [] };
  live.participants.p2 = { id: 'p2', nickname: 'B', joinedAt: 2, assigned: ['fractions', 'algebra'], authoredConceptIds: [] };
  live.traps.t1 = { id: 't1', conceptId: 'fractions', participantId: 'p1', wrongAnswer: '2/5', reason: 'Add tops and bottoms.', counterexample: '', createdAt: 1 };
  live.traps.t2 = { id: 't2', conceptId: 'fractions', participantId: 'p2', wrongAnswer: '2/6', reason: 'Keep denominator.', counterexample: '', createdAt: 2 };
  const before = studentState(live, 'p1').concepts.find((c) => c.id === 'fractions');
  assert.deepEqual(before.traps.map((t) => t.votes), [null, null]);
  assert.deepEqual(before.traps.map((t) => t.mine), [true, false]);
  live.votes.p1 = { fractions: 't2' };
  const after = studentState(live, 'p1').concepts.find((c) => c.id === 'fractions');
  assert.deepEqual(after.traps.map((t) => t.votes), [0, 1]);
  assert.ok(after.traps.every((t) => t.votes !== null));
});

test('publicInfo exposes concepts but no traps or participants', () => {
  const info = publicInfo(seedDemoSession(createEmptySession('EEEEEE')));
  assert.equal(info.participantCount, 12); assert.equal(info.concepts.length, 6);
  assert.ok(!('traps' in info)); assert.ok(!JSON.stringify(info).includes('Maya R.'));
});
