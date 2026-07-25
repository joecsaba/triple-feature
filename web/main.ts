// Triple Feature — local web build.
// The UI is a THIN renderer over the tested core: it imports the real reducers
// (round.ts), the real scoring (scoring.ts), and the validated seed deck. No game
// rule is re-implemented here (CLAUDE.md §9).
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

// ---- session state (mirrors what native storage will persist later) ----
let deck = shuffle(SEED_DECK);
let idx = 0;
let round: RoundState = startRound(deck[idx]);
let stats: SessionStats = emptyStats();
let justScored: Outcome | null = null; // set for the result screen after a round ends

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---- render ----
function render() {
  round.phase === "done" ? renderResult() : renderPlay();
}

function statusbar() {
  return `<div class="statusbar"><span>9:41</span><span class="dots">●●● ▮</span></div>`;
}
function header(menu = "≡") {
  return `<div class="head">
    <div class="wordmark"><span class="mark"></span><span class="txt">Triple Feature</span></div>
    <div class="menu">${menu}</div>
  </div>`;
}

function renderPlay() {
  const p = round.puzzle;
  const showThird = round.cluesShown === 3;
  const clue3 = showThird
    ? `<div class="clue reveal3"><span class="idx">3</span><span class="word">${esc(p.clues[2])}</span></div>`
    : `<div class="clue locked"><span class="idx">3</span><span class="word">— locked —</span></div>`;

  app.innerHTML = `<div class="phone"><div class="screen">
    ${statusbar()}
    ${header()}
    <div class="body">
      <div class="eyebrow"><span class="live">●</span> Film ${idx + 1} · Endless</div>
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
  </div></div>`;

  const guess = document.querySelector<HTMLInputElement>("#guess")!;
  guess.focus();
  guess.addEventListener("keydown", (e) => { if (e.key === "Enter") onGuess(); });
  document.querySelector("#go")!.addEventListener("click", onGuess);
  document.querySelector("#unlock")?.addEventListener("click", () => { round = unlockThird(round); render(); });
  document.querySelector("#skip")!.addEventListener("click", () => {
    round = giveUp(round); // ends the round as a miss (streak resets, 0 pts)
    justScored = round.outcome;
    stats = applyOutcome(stats, round.outcome!);
    render();
  });
}

function metaBar() {
  const hot = stats.streak ? " fl" : "";
  return `<div class="meta">
    <div class="it"><span class="n"><span class="${hot}">▲</span> ${stats.streak}</span><span class="k">streak</span></div>
    <div class="it c"><span class="n">${stats.score.toLocaleString()}</span><span class="k">points</span></div>
    <div class="it r"><span class="n">${stats.onTwo + stats.onThree}/${stats.onTwo + stats.onThree + stats.missed}</span><span class="k">solved</span></div>
  </div>`;
}

function onGuess() {
  const input = document.querySelector<HTMLInputElement>("#guess")!;
  const val = input.value;
  if (!val.trim()) return;
  const before = round.phase;
  round = submitGuess(round, val);

  if (round.phase === "done") {
    justScored = round.outcome;
    stats = applyOutcome(stats, round.outcome!);
    render();
    return;
  }
  // wrong guess that revealed clue 3
  if (before === "two" && round.phase === "three") {
    render();
    const fb = document.querySelector<HTMLDivElement>("#fb");
    if (fb) fb.textContent = "Not quite. Here's your third clue.";
    const ans = document.querySelector<HTMLDivElement>("#answer");
    ans?.classList.add("shake");
    setTimeout(() => ans?.classList.remove("shake"), 380);
  }
}

function renderResult() {
  const p = round.puzzle;
  const o = justScored!;
  const win = o !== "missed";
  const headline =
    o === "solved_2" ? `Solved on<br><span class="accent">clue one &amp; two.</span>`
    : o === "solved_3" ? `Solved on<br><span class="accent">clue three.</span>`
    : `<span class="accent miss">Missed</span><br>this one.`;

  const cell = (n: number, cls: string) => `<div class="sq ${cls}"><span class="cn">${n}</span></div>`;
  const reel =
    o === "solved_2" ? cell(1, "hit") + cell(2, "hit") + cell(3, "skip")
    : o === "solved_3" ? cell(1, "skip") + cell(2, "skip") + cell(3, "hit")
    : cell(1, "skip") + cell(2, "skip") + cell(3, "missed");

  const emoji = o === "solved_2" ? "◼◼◻" : o === "solved_3" ? "◻◻◼" : "◻◻✕";

  app.innerHTML = `<div class="phone"><div class="screen">
    ${statusbar()}
    ${header("✕")}
    <div class="result">
      <div class="res-eyebrow">Film ${idx + 1} · complete</div>
      <div class="res-head">${headline}</div>
      <div class="res-title">The film was <b>${esc(p.title)}</b>.</div>
      <div class="reel">${reel}</div>
      <div class="reel-cap">Shared as <b>${emoji}</b> — no title, no spoilers.</div>
      <div class="actions">
        <button class="btn" id="next">Next film &nbsp;→</button>
        <button class="btn text" id="copy">or <b>&nbsp;copy your result</b></button>
      </div>
    </div>
  </div></div>`;

  document.querySelector("#next")!.addEventListener("click", () => {
    idx = (idx + 1) % deck.length;
    round = startRound(deck[idx]);
    justScored = null;
    render();
  });
  document.querySelector("#copy")!.addEventListener("click", (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const txt = `🎬 Triple Feature\n${emoji} film ${idx + 1}\n▲${stats.streak} · play locally`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    const old = btn.innerHTML;
    btn.innerHTML = "✓ Copied";
    btn.classList.add("copied");
    setTimeout(() => { btn.innerHTML = old; btn.classList.remove("copied"); }, 1400);
  });
}

render();
