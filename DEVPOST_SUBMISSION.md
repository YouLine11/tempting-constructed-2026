# ConstructEd 2026 — staged submission for Tempting

**Status:** NOT SUBMITTED. The human entrant must review, publish/attach the project as needed, and submit from their Devpost account before **2026-12-29 06:45 CET** (2026-12-28 11:45 PM CST). The scout recommends submitting on Dec 28 evening CET, not in the early hours of Dec 29.

## Verified challenge facts

- Page: https://constructed-2026.devpost.com/
- Rules: https://constructed-2026.devpost.com/rules
- Eligibility: ages 13+ only; students only; companies/professional organizations excluded; all countries/territories excluding standard exceptions. The entrant is a 15-year-old student in Spain, so the “students only” label is satisfied.
- Deadline: 2026-12-29 06:45 CET (2026-12-28 11:45 PM CST).
- Entry fee: free. Prizes: 1st $250, 2nd $150, 3rd $100.
- Required submission item: the **project write-up**. Track items beyond the write-up are optional suggestions. The entry is not required to fit a single track.
- AI assistants/coding agents are permitted; AI disclosure is encouraged and does not affect judging.
- Judging: Clarity and Significance of Educational Problem 30%; Creativity and Originality 25%; Quality of Solution or Prototype 25%; Depth of Evaluation and Planning 20%.
- Visible participant count during scouting: 613 → 616. First edition, so there are no prior ConstructEd winners to study.

## Project fields

**Project name:** Tempting

**Tagline:** The quiz where being wrong is the assignment.

**Suggested track:** App/Software Development (the entry is not required to fit one track).

**What it does (short):** Students write the tempting wrong answer and the flawed rule behind it; the class votes on which trap would fool most; the teacher gets a live board of the class’s own misconceptions and a short, deterministic exit ticket.

**How I built it:** A zero-dependency Node server with an in-memory session store and a plain HTML/CSS/ES-module client. Six concepts carry an expert misconception, a teacher next move, four demo traps and a separate transfer item. The server validates trap text, prevents self-voting, hides student vote counts until a vote is cast, and scores the exit ticket against a fixed key. The teacher board polls the server and renders verdict cards, all traps, a class roster and a descriptive authored-vs-other comparison. Tests use Node’s built-in runner and the Chrome DevTools Protocol.

**Challenges I ran into:** Designing an assignment rule that gives every student two concepts while keeping every concept equally represented; making the vote feel anonymous without hiding it from the teacher; preventing bandwagon voting by hiding counts until a vote; keeping the student API from leaking classmate names, the expert key or locked trap edits; deciding how much to build for a five-day sprint without claiming outcomes we do not have.

**What I'm proud of:** A specific combination — students author the tempting wrong answer plus the flawed rule, peers vote on temptation, and the teacher gets a class-authored map with an expert key, next moves and a transfer exit ticket. I did not find that exact combination in the visible field, while acknowledging the established roots in student-generated MCQs (e.g. PeerWise) and classroom voting. A live board a judge can run alone with the seeded demo (including an explicit four-way tie in adding negatives); projector mode; deterministic exit-ticket scoring; 10 Node tests and a 40-check browser suite (rerun before submitting; it now also covers 390px/360px layout, the simulated-panel stamp and toast non-overlap), including token-gated teacher access and immutable votes; a pre-specified pilot design with an explicit power simulation; a clear split between what is tested and what is only planned.

**What I learned:** Most “diagnose the reason” tools make the item writer do the cognitive work. Moving that work to the student changes both the data and the classroom conversation. I also learned to keep the demo obviously simulated and to call the authored-vs-other gap descriptive; a small generated number is not an efficacy result.

**What is next:** File persistence and a printable QR join code; a teacher concept editor; the Stage 1 validity study with adult volunteers (kappa/AUC); the pre-specified Stage 2 pilot (registration pending) in the first available class; an offline fallback for locked-down school Wi-Fi.

**Built with:** JavaScript, HTML, CSS, Node.js, in-memory sessions, localStorage, Chrome DevTools Protocol, Node test runner.

## Live links and artifacts

- **Live demo (zero-card Render free tier):** https://tempting-constructed-2026.onrender.com/ — click Try the live demo board. The instance may take up to a minute to wake from sleep.
- **Public repo:** https://github.com/YouLine11/tempting-constructed-2026
- **Packaged zip:** `tempting/dist/tempting-constructed-2026.zip`
- **Screenshots:** `tempting/demo/` (home-desktop.png, demo-board.png, student-write.png, student-vote.png, student-exit.png, live-board.png).

The demo is synthetic and labelled. No classroom data exists.

## Paste-ready write-up

Use the contents of WRITEUP.md. It maps to all four judging criteria and keeps evidence, demonstration and plans separate.

## Final human checklist

- [ ] Read WRITEUP.md and this file; edit wording that does not sound like you.
- [ ] Run node server.mjs and open http://127.0.0.1:4180/; on the home page click Try the live demo board, try projector mode, then start a live session and join on your phone using the printed network URL.
- [ ] Try one real student flow on the same Wi-Fi: join, write two traps, vote, submit the exit ticket. Confirm the teacher board updates.
- [ ] Publish the project and replace the demo-link placeholder in the write-up. Add screenshots (demo-board.png is the strongest single image).
- [ ] Log into Devpost, open ConstructEd 2026, create the submission, paste the write-up, add built-with tags, and submit before 2026-12-29 06:45 CET.
- [ ] Do not claim classroom results. The current submission reports only executed tests, a labelled synthetic demo, and a pre-specified plan with registration pending.
