// Triple Feature — local web build.
// Thin renderer over the tested core (CLAUDE.md §9): imports real reducers,
// scoring, seed deck, and daily picker. No game rule is re-implemented here.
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
  type Puzzle,
} from "../src/game/index.js";
import { SEED_DECK } from "../src/data/deck.js";
import { shuffle, byDifficulty } from "../src/data/seed.js";
import { dailyPuzzle, dailyNumber } from "../src/data/daily.js";

const app = document.querySelector<HTMLDivElement>("#app")!;

// ---------- helpers ----------
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const ALL_TITLES = [...new Set(SEED_DECK.map((p) => p.title))].sort();
const GENRES = [...new Set(SEED_DECK.map((p) => p.genre).filter(Boolean) as string[])]
  .sort((a, b) => byGenre(b).length - byGenre(a).length);
function byGenre(g: string): Puzzle[] { return SEED_DECK.filter((p) => p.genre === g); }

const frame = (inner: string) => `<div class="phone"><div class="screen">${inner}</div></div>`;
const header = (right = "") =>
  `<div class="head">
    <div class="wordmark"><span class="mark"></span><span class="txt">Triple Feature</span></div>
    <div class="menu">${right}</div>
  </div>`;
const backBtn = () => `<button class="back" id="back">← Menu</button>`;

// ---------- run model ----------
type Mode = "endless" | "category" | "daily" | "buff";
interface Run {
  mode: Mode;
  queue: Puzzle[]; // remaining puzzles (for finite modes)
  label: string; // shown in the eyebrow
  total?: number; // for buff/finite modes
  done: number; // rounds completed
}
let run: Run | null = null;
let round: RoundState;
let stats: SessionStats;
let justScored: Outcome | null = null;
const outcomes: Outcome[] = [];

// ========================= MENU (home) =========================
function renderMenu() {
  run = null;
  const daily = dailyPuzzle(SEED_DECK);
  const dNo = dailyNumber();

  app.innerHTML = frame(`
    ${header()}
    <div class="menu-view">
      <!-- daily card -->
      <button class="daily-card" id="go-daily">
        <div class="dc-eyebrow"><span class="live">●</span> Daily · No. ${dNo}</div>
        <div class="dc-title">Today's film</div>
        <div class="dc-sub">Everyone gets the same puzzle. ${daily.genre ? esc(daily.genre) : ""}</div>
        <div class="dc-cta">Play the daily →</div>
      </button>

      <!-- leaderboard (stub) -->
      <div class="lb-card">
        <div class="lb-head"><span>Leaderboard</span><span class="soon">soon</span></div>
        <div class="lb-row"><span class="lb-rk">1</span><span class="lb-nm">@streakzilla</span><span class="lb-sc">128.4k</span></div>
        <div class="lb-row"><span class="lb-rk">2</span><span class="lb-nm">@moviebuff_max</span><span class="lb-sc">119.2k</span></div>
        <div class="lb-row"><span class="lb-rk">3</span><span class="lb-nm">@noir_nan</span><span class="lb-sc">98.3k</span></div>
        <div class="lb-note">Live rankings arrive with accounts.</div>
      </div>

      <!-- modes -->
      <div class="modes">
        <button class="mode" data-mode="endless"><span class="m-t">Endless</span><span class="m-s">One film after another</span></button>
        <button class="mode" data-mode="category"><span class="m-t">By category</span><span class="m-s">Pick a genre to play</span></button>
        <button class="mode" data-mode="buff"><span class="m-t">Movie Buff</span><span class="m-s">One from all 15 genres</span></button>
        <button class="mode disabled" data-mode="create"><span class="m-t">Create <span class="soon">soon</span></span><span class="m-s">Write your own puzzle</span></button>
      </div>
    </div>
  `);

  document.querySelector("#go-daily")!.addEventListener("click", startDaily);
  document.querySelectorAll<HTMLElement>(".mode").forEach((b) =>
    b.addEventListener("click", () => {
      const m = b.dataset.mode!;
      if (m === "endless") startEndless();
      else if (m === "category") renderCategoryPicker();
      else if (m === "buff") startBuff();
      // create is disabled (stub)
    }),
  );
}

// ========================= CATEGORY PICKER =========================
function renderCategoryPicker() {
  app.innerHTML = frame(`
    ${header(backBtn())}
    <div class="body">
      <div class="eyebrow">Choose a category</div>
      <div class="prompt">Play an endless run from one genre.</div>
      <div class="cat-list">
        ${GENRES.map(
          (g) => `<button class="cat" data-g="${esc(g)}"><span>${esc(g)}</span><span class="cat-n">${byGenre(g).length}</span></button>`,
        ).join("")}
      </div>
      <div class="spacer"></div>
    </div>
  `);
  document.querySelector("#back")!.addEventListener("click", renderMenu);
  document.querySelectorAll<HTMLElement>(".cat").forEach((b) =>
    b.addEventListener("click", () => startCategory(b.dataset.g!)),
  );
}

// ========================= START MODES =========================
function begin(mode: Mode, queue: Puzzle[], label: string, total?: number) {
  run = { mode, queue: [...queue], label, total, done: 0 };
  stats = emptyStats();
  outcomes.length = 0;
  nextRound();
}
function startEndless() { begin("endless", shuffle(SEED_DECK), "Endless"); }
function startCategory(g: string) { begin("category", shuffle(byGenre(g)), g); }
function startBuff() {
  // one film per genre, in a random genre order — the 15-genre gauntlet
  const picks = shuffle(GENRES).map((g) => shuffle(byGenre(g))[0]).filter(Boolean);
  begin("buff", picks, "Movie Buff", picks.length);
}
function startDaily() { begin("daily", [dailyPuzzle(SEED_DECK)], `Daily No. ${dailyNumber()}`, 1); }

function nextRound() {
  const p = run!.queue.shift();
  if (!p) { renderSummary(); return; }
  round = startRound(p);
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
  const counter = run!.total ? `${run!.done + 1} of ${run!.total}` : `Film ${run!.done + 1}`;

  app.innerHTML = frame(`
    ${header(backBtn())}
    <div class="body">
      <div class="eyebrow"><span class="live">●</span> ${esc(run!.label)} · ${counter}</div>
      <div class="prompt">${p.genre ? `Name this <b>${esc(p.genre)}</b>` : "Three words. One film."}</div>
      <div class="clues">
        <div class="clue"><span class="idx">1</span><span class="word">${esc(p.clues[0])}</span></div>
        <div class="clue"><span class="idx">2</span><span class="word">${esc(p.clues[1])}</span></div>
        ${clue3}
      </div>
      <div class="answer" id="answer">
        <div class="ln">
          <input id="guess" placeholder="Name the film" autocomplete="off" autocapitalize="off" spellcheck="false" autofocus />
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
  wireTypeahead(guess);
  document.querySelector("#go")!.addEventListener("click", onGuess);
  document.querySelector("#unlock")?.addEventListener("click", () => { round = unlockThird(round); renderPlay(); });
  document.querySelector("#skip")!.addEventListener("click", () => endRound(giveUp(round)));
  document.querySelector("#back")!.addEventListener("click", confirmQuit);
}

// Inline typeahead: as you type, auto-complete to the first matching movie title
// and select the added suffix, so hitting Enter accepts it and typing overwrites
// it. Helps people who can't spell the title. Matches on prefix, ignoring a
// leading "the/a/an" and punctuation so "tit" -> "Titanic", "lion" -> "The Lion King".
const stripLead = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/^(the|a|an)\s+/, "").trimStart();

function firstTitleMatch(typed: string): string | null {
  const t = stripLead(typed);
  if (t.length < 1) return null;
  for (const title of ALL_TITLES) {
    // match against both the raw title and its article-stripped form
    if (title.toLowerCase().startsWith(typed.toLowerCase()) || stripLead(title).startsWith(t)) {
      return title;
    }
  }
  return null;
}

function wireTypeahead(input: HTMLInputElement) {
  let lastLen = 0;
  input.addEventListener("input", () => {
    const val = input.value;
    const adding = val.length > lastLen; // only complete when typing forward, not deleting
    lastLen = val.length;
    if (!adding || !val.trim()) return;
    // don't fight a selection the user is mid-overwrite of
    if (input.selectionStart !== val.length) return;

    const match = firstTitleMatch(val);
    if (!match || match.toLowerCase() === val.toLowerCase()) return;

    // Keep the user's exact typed characters, append the rest of the real title.
    // If the title starts with an article the user didn't type, complete from where
    // their text lines up inside the title.
    let completion: string | null = null;
    if (match.toLowerCase().startsWith(val.toLowerCase())) {
      completion = val + match.slice(val.length);
    } else {
      // user typed past a leading article (e.g. "lion" for "The Lion King")
      const idx = match.toLowerCase().indexOf(val.toLowerCase());
      if (idx >= 0) completion = match; // show the full canonical title
    }
    if (!completion) return;

    input.value = completion;
    input.setSelectionRange(val.length, completion.length); // select the auto-added part
    lastLen = completion.length;
  });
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

function confirmQuit() {
  // leaving mid-run just returns to menu (session is local/casual)
  renderMenu();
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

function endRound(finished: RoundState) {
  round = finished;
  justScored = finished.outcome;
  stats = applyOutcome(stats, finished.outcome!);
  outcomes.push(finished.outcome!);
  run!.done += 1;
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

  const finite = run!.total != null;
  const lastOfFinite = finite && run!.queue.length === 0;
  // Endless: after each film, offer play-again or menu. Finite: continue until done.
  const primary = finite
    ? (lastOfFinite ? "See your results &nbsp;→" : "Next film &nbsp;→")
    : "Play another &nbsp;→";

  app.innerHTML = frame(`
    ${header()}
    <div class="result">
      <div class="res-eyebrow">${esc(run!.label)}</div>
      <div class="res-head">${headline}</div>
      <div class="res-title">The film was <b>${esc(p.title)}</b>.</div>
      <div class="reel">${reel}</div>
      <div class="reel-cap">${scoreLine(o)}</div>
      <div class="actions">
        <button class="btn" id="next">${primary}</button>
        <button class="btn text" id="tomenu">or <b>&nbsp;back to menu</b></button>
      </div>
    </div>
  `);

  document.querySelector("#next")!.addEventListener("click", () => {
    if (finite && lastOfFinite) renderSummary();
    else nextRound();
  });
  document.querySelector("#tomenu")!.addEventListener("click", () => {
    if (!finite) renderMenu(); // endless: just leave
    else renderSummary(); // finite: show what you did so far
  });
}

function scoreLine(o: Outcome): string {
  if (o === "missed") return "No points — the reel rolls on.";
  const gained = o === "solved_2" ? 100 : 50;
  const bonus = stats.streak > 1 ? ` + ${(stats.streak - 1) * 10} streak` : "";
  return `<b>+${gained}${bonus}</b> points.`;
}

// ========================= SUMMARY =========================
function renderSummary() {
  const played = stats.onTwo + stats.onThree + stats.missed;
  const solved = stats.onTwo + stats.onThree;
  const glyph = (o: Outcome) => (o === "solved_2" ? "◼◼◻" : o === "solved_3" ? "◻◻◼" : "◻◻✕");
  const grid = outcomes.map(glyph).join("  ");
  const buffWin = run!.mode === "buff" && solved === played && played > 0;

  app.innerHTML = frame(`
    ${header()}
    <div class="result summary">
      <div class="res-eyebrow">${buffWin ? "🏆 Movie Buff!" : "That's a wrap"}</div>
      <div class="res-head">${stats.score.toLocaleString()}<br><span class="pts-label">points</span></div>
      <div class="sum-stats">
        <div class="ss"><span class="n">${solved}/${played}</span><span class="k">solved</span></div>
        <div class="ss"><span class="n">${stats.onTwo}</span><span class="k">on clue 2</span></div>
        <div class="ss"><span class="n"><span class="fl">▲</span> ${stats.bestStreak}</span><span class="k">best streak</span></div>
      </div>
      <div class="sum-grid">${grid}</div>
      <div class="reel-cap">${buffWin ? "You named a film from every genre." : "Your run — no titles, safe to share."}</div>
      <div class="actions">
        <button class="btn" id="again">Play again &nbsp;↻</button>
        <button class="btn text" id="tomenu">or <b>&nbsp;back to menu</b></button>
      </div>
    </div>
  `);

  document.querySelector("#again")!.addEventListener("click", () => {
    if (run!.mode === "endless") startEndless();
    else if (run!.mode === "buff") startBuff();
    else if (run!.mode === "daily") startDaily();
    else if (run!.mode === "category") startCategory(run!.label);
  });
  document.querySelector("#tomenu")!.addEventListener("click", renderMenu);
  document.querySelector("#copy")?.addEventListener("click", (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    navigator.clipboard?.writeText(`🎬 Triple Feature\n${grid}\n${solved}/${played} solved · ${stats.score.toLocaleString()} pts`).catch(() => {});
    btn.textContent = "✓ Copied";
  });
}

// ---- boot ----
renderMenu();
