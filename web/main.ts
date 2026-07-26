// Triple Feature — local web build.
// The UI is a THIN renderer over the tested core: it imports the real reducers
// (round.ts), the real scoring (scoring.ts), and the validated seed deck. No game
// rule is re-implemented here (CLAUDE.md §9).
//
// Screens: home -> play (a run of ROUND_COUNT films) -> summary -> home.
import {
  startRound,
  submitGuess,
  unlockThird,
  giveUp,
  applyOutcome,
  emptyStats,
  type RoundState,
  type SessionStats,
  type Outcome,
} from "../src/game/index.js";
import { SEED_DECK } from "../src/data/deck.js";
import { shuffle } from "../src/data/seed.js";

const app = document.querySelector<HTMLDivElement>("#app")!;
const ROUND_COUNT = 10; // films per session — gives a real start and finish

// ---- session state ----
let deck = shuffle(SEED_DECK);
let idx = 0;
let round: RoundState = startRound(deck[idx]);
let stats: SessionStats = emptyStats();
let justScored: Outcome | null = null;
const outcomes: Outcome[] = []; // per-film log, for the summary share grid

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---- shared chrome ----
const statusbar = () =>
  `<div class="statusbar"><span>9:41</span><span class="dots">●●● ▮</span></div>`;
const header = (menu = "") =>
  `<div class="head">
    <div class="wordmark"><span class="mark"></span><span class="txt">Triple Feature</span></div>
    <div class="menu">${menu}</div>
  </div>`;

function frame(inner: string): string {
  return `<div class="phone"><div class="screen">${inner}</div></div>`;
}

// ========================= HOME =========================
function renderHome() {
  app.innerHTML = frame(`
    ${statusbar()}
    ${header()}
    <div class="home">
      <div class="home-mark"><span class="big-mark"></span></div>
      <h1 class="home-title">Triple<br>Feature</h1>
      <p class="home-tag">Three words. One movie.</p>

      <ol class="how">
        <li><span class="hn">1</span> You get <b>two clues</b>. Name the film.</li>
        <li><span class="hn">2</span> Stuck? Unlock a <b>third clue</b> for half points.</li>
        <li><span class="hn">3</span> Guess in two tries, or skip to the next.</li>
      </ol>

      <div class="home-actions">
        <button class="btn" id="play">Play ${ROUND_COUNT} films &nbsp;→</button>
      </div>
      <p class="home-foot">${SEED_DECK.length} movies · endless preview</p>
    </div>
  `);
  document.querySelector("#play")!.addEventListener("click", startSession);
}

function startSession() {
  deck = shuffle(SEED_DECK);
  idx = 0;
  stats = emptyStats();
  outcomes.length = 0;
  round = startRound(deck[idx]);
  justScored = null;
  renderPlay();
}

// ========================= PLAY =========================
function renderPlay() {
  const p = round.puzzle;
  const showThird = round.cluesShown === 3;
  const clue3 = showThird
    ? `<div class="clue reveal3"><span class="idx">3</span><span class="word">${esc(p.clues[2])}</span></div>`
    : `<div class="clue locked"><span class="idx">3</span><span class="word">— locked —</span></div>`;

  app.innerHTML = frame(`
    ${statusbar()}
    ${header()}
    <div class="body">
      <div class="eyebrow"><span class="live">●</span> Film ${idx + 1} of ${ROUND_COUNT}</div>
      <div class="prompt">${p.genre ? `Name this <b>${esc(p.genre)}</b>` : "Three words. One film."}</div>
      <div class="clues">
        <div class="clue"><span class="idx">1</span><span class="word">${esc(p.clues[0])}</span></div>
        <div class="clue"><span class="idx">2</span><span class="word">${esc(p.clues[1])}</span></div>
        ${clue3}
      </div>
      <div class="answer" id="answer">
        <div class="ln">
          <input id="guess" placeholder="Name the film" autocomplete="off" autofocus />
          <button class="go" id="go" aria-label="Guess">→</button>
        </div>
        <div class="fb" id="fb"></div>
        <div class="undercta">
          ${showThird ? "" : `<button class="unlock" id="unlock">Stuck? Reveal the third clue (caps at 50)</button>`}
          <button class="skip" id="skip">${showThird ? "Give up — reveal the answer" : "I don't know — skip"}</button>
        </div>
      </div>
      <div class="spacer"></div>
    </div>
    ${metaBar()}
  `);

  const guess = document.querySelector<HTMLInputElement>("#guess")!;
  guess.focus();
  guess.addEventListener("keydown", (e) => { if (e.key === "Enter") onGuess(); });
  document.querySelector("#go")!.addEventListener("click", onGuess);
  document.querySelector("#unlock")?.addEventListener("click", () => { round = unlockThird(round); renderPlay(); });
  document.querySelector("#skip")!.addEventListener("click", () => endRound(giveUp(round)));
}

function metaBar() {
  const hot = stats.streak ? " fl" : "";
  const seen = stats.onTwo + stats.onThree + stats.missed;
  return `<div class="meta">
    <div class="it"><span class="n"><span class="${hot}">▲</span> ${stats.streak}</span><span class="k">streak</span></div>
    <div class="it c"><span class="n">${stats.score.toLocaleString()}</span><span class="k">points</span></div>
    <div class="it r"><span class="n">${stats.onTwo + stats.onThree}/${seen}</span><span class="k">solved</span></div>
  </div>`;
}

function onGuess() {
  const input = document.querySelector<HTMLInputElement>("#guess")!;
  if (!input.value.trim()) return;
  const before = round.phase;
  const next = submitGuess(round, input.value);

  if (next.phase === "done") { endRound(next); return; }

  round = next;
  if (before === "two" && round.phase === "three") {
    renderPlay();
    const fb = document.querySelector<HTMLDivElement>("#fb");
    if (fb) fb.textContent = "Not quite. Here's your third clue.";
    const ans = document.querySelector<HTMLDivElement>("#answer");
    ans?.classList.add("shake");
    setTimeout(() => ans?.classList.remove("shake"), 380);
  }
}

/** Finish the current round: record outcome, update stats, show the result. */
function endRound(finished: RoundState) {
  round = finished;
  justScored = finished.outcome;
  stats = applyOutcome(stats, finished.outcome!);
  outcomes.push(finished.outcome!);
  renderResult();
}

// ========================= RESULT (per film) =========================
function renderResult() {
  const p = round.puzzle;
  const o = justScored!;
  const headline =
    o === "solved_2" ? `Solved on<br><span class="accent">clue one &amp; two.</span>`
    : o === "solved_3" ? `Solved on<br><span class="accent">clue three.</span>`
    : `<span class="accent miss">Missed</span><br>this one.`;

  const cell = (n: number, cls: string) => `<div class="sq ${cls}"><span class="cn">${n}</span></div>`;
  const reel =
    o === "solved_2" ? cell(1, "hit") + cell(2, "hit") + cell(3, "skip")
    : o === "solved_3" ? cell(1, "skip") + cell(2, "skip") + cell(3, "hit")
    : cell(1, "skip") + cell(2, "skip") + cell(3, "missed");

  const last = idx + 1 >= ROUND_COUNT;

  app.innerHTML = frame(`
    ${statusbar()}
    ${header()}
    <div class="result">
      <div class="res-eyebrow">Film ${idx + 1} of ${ROUND_COUNT}</div>
      <div class="res-head">${headline}</div>
      <div class="res-title">The film was <b>${esc(p.title)}</b>.</div>
      <div class="reel">${reel}</div>
      <div class="reel-cap">${scoreLine(o)}</div>
      <div class="actions">
        <button class="btn" id="next">${last ? "See your results &nbsp;→" : "Next film &nbsp;→"}</button>
      </div>
    </div>
  `);

  document.querySelector("#next")!.addEventListener("click", () => {
    if (last) { renderSummary(); return; }
    idx += 1;
    round = startRound(deck[idx]);
    justScored = null;
    renderPlay();
  });
}

function scoreLine(o: Outcome): string {
  if (o === "missed") return "No points — the reel rolls on.";
  const gained = o === "solved_2" ? 100 : 50;
  const bonus = stats.streak > 1 ? ` + ${(stats.streak - 1) * 10} streak` : "";
  return `<b>+${gained}${bonus}</b> points.`;
}

// ========================= SUMMARY (end of run) =========================
function renderSummary() {
  const solved = stats.onTwo + stats.onThree;
  const glyph = (o: Outcome) => (o === "solved_2" ? "◼◼◻" : o === "solved_3" ? "◻◻◼" : "◻◻✕");
  const grid = outcomes.map(glyph).join("  ");

  app.innerHTML = frame(`
    ${statusbar()}
    ${header()}
    <div class="result summary">
      <div class="res-eyebrow">That's a wrap</div>
      <div class="res-head">${stats.score.toLocaleString()}<br><span class="pts-label">points</span></div>

      <div class="sum-stats">
        <div class="ss"><span class="n">${solved}/${ROUND_COUNT}</span><span class="k">solved</span></div>
        <div class="ss"><span class="n">${stats.onTwo}</span><span class="k">on clue 2</span></div>
        <div class="ss"><span class="n"><span class="fl">▲</span> ${stats.bestStreak}</span><span class="k">best streak</span></div>
      </div>

      <div class="sum-grid">${grid}</div>
      <div class="reel-cap">Your run — no titles, safe to share.</div>

      <div class="actions">
        <button class="btn" id="again">Play again &nbsp;↻</button>
        <button class="btn text" id="copy">or <b>&nbsp;copy your results</b></button>
      </div>
    </div>
  `);

  document.querySelector("#again")!.addEventListener("click", startSession);
  document.querySelector("#copy")!.addEventListener("click", (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const txt = `🎬 Triple Feature\n${grid}\n${solved}/${ROUND_COUNT} solved · ${stats.score.toLocaleString()} pts`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    const old = btn.innerHTML;
    btn.innerHTML = "✓ Copied";
    btn.classList.add("copied");
    setTimeout(() => { btn.innerHTML = old; btn.classList.remove("copied"); }, 1400);
  });
}

// ---- boot ----
renderHome();
