import fs from 'node:fs';
import { createEmptySession, seedDemoSession, computeBoard } from '../engine.js';
const board = computeBoard(seedDemoSession(createEmptySession('DEMO01', 123)));
fs.mkdirSync('evidence', { recursive: true });
fs.writeFileSync('evidence/demo-board-snapshot.json', JSON.stringify({ generatedAt: new Date().toISOString(), seed: 123, note: 'Synthetic mechanics snapshot. Not human data.', stats: board.stats, authoringAdvantage: board.authoringAdvantage, concepts: board.concepts.map((c) => ({ id: c.id, topTrap: c.topTrap && { wrongAnswer: c.topTrap.wrongAnswer, votes: c.topTrap.votes, voteShare: c.topTrap.voteShare, author: c.topTrap.authorName }, totalVotes: c.totalVotes, transfer: c.transfer })) }, null, 2));
console.log('SNAPSHOT', JSON.stringify({ stats: board.stats, advantage: board.authoringAdvantage }));
