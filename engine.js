import { CONCEPTS, CONCEPT_BY_ID, CONCEPT_IDS, TOTAL_CONCEPTS } from './concepts.js';

export class ValidationError extends Error {
  constructor(code, message) { super(message); this.name = 'ValidationError'; this.code = code; }
}

export const LIMITS = { nickname: 24, wrongAnswer: 80, reason: 280, counterexample: 200 };
export function clampRate(n, d) { return d > 0 ? n / d : 0; }
export function pct(x) { return Math.round((Number(x) || 0) * 1000) / 10; }

const ANSWER_UNITS = /(?:centimet(?:er|re)s?|cms?|millimet(?:er|re)s?|mms?|met(?:er|re)s?|units?|u)$/;
function numericValue(value) {
  let s = String(value ?? '').trim().toLowerCase().replace(/\u2212/g, '-').replace(/\s+/g, ' ');
  s = s.replace(/^x\s*=\s*/, '');
  s = s.replace(/[.,;:]+$/g, '').trim();
  s = s.replace(/\s*(?:centimet(?:er|re)s?|cms?|millimet(?:er|re)s?|mms?|met(?:er|re)s?|units?|u)$/i, '');
  s = s.replace(/\s+/g, '');
  if (s.endsWith('%')) { const n = Number(s.slice(0, -1)); return Number.isFinite(n) ? n / 100 : null; }
  const fraction = s.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\/([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/);
  if (fraction) { const n = Number(fraction[1]); const d = Number(fraction[2]); return d === 0 ? null : n / d; }
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return Number(s);
  return null;
}
function textValue(value) {
  return String(value ?? '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const CORRELATION_CORRECT_FORMS = new Set([
  'breakfast is associated with higher scores but the study does not prove that breakfast causes them',
  'breakfast is associated with higher scores but that does not prove that breakfast causes them',
  'eating breakfast is associated with higher scores but the study does not prove that breakfast causes them',
  'correlation does not imply causation',
  'correlation is not causation',
  'association is not causation',
  'association does not imply causation',
  'the study shows an association but not causation',
  'the study shows an association not causation'
]);
const CORRECT_WORD_FORMS = {
  fractions: new Set(['five sixths', 'five sixth', 'five over six', '5 sixths']),
  algebra: new Set(['six', 'positive six', 'plus six']),
  negatives: new Set(['five', 'positive five', 'plus five']),
  perimeter: new Set(['twenty', 'twenty cm', 'twenty centimeters', 'twenty centimetres']),
  probability: new Set(['one half', 'a half', 'half', 'one over two'])
};
function answerIsCorrect(concept, value) {
  const text = String(value ?? '').trim();
  if (text.toLowerCase() === String(concept.correctAnswer ?? '').trim().toLowerCase()) return true;
  const normalized = textValue(text);
  if (concept.id === 'correlation') return normalized === textValue(concept.correctAnswer) || CORRELATION_CORRECT_FORMS.has(normalized);
  if (normalized && CORRECT_WORD_FORMS[concept.id] && CORRECT_WORD_FORMS[concept.id].has(normalized)) return true;
  const a = numericValue(text);
  const b = numericValue(concept.correctAnswer);
  return a !== null && b !== null && Math.abs(a - b) < 0.005;
}

export function normalizeNickname(value) {
  const nickname = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  if (nickname.length < 2) throw new ValidationError('NICKNAME_TOO_SHORT', 'Use a nickname with at least 2 characters.');
  if (nickname.length > LIMITS.nickname) throw new ValidationError('NICKNAME_TOO_LONG', 'Keep the nickname to 24 characters or fewer.');
  return nickname;
}

export function validateTrapInput(conceptId, input) {
  const concept = CONCEPT_BY_ID.get(conceptId);
  if (!concept) throw new ValidationError('UNKNOWN_CONCEPT', 'That concept is not in this session.');
  const wrongAnswer = String(input?.wrongAnswer ?? '').trim();
  const reason = String(input?.reason ?? '').trim();
  const counterexample = String(input?.counterexample ?? '').trim();
  if (!wrongAnswer) throw new ValidationError('WRONG_ANSWER_REQUIRED', 'Write the tempting wrong answer.');
  if (wrongAnswer.length > LIMITS.wrongAnswer) throw new ValidationError('WRONG_ANSWER_TOO_LONG', 'Keep the wrong answer to 80 characters or fewer.');
  if (!reason) throw new ValidationError('REASON_REQUIRED', 'Say why the wrong answer is tempting.');
  if (reason.length > LIMITS.reason) throw new ValidationError('REASON_TOO_LONG', 'Keep the reason to 280 characters or fewer.');
  if (counterexample.length > LIMITS.counterexample) throw new ValidationError('COUNTEREXAMPLE_TOO_LONG', 'Keep the optional check to 200 characters or fewer.');
  if (answerIsCorrect(concept, wrongAnswer)) throw new ValidationError('NOT_WRONG', 'That is the correct answer or an equivalent form. Write the answer a classmate would wrongly pick.');
  return { conceptId, wrongAnswer, reason, counterexample };
}

export function assignConcepts(index) {
  const i = ((Number(index) || 0) % TOTAL_CONCEPTS + TOTAL_CONCEPTS) % TOTAL_CONCEPTS;
  return [CONCEPT_IDS[i], CONCEPT_IDS[(i + 1) % TOTAL_CONCEPTS]];
}

export function createEmptySession(code, now = Date.now()) {
  return { code, createdAt: now, isDemo: false, teacherToken: null, participants: {}, traps: {}, votes: {}, transfer: {}, participantCounter: 0 };
}

export function seedDemoSession(session) {
  session.isDemo = true;
  const names = ['Maya R.', 'Diego S.', 'Aisha K.', 'Liam M.', 'Sofia T.', 'Noah B.', 'Leila H.', 'Mateo L.', 'Nina P.', 'Omar D.', 'Elena A.', 'Kai C.'];
  let t = 90210; const rand = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const base = 1766500000000;
  const conceptAuthorCount = Object.fromEntries(CONCEPT_IDS.map((id) => [id, 0]));
  names.forEach((nickname, i) => {
    const id = 'demo-' + String(i + 1).padStart(2, '0');
    const assigned = assignConcepts(i);
    session.participants[id] = { id, nickname, joinedAt: base + i * 1000, assigned, authoredConceptIds: [], demo: true };
    for (const conceptId of assigned) {
      const concept = CONCEPT_BY_ID.get(conceptId);
      const slot = conceptAuthorCount[conceptId]++;
      const template = concept.demoTraps[slot % concept.demoTraps.length];
      const trapId = 'demo-trap-' + conceptId + '-' + slot;
      session.traps[trapId] = { id: trapId, conceptId, participantId: id, wrongAnswer: template.wrongAnswer, reason: template.reason, counterexample: template.counterexample, createdAt: base + i * 1000 + slot + 1, demo: true };
      session.participants[id].authoredConceptIds.push(conceptId);
    }
  });
  const pids = Object.keys(session.participants);
  for (const pid of pids) {
    session.votes[pid] = {};
    for (const conceptId of CONCEPT_IDS) {
      const traps = Object.values(session.traps).filter((x) => x.conceptId === conceptId && x.participantId !== pid).sort((a, b) => a.createdAt - b.createdAt);
      if (!traps.length) continue;
      const weights = [7, 3, 2, 1].slice(0, traps.length);
      const total = weights.reduce((a, b) => a + b, 0);
      let pick = rand() * total; let chosen = traps[traps.length - 1];
      for (let i = 0; i < traps.length; i++) { pick -= weights[i]; if (pick <= 0) { chosen = traps[i]; break; } }
      session.votes[pid][conceptId] = chosen.id;
    }
  }
  for (const pid of pids) {
    const p = session.participants[pid];
    const mastery = 0.3 + 0.45 * rand();
    session.transfer[pid] = {};
    for (const concept of CONCEPTS) {
      const authored = p.authoredConceptIds.includes(concept.id);
      const pCorrect = Math.max(0.08, Math.min(0.95, mastery + (authored ? 0.16 : -0.02)));
      const choiceId = rand() < pCorrect ? concept.transfer.correct : concept.transfer.choices.find((c) => c.id !== concept.transfer.correct).id;
      session.transfer[pid][concept.id] = choiceId;
    }
  }
  return session;
}

function tallyVotes(session) {
  const voteCounts = {}; const conceptVoteTotals = Object.fromEntries(CONCEPT_IDS.map((id) => [id, 0]));
  for (const [pid, votesByConcept] of Object.entries(session.votes || {})) {
    if (!session.participants[pid]) continue;
    for (const [conceptId, trapId] of Object.entries(votesByConcept || {})) {
      const trap = session.traps[trapId];
      if (!trap || trap.conceptId !== conceptId) continue;
      voteCounts[trapId] = (voteCounts[trapId] || 0) + 1;
      conceptVoteTotals[conceptId] = (conceptVoteTotals[conceptId] || 0) + 1;
    }
  }
  return { voteCounts, conceptVoteTotals };
}

export function computeBoard(session) {
  const pids = Object.keys(session.participants);
  const { voteCounts, conceptVoteTotals } = tallyVotes(session);
  const participants = pids.map((pid) => {
    const p = session.participants[pid];
    const transfer = {}; let transferAnswered = 0, transferCorrect = 0;
    for (const concept of CONCEPTS) {
      const choiceId = session.transfer?.[pid]?.[concept.id];
      if (!choiceId) continue;
      transferAnswered += 1;
      const correct = choiceId === concept.transfer.correct;
      if (correct) transferCorrect += 1;
      transfer[concept.id] = { choiceId, correct };
    }
    return {
      nickname: p.nickname, demo: Boolean(p.demo), assigned: p.assigned,
      authoredConceptIds: p.authoredConceptIds || [], trapCount: Object.values(session.traps).filter((t) => t.participantId === pid).length,
      votesCast: Object.keys(session.votes?.[pid] || {}).length, transfer, transferAnswered, transferCorrect
    };
  }).sort((a, b) => a.nickname.localeCompare(b.nickname));

  const concepts = CONCEPTS.map((concept) => {
    const traps = Object.values(session.traps).filter((t) => t.conceptId === concept.id).map((t) => ({
      id: t.id, conceptId: t.conceptId, wrongAnswer: t.wrongAnswer, reason: t.reason, counterexample: t.counterexample,
      votes: voteCounts[t.id] || 0, voteShare: clampRate(voteCounts[t.id] || 0, conceptVoteTotals[concept.id]),
      authorName: session.participants[t.participantId]?.nickname || 'Unknown', createdAt: t.createdAt,
      authorIsDemo: Boolean(session.participants[t.participantId]?.demo)
    })).sort((a, b) => b.votes - a.votes || a.createdAt - b.createdAt);
    const votedTraps = traps.filter((t) => t.votes > 0);
    const topVotes = votedTraps[0]?.votes || 0;
    const tiedTop = votedTraps.filter((t) => t.votes === topVotes);
    const topTrap = tiedTop.length === 1 ? tiedTop[0] : null;
    const topTwo = tiedTop.length > 1 ? tiedTop : votedTraps.slice(0, 2);
    const transferRows = pids.map((pid) => ({ pid, choiceId: session.transfer?.[pid]?.[concept.id] })).filter((x) => x.choiceId);
    const correct = transferRows.filter((x) => x.choiceId === concept.transfer.correct).length;
    return {
      id: concept.id, name: concept.name, question: concept.question, correctAnswer: concept.correctAnswer,
      expertMisconception: concept.expertMisconception, teacherMove: concept.teacherMove,
      traps, totalVotes: conceptVoteTotals[concept.id], topTrap, topShare: topVotes > 0 ? clampRate(topVotes, conceptVoteTotals[concept.id]) : 0, topVotes, tieCount: tiedTop.length, isTie: tiedTop.length > 1, topTwo,
      transfer: { itemId: concept.id + '-transfer', prompt: concept.transfer.prompt, choices: concept.transfer.choices, answered: transferRows.length, correct, escapedRate: clampRate(correct, transferRows.length) }
    };
  });

  const authoredStats = { n: 0, correct: 0 }; const otherStats = { n: 0, correct: 0 };
  for (const row of participants) {
    for (const concept of CONCEPTS) {
      const answer = row.transfer[concept.id]; if (!answer) continue;
      const target = row.authoredConceptIds.includes(concept.id) ? authoredStats : otherStats;
      target.n += 1; if (answer.correct) target.correct += 1;
    }
  }
  const authoringAdvantage = {
    authored: { n: authoredStats.n, correct: authoredStats.correct, rate: clampRate(authoredStats.correct, authoredStats.n) },
    other: { n: otherStats.n, correct: otherStats.correct, rate: clampRate(otherStats.correct, otherStats.n) },
    delta: clampRate(authoredStats.correct, authoredStats.n) - clampRate(otherStats.correct, otherStats.n)
  };
  const totalTraps = Object.keys(session.traps).length;
  const totalVotes = Object.values(voteCounts).reduce((a, b) => a + b, 0);
  const transferAnswers = participants.reduce((a, p) => a + p.transferAnswered, 0);
  return {
    code: session.code, isDemo: Boolean(session.isDemo), createdAt: session.createdAt,
    stats: { participants: pids.length, traps: totalTraps, votes: totalVotes, transferAnswers },
    concepts, participants, authoringAdvantage
  };
}

export function studentState(session, participantId) {
  const p = session.participants[participantId];
  if (!p) throw new ValidationError('PARTICIPANT_NOT_FOUND', 'That participant is not in this session.');
  const { voteCounts } = tallyVotes(session);
  const myVotes = session.votes?.[participantId] || {};
  const myTransfer = session.transfer?.[participantId] || {};
  const authoredConceptIds = Object.values(session.traps).filter((t) => t.participantId === participantId).map((t) => t.conceptId);
  const concepts = CONCEPTS.map((concept) => {
    const traps = Object.values(session.traps).filter((t) => t.conceptId === concept.id).sort((a, b) => a.createdAt - b.createdAt).map((t) => ({
      id: t.id, wrongAnswer: t.wrongAnswer, reason: t.reason, counterexample: t.counterexample,
      mine: t.participantId === participantId,
      votes: myVotes[concept.id] ? (voteCounts[t.id] || 0) : null
    }));
    return { id: concept.id, name: concept.name, question: concept.question, correctAnswer: p.assigned.includes(concept.id) ? concept.correctAnswer : null,
      transfer: { itemId: concept.id + '-transfer', prompt: concept.transfer.prompt, choices: concept.transfer.choices }, traps };
  });
  const votedCount = Object.keys(myVotes).length;
  const transferAnswered = Object.keys(myTransfer).length;
  return {
    code: session.code, isDemo: Boolean(session.isDemo),
    me: { id: p.id, nickname: p.nickname, assigned: p.assigned, authoredConceptIds, myVotes, myTransfer },
    concepts,
    progress: { authored: authoredConceptIds.length, voted: votedCount, transferAnswered }
  };
}

export function publicInfo(session) {
  return {
    code: session.code, exists: true, isDemo: Boolean(session.isDemo),
    participantCount: Object.keys(session.participants).length,
    concepts: CONCEPTS.map((c) => ({ id: c.id, name: c.name, question: c.question }))
  };
}

export function scoreTransfer(conceptId, choiceId) {
  const concept = CONCEPT_BY_ID.get(conceptId);
  if (!concept) throw new ValidationError('UNKNOWN_CONCEPT', 'Unknown transfer concept.');
  if (!concept.transfer.choices.some((c) => c.id === choiceId)) throw new ValidationError('UNKNOWN_CHOICE', 'Unknown answer choice.');
  return choiceId === concept.transfer.correct;
}
