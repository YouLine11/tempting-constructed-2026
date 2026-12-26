# Tempting — evaluation plan and what is actually proven

## 1. Inventory of evidence

| Claim | Status | Evidence |
|---|---|---|
| Six concepts each have one expert-keyed misconception, a transfer item with one correct choice, and four demo traps | Proven by construction | tests/engine.test.mjs; concepts.js |
| Validation rejects blank, over-length and correct-answer traps; assigns exactly two balanced concepts per student | Proven by execution | tests/engine.test.mjs, tests/api.test.mjs |
| A live session supports token-gated teacher board, join, author (API re-author before the first vote; no UI edit control), one immutable vote per concept, no self-vote, trap lock on first vote, and a transfer answer that locks after first submit and leaks no correctness | Proven by execution (API tests); browser run not re-run after the 26 December UI changes | tests/api.test.mjs; tests/e2e.mjs |
| Student API state omits classmate names, expert key and unvoted counts | Proven by execution | tests/engine.test.mjs, tests/api.test.mjs |
| Demo class is deterministic and labelled; 12 simulated students, 24 traps, 72 votes, 72 exit answers | Proven by execution | tests/engine.test.mjs |
| Browser flow works end to end, exports CSV/JSON, hides names in projector mode | Last recorded run predates the final UI changes; not current evidence | tests/e2e.mjs |
| Demo’s authored-vs-other exit-ticket gap reflects authoring | **Not proven** — the demo is synthetic and constructed | engine.js seedDemoSession; UI label “Simulated demo class” |
| Peer temptation identifies expert-valid traps in real life | **Not yet tested** | Stage 1 protocol below |
| Authoring a trap improves later transfer accuracy | **Not yet tested** | Stage 2 pre-specified pilot below (registration pending) |
| Real classroom usability | **Not yet tested** | Stage 2 feasibility measures |

## 2. Stage 1 — does peer temptation track expert-valid traps?

**Question.** If a class votes on student-authored traps, does the peer plurality identify traps that actually target the expert-keyed misconception?

**Design (descriptive, not powered).** Recruit 12–20 adult volunteers (not a classroom; team, friends, family, colleagues). Each volunteer is randomly assigned two of the six concepts and writes one trap for each, using the live authoring form. All volunteers then vote on all traps, one vote per concept, with counts hidden until they vote. Two independent raters, blind to vote counts, code every trap as valid (the wrong answer and reason target the keyed misconception) or invalid. A third rater adjudicates disagreements.

**Measures.**
- Cohen’s kappa for agreement between the two raters.
- AUC of the peer temptation rate for predicting expert-valid traps.
- Spearman correlation between the author’s own vote share and validity (bias check).
- Descriptive counts of invalid traps, self-reported time, and usability comments.

**Decision rule.** If the AUC is close to chance (roughly below 0.6) or kappa is poor, the central assumption of peer temptation is weak and we report that. If it is high, we have pre-classroom evidence that the vote carries validity signal. With only 12–20 volunteers and 24–40 traps, AUC and kappa estimates will be very uncertain; this is a signal check, not a precise estimate. This stage does not test learning.

**Status:** protocol ready; not run. The prototype exposes the needed artifacts through the JSON export.

## 3. Stage 2 — the Authoring Advantage pre-specified pilot (registration pending)

**Design.** One class of n ≈ 25–35 students, six concepts. Each student authors 2 of the 6 concepts; assignment is permuted-block randomized (the prototype’s deterministic balanced assignment is replaced); every student sees and votes on all six. This isolates authoring from exposure. Pre-test: six items, one per concept, before authoring. Teaching interval: teacher uses the board’s next moves. Transfer test: 12 new items, two per concept, 5–7 days later. No high-stakes use; coded IDs; consent/assent per school policy.

**Primary outcome.** Item-level transfer accuracy on authored concepts minus non-authored concepts (within student). **Secondary outcomes:** validity of authored traps (kappa), peer temptation rate, teacher board’s top idea vs expert key, student-reported difficulty, teacher time-to-next-move.

**Pre-specified analysis.** Mixed-effects logistic regression with random intercepts for student and item; fixed effect authored; report odds ratio with 95% CI. Robustness: paired t-test on each student’s authored-minus-other accuracy. Intention-to-treat; missing responses handled as missing, not imputed; no exclusions except missing. No LLM judge; the outcome is a scored item response.

**Power.** Deterministic simulation, seed 20261224, 2,000 replications per cell (evaluation/power-simulation.mjs):

| Students | OR 1.5 | OR 2.0 | OR 2.5 | OR 3.0 |
|---:|---:|---:|---:|---:|
| 30 | 35% | 73% | 93% | 98% |
| 60 | 60% | 96% | 100% | 100% |

The paired-t approximation is a planning tool; the mixed-effects model should be somewhat more efficient. This is a pilot powered only for large effects. A null is a possible and reportable result. No efficacy claim will be made beyond the sample.

**Threats to validity and honest limits.** No blinding; authoring time and novelty are confounds; one class; teacher effects; transfer after 5–7 days may decay; only six concepts; items and key written by the team; peer votes may reflect popularity or readability rather than cognitive temptation; students may write weak traps; students see the correct answer during authoring, so a closed-book authoring arm is a future test. The design should be treated as a first signal, not a definitive trial.

## 4. Feasibility and product metrics (classroom use)

- Cold start to first submitted trap; target under 90 seconds on a phone.
- Session completion: proportion who author both traps, vote and answer the exit ticket.
- Teacher usability: think-aloud with 2–4 teachers, dashboard-to-next-move time; target under five minutes.
- Technical: 30 concurrent clients on the local network; no lost votes; recovery of a session after page refresh.
- Privacy: no names beyond chosen nicknames; export; clear sessions on restart.

## 5. Data and reproducibility

- The board export (JSON) contains session code, simulated flag, aggregated stats, all traps (with votes and authors), participants and transfer answers. CSV contains one row per trap.
- No student accounts, email addresses, IP logging or audio/video are used. The prototype stores sessions in memory only; teachers are told to export before closing the server.
- The demo is generated by a seeded function in engine.js. The exact demo numbers in the README/write-up can be reproduced by **node --test tests/*.test.mjs** and by reading the seedDemoSession test; the E2E report records one browser run.
- No human data is included in this repository.

## 6. What would falsify the product claim

- Stage 1: peer temptation rate is unassociated with expert-valid traps (AUC near 0.5) or raters cannot agree on validity.
- Stage 2: authored concepts show no transfer advantage and the confidence interval rules out effects of practical interest; or the board’s top ideas fail to match expert keys in a way teachers find unhelpful.
- Product: teachers cannot read the board in five minutes, or students produce mostly unserious traps.

We would publish these results, not hide them. The current submission claims none of them.
