# Tempting — the quiz where being wrong is the assignment

**Tempting** is a local-first classroom prototype built for **ConstructEd 2026**. Students do not choose from ready-made answers. They write the tempting wrong answer and the flawed rule behind it. The class votes on which trap would fool most classmates. The teacher gets a live board of the class’s own misconceptions, a ten-minute next move for each concept, and a deterministic exit ticket to see who escaped.

**Live demo:** https://tempting-constructed-2026.onrender.com/ (free Render instance; it may take up to a minute to wake). Click **Load demo class** for the seeded teacher board.  
**Source:** https://github.com/YouLine11/tempting-constructed-2026

![Teacher board](demo/demo-board.png)

## Why this exists

A normal quiz records the answer and throws away the reasoning. Most “answer + reason” diagnostics still hand the student the reasons. Tempting moves the diagnostic act to the student: writing a plausible trap calls for modelling how a classmate might think, not just recalling the correct answer. The peer temptation vote then tells the teacher which wrong idea the class actually finds plausible — not just what an expert predicted.

The project is built around a simple inversion: **the app does not generate the misconceptions; the students do.**

## Run it locally

Requires Node.js 20+ and no third-party packages.

~~~powershell
cd tempting
node server.mjs
~~~

Open http://127.0.0.1:4180/. The server prints a local and a network address. Students on the same Wi-Fi open the network address and join with the six-character code.

- **Teacher board:** Start a live session or click **Load the simulated demo class**. The demo seeds 12 simulated students (24 traps, 72 peer votes, 72 exit-ticket answers) and is labelled everywhere as simulated.
- **Student:** open **Join**, enter the code, choose a nickname, write two traps for two assigned concepts, vote on the class’s traps, then take the six-question exit ticket.
- **Projector mode:** hides author names and the class roster on the teacher board.

Sessions live in server memory. Restarting the server clears them; use **Export JSON** on the board first. Nothing is sent to an external service.

## What is in the prototype

- **Six concepts with an expert key:** adding fractions, solving equations, adding negative numbers, perimeter vs area, independence, correlation vs causation. Each has an authoring prompt, a correct answer, an expert misconception, a teacher move, four demo traps, and a separate transfer item.
- **Balanced authoring:** each student gets two concepts; across 12 participants every concept gets four authors.
- **Trap validation:** wrong answers must be non-empty, <=80 characters, and cannot equal or be numerically equivalent to the correct answer (basic fraction/decimal/percent canonicalisation; teacher review is still required); the tempting reason is required (<=280 characters); the counterexample is optional (<=200 characters). Students may edit a trap only before it has votes, and a trap locks on its first vote.
- **Anonymous peer voting:** one vote per student per concept, locked on first cast; voting for your own trap is rejected; counts are hidden from a student until they vote on that concept; vote counts cannot be changed.
- **Live teacher board:** polls the server every 1.6 s; most-voted trap or an explicit tie per concept, vote share, all authored traps, expert key, next move, exit-ticket escape rates, descriptive authored-vs-other comparison (hidden below 8 authored and 8 other answers), class roster.
- **Deterministic exit ticket:** six new items, one per concept; server-side scoring against a fixed key; no LLM judge. The student never receives correctness feedback.
- **Exports:** JSON (full board) and CSV (one row per trap) for the teacher.
- **Privacy basics:** nicknames only, no accounts, no email, no analytics, no third-party scripts. The teacher board requires a per-session teacher key created with the session and kept in that browser; each participant gets a secret token; student state hides classmate names, the expert key, non-assigned correct answers and counts until a vote is cast. Transfer answers are immutable after first submit.

## Proof and tests

~~~powershell
npm test                  # 10 Node tests: engine + live HTTP API
node tests/e2e.mjs        # 40 browser checks, requires server + headless Chrome on port 9333
~~~

Current results:

- **Node tests: 10/10 passed** (concept shape, balanced assignment, validation/fail-closed cases, deterministic transfer scoring, demo consistency, privacy of student state, full live-session API flow, read-only demo).
- **Browser E2E: 40/40 passed, 0 uncaught browser exceptions** (home, mobile overflow, demo board, top-tie rendering, teacher-key storage, projector mode, CSV/JSON downloads, live session creation, student join, two authored traps, peer voting, hidden counts, six-question exit ticket, deterministic 3-of-6 scoring for the E2E student, no-key teacher request rejected, small-n authoring panel hidden, teacher board after live activity).
- **Power simulation:** deterministic, seeded, at n=30 detects OR 2.0 with ~73% power and OR 2.5 with ~93%; OR 1.5 only ~35%. At n=60, ~96% for OR 2.0. This is a planning calculation, not classroom evidence. See evaluation/power-simulation-results.md.

**Honest limits of the evidence.** The demo is synthetic and labelled. The authored-vs-other panel in the demo is generated mechanics, not an efficacy result. No classroom has used Tempting yet. The evaluation plan describes a validity study (Stage 1) and a pre-specified pilot (Stage 2; registration pending); neither has been run. The demo’s negatives concept is a four-way top tie, and the board now renders ties as ties rather than picking a consensus.

## File map

- index.html, styles.css — landing page, teacher board and student UI
- app.js — UI, routing, polling, exports, event handling
- concepts.js — six concepts, expert keys, demo traps, transfer items
- engine.js — pure validation, assignment, demo seeding, board/student aggregation, transfer scoring
- server.mjs — zero-dependency HTTP server: static files, JSON API, in-memory sessions
- tests/engine.test.mjs, tests/api.test.mjs — Node tests
- tests/e2e.mjs — Chrome DevTools Protocol browser checks
- evaluation/power-simulation.mjs, evaluation/power-simulation-results.md — planning calculation
- evidence/e2e-report.json — exact browser-check report
- demo/ — screenshots generated from the running app
- WRITEUP.md — the project write-up (the required ConstructEd submission item)
- EVALUATION_PLAN.md — what is proven, what is not, and the Stage 1 / Stage 2 designs
- DEVPOST_SUBMISSION.md — staged submission text and human checklist

## Design and security notes

- The server binds 0.0.0.0 by default so phones on the same local network can join. The join code lets a student join; it does not open the teacher board. The board requires the per-session teacher key, and participant writes require the per-participant token issued at join. These are bearer secrets stored in localStorage; do not share them, and do not run this on an untrusted network with sensitive data.
- Sessions are in memory and are not persisted. This is a classroom prototype, not a multi-tenant service.
- No third-party dependencies or CDNs, so it works offline once Node is installed.
- There is no account login. In a real school, run it on the teacher’s laptop and share only the join code. Opening the board on a different device requires that session’s teacher key.
- The expert key is for the teacher. Student state never contains it, and the teacher board endpoint rejects requests without the teacher key.

## AI-use disclosure

This prototype was built during an overnight session by an AI coding agent (DeepSeek Harness, DeepSeek V4.1 Flash) under the entrant’s direction and constraints. AI assisted with problem framing, code, tests, interface copy, research summarisation and adversarial review. Every claim in the submission should be checked against the repository evidence. The entrant will review and approve the final submission before it is posted. ConstructEd permits AI use and encourages disclosure.
