import React, { useState, useEffect, useRef } from "react";
import {
  Film, Flame, Trophy, Plus, ArrowRight, Lightbulb,
  RotateCcw, Clapperboard, Lock, Check, X, Sparkles
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  THEME                                                              */
/* ------------------------------------------------------------------ */
const C = {
  bg: "#0b0a08",
  panel: "#16130d",
  panel2: "#1f1a11",
  line: "#322a1c",
  gold: "#e9b949",
  goldSoft: "#f4dca0",
  red: "#d2483f",
  green: "#62c081",
  ink: "#efe7d6",
  dim: "#9b8f74",
};

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Archivo:wght@400;500;600;700&display=swap');
@keyframes tf-fade { from { opacity:0; transform: translateY(10px);} to {opacity:1; transform:none;} }
@keyframes tf-pop  { 0%{opacity:0; transform: scale(.8) rotate(-3deg);} 60%{transform: scale(1.05);} 100%{opacity:1; transform:none;} }
@keyframes tf-flip { 0%{opacity:0; transform: rotateX(-90deg);} 100%{opacity:1; transform:none;} }
@keyframes tf-shake{ 0%,100%{transform:none;} 20%{transform:translateX(-7px);} 40%{transform:translateX(7px);} 60%{transform:translateX(-4px);} 80%{transform:translateX(4px);} }
@keyframes tf-glow { 0%,100%{box-shadow:0 0 0 0 rgba(233,185,73,0);} 50%{box-shadow:0 0 26px 2px rgba(233,185,73,.35);} }
`;

/* ------------------------------------------------------------------ */
/*  DECK  (clues ordered weakest -> strongest)                         */
/* ------------------------------------------------------------------ */
const BUILT_IN = [
  { title: "Toy Story", clues: ["Clouds", "Astronaut", "Cowboy"] },
  { title: "The Matrix", clues: ["Rabbit", "Telephone", "Sunglasses"], accepts: ["matrix"] },
  { title: "Jurassic Park", clues: ["Mosquito", "Goat", "Lawyer"] },
  { title: "Titanic", clues: ["Drawing", "Necklace", "Door"] },
  { title: "Jaws", clues: ["Mayor", "Barrels", "Chum"] },
  { title: "Home Alone", clues: ["Pizza", "Tarantula", "Iron"] },
  { title: "Forrest Gump", clues: ["Bench", "Shrimp", "Ping-pong"] },
  { title: "The Shining", clues: ["Typewriter", "Tricycle", "Twins"] },
  { title: "E.T.", clues: ["Candy", "Closet", "Bicycle"], accepts: ["et", "extra terrestrial"] },
  { title: "Finding Nemo", clues: ["Dentist", "Aquarium", "Seagulls"] },
  { title: "Back to the Future", clues: ["Skateboard", "Manure", "Lightning"] },
  { title: "Star Wars", clues: ["Desert", "Cantina", "Trench"], accepts: ["a new hope"] },
  { title: "The Lion King", clues: ["Cliff", "Hyenas", "Stars"] },
  { title: "The Wizard of Oz", clues: ["Tornado", "Curtain", "Bricks"], accepts: ["wizard of oz"] },
  { title: "Frozen", clues: ["Gloves", "Reindeer", "Sisters"] },
  { title: "The Goonies", clues: ["Organ", "Wishing Well", "Baby Ruth"], accepts: ["goonies"] },
  { title: "Ghostbusters", clues: ["Library", "Twinkie", "Marshmallow"] },
  { title: "The Princess Bride", clues: ["Iocane", "Rodents", "Six Fingers"], accepts: ["princess bride"] },
  { title: "Groundhog Day", clues: ["Puddle", "Insurance", "Piano"] },
  { title: "Raiders of the Lost Ark", clues: ["Monkey", "Medallion", "Melting"], accepts: ["indiana jones", "raiders"] },
  { title: "Shrek", clues: ["Swamp", "Onion", "Gingerbread"] },
  { title: "Harry Potter", clues: ["Troll", "Chess", "Mirror"] },
  { title: "The Lord of the Rings", clues: ["Second Breakfast", "Bridge", "Eye"], accepts: ["lotr", "fellowship of the ring"] },
  { title: "Willy Wonka", clues: ["Blueberry", "Gobstopper", "Elevator"], accepts: ["charlie and the chocolate factory"] },
  { title: "Ferris Bueller's Day Off", clues: ["Ferrari", "Parade", "Museum"], accepts: ["ferris bueller"] },
  { title: "Jumanji", clues: ["Drums", "Stampede", "Monkeys"] },
  { title: "Up", clues: ["Balloons", "Squirrel", "Grape Soda"] },
  { title: "Elf", clues: ["Syrup", "Spaghetti", "Revolving Door"] },
  { title: "Pulp Fiction", clues: ["Briefcase", "Twist", "Adrenaline"] },
  { title: "The Godfather", clues: ["Horse", "Oranges", "Cannoli"] },
  { title: "Rocky", clues: ["Steps", "Eggs", "Meat"] },
  { title: "The Terminator", clues: ["Skull", "Phonebook", "Leather"], accepts: ["terminator"] },
  { title: "Alien", clues: ["Egg", "Cat", "Chestburster"] },
  { title: "The Silence of the Lambs", clues: ["Moth", "Lotion", "Chianti"], accepts: ["silence of the lambs"] },
  { title: "Gladiator", clues: ["Wheat", "Tiger", "Thumbs"] },
  { title: "The Dark Knight", clues: ["Pencil", "Makeup", "Ferry"], accepts: ["dark knight", "batman"] },
  { title: "Inception", clues: ["Top", "Hallway", "Kick"] },
  { title: "The Sixth Sense", clues: ["Red", "Whisper", "Ring"], accepts: ["sixth sense"] },
  { title: "Spider-Man", clues: ["Wrestling", "Upside-down", "Goblin"], accepts: ["spiderman"] },
  { title: "Casablanca", clues: ["Piano", "Letters", "Airport"] },
  { title: "Psycho", clues: ["Shower", "Motel", "Taxidermy"] },
  { title: "The Breakfast Club", clues: ["Detention", "Library", "Fist"], accepts: ["breakfast club"] },
  { title: "Grease", clues: ["Carnival", "Leather", "Summer"] },
  { title: "Mrs. Doubtfire", clues: ["Disguise", "Cake", "Microwave"], accepts: ["mrs doubtfire"] },
  { title: "The Truman Show", clues: ["Dome", "Cameras", "Sailboat"], accepts: ["truman show"] },
  { title: "Cast Away", clues: ["Volleyball", "Island", "FedEx"], accepts: ["castaway"] },
  { title: "Dirty Dancing", clues: ["Watermelon", "Lift", "Corner"] },
  { title: "Ghost", clues: ["Pottery", "Penny", "Subway"] },
  { title: "Top Gun", clues: ["Volleyball", "Aviators", "Motorcycle"] },
  { title: "Men in Black", clues: ["Pug", "Cricket", "Sunglasses"], accepts: ["mib"] },
  { title: "Napoleon Dynamite", clues: ["Tater Tots", "Liger", "Moon Boots"] },
  { title: "The Lego Movie", clues: ["Glue", "Spaceship", "Awesome"], accepts: ["lego movie"] },
  { title: "Coco", clues: ["Marigold", "Guitar", "Skeletons"] },
  { title: "Ratatouille", clues: ["Rat", "Kitchen", "Critic"] },
  { title: "Monsters, Inc.", clues: ["Doors", "Scream", "Sock"], accepts: ["monsters inc"] },
  { title: "WALL-E", clues: ["Trash", "Plant", "Cockroach"], accepts: ["walle", "wall e"] },
  { title: "The Incredibles", clues: ["Cape", "Volcano", "Baby"], accepts: ["incredibles"] },
  { title: "Aladdin", clues: ["Lamp", "Carpet", "Cave"] },
  { title: "Beauty and the Beast", clues: ["Rose", "Library", "Candlestick"] },
  { title: "The Little Mermaid", clues: ["Fork", "Voice", "Shells"], accepts: ["little mermaid"] },
  { title: "Mary Poppins", clues: ["Umbrella", "Chimney", "Sugar"] },
  { title: "The Sound of Music", clues: ["Curtains", "Alps", "Whistle"], accepts: ["sound of music"] },
  { title: "Die Hard", clues: ["Barefoot", "Vents", "Christmas"] },
  { title: "Edward Scissorhands", clues: ["Hedges", "Ice", "Snow"] },
  { title: "Big", clues: ["Piano", "Zoltar", "Carnival"] },
  { title: "Field of Dreams", clues: ["Cornfield", "Baseball", "Whisper"], accepts: ["field of dreams"] },
  { title: "The Karate Kid", clues: ["Wax", "Crane", "Bonsai"], accepts: ["karate kid"] },
  { title: "A Christmas Story", clues: ["Flagpole", "BB Gun", "Leg Lamp"], accepts: ["christmas story"] },
  { title: "It's a Wonderful Life", clues: ["Bridge", "Bell", "Angel"], accepts: ["wonderful life"] },
  { title: "Saving Private Ryan", clues: ["Omaha", "Sniper", "Dog Tags"], accepts: ["saving private ryan"] },
  { title: "Schindler's List", clues: ["Red Coat", "List", "Factory"], accepts: ["schindlers list"] },
  { title: "The Shawshank Redemption", clues: ["Poster", "Tunnel", "Rain"], accepts: ["shawshank"] },
  { title: "The Green Mile", clues: ["Mouse", "Glow", "Chair"], accepts: ["green mile"] },
  { title: "Braveheart", clues: ["Blue Paint", "Kilt", "Freedom"] },
  { title: "The Notebook", clues: ["Rain", "Letters", "Birds"], accepts: ["notebook"] },
  { title: "La La Land", clues: ["Traffic", "Planetarium", "Jazz"], accepts: ["lala land"] },
  { title: "The Hangover", clues: ["Tiger", "Tooth", "Baby"], accepts: ["hangover"] },
  { title: "Mean Girls", clues: ["Burn Book", "Pink", "Bus"], accepts: ["mean girls"] },
  { title: "Clueless", clues: ["Yellow Plaid", "Makeover", "Freeway"] },
  { title: "Legally Blonde", clues: ["Pink", "Chihuahua", "Harvard"], accepts: ["legally blonde"] },
  { title: "Moana", clues: ["Chicken", "Ocean", "Hook"] },
  { title: "Tangled", clues: ["Hair", "Frying Pan", "Lanterns"] },
  { title: "Despicable Me", clues: ["Minions", "Shrink Ray", "Moon"], accepts: ["despicable me"] },
  { title: "Kung Fu Panda", clues: ["Noodles", "Dumpling", "Scroll"], accepts: ["kung fu panda"] },
  { title: "How to Train Your Dragon", clues: ["Dragon", "Tail Fin", "Sketch"], accepts: ["train your dragon"] },
  { title: "Spirited Away", clues: ["Bathhouse", "Pigs", "Train"], accepts: ["spirited away"] },
  { title: "My Neighbor Totoro", clues: ["Catbus", "Acorns", "Umbrella"], accepts: ["totoro"] },
  { title: "The Sandlot", clues: ["Beast", "Baseball", "Lifeguard"], accepts: ["sandlot"] },
  { title: "Stand By Me", clues: ["Tracks", "Leeches", "Pie"], accepts: ["stand by me"] },
  { title: "Gremlins", clues: ["Mogwai", "Midnight", "Water"] },
  { title: "Beetlejuice", clues: ["Sandworm", "Name", "Stripes"] },
  { title: "Hocus Pocus", clues: ["Candle", "Cat", "Vacuum"], accepts: ["hocus pocus"] },
  { title: "The Nightmare Before Christmas", clues: ["Pumpkin King", "Santa", "Snow"], accepts: ["nightmare before christmas"] },
  { title: "Babe", clues: ["Pig", "Sheep", "Whistle"] },
  { title: "Free Willy", clues: ["Whale", "Harmonica", "Jump"], accepts: ["free willy"] },
  { title: "Honey I Shrunk the Kids", clues: ["Backyard", "Ant", "Cheerio"], accepts: ["honey i shrunk the kids"] },
  { title: "Apollo 13", clues: ["Houston", "Duct Tape", "Square Peg"], accepts: ["apollo 13"] },
  { title: "The Martian", clues: ["Potatoes", "Mars", "Disco"], accepts: ["martian"] },
  { title: "Interstellar", clues: ["Bookshelf", "Corn", "Black Hole"] },
  { title: "The Avengers", clues: ["Shawarma", "Portal", "Tower"], accepts: ["avengers"] },
];

/* ------------------------------------------------------------------ */
/*  MATCHING                                                           */
/* ------------------------------------------------------------------ */
const norm = (s) =>
  s.toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

function lev(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return d[m][n];
}

function isMatch(guess, movie) {
  const g = norm(guess);
  if (!g) return false;
  const candidates = [movie.title, ...(movie.accepts || [])].map(norm);
  return candidates.some((c) => {
    if (g === c) return true;
    const tol = c.length <= 4 ? 1 : 2;
    return lev(g, c) <= tol;
  });
}

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const POINTS_2 = 100;
const POINTS_3 = 50;

/* ================================================================== */
export default function TripleFeature() {
  const [screen, setScreen] = useState("home"); // home | play | result | create
  const [deck, setDeck] = useState([]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState("two"); // two | three | done
  const [guess, setGuess] = useState("");
  const [shake, setShake] = useState(false);
  const [hint, setHint] = useState("");
  const [last, setLast] = useState(null); // {result:'two'|'three'|'miss', pts}
  const [stats, setStats] = useState({ score: 0, on2: 0, on3: 0, miss: 0, streak: 0, best: 0 });
  const [custom, setCustom] = useState([]);
  const inputRef = useRef(null);

  const movie = deck[idx];

  useEffect(() => {
    if (screen === "play" && phase !== "done" && inputRef.current) inputRef.current.focus();
  }, [screen, phase, idx]);

  const startGame = (cards) => {
    setDeck(shuffle(cards));
    setIdx(0); setPhase("two"); setGuess(""); setHint(""); setLast(null);
    setStats({ score: 0, on2: 0, on3: 0, miss: 0, streak: 0, best: 0 });
    setScreen("play");
  };

  const fail = () => setTimeout(() => { setShake(false); }, 450) || setShake(true);

  const award = (result) => {
    const pts = result === "two" ? POINTS_2 : result === "three" ? POINTS_3 : 0;
    setStats((s) => {
      const solved = result !== "miss";
      const streak = solved ? s.streak + 1 : 0;
      const bonus = solved ? (streak - 1) * 10 : 0;
      return {
        score: s.score + pts + bonus,
        on2: s.on2 + (result === "two" ? 1 : 0),
        on3: s.on3 + (result === "three" ? 1 : 0),
        miss: s.miss + (result === "miss" ? 1 : 0),
        streak,
        best: Math.max(s.best, streak),
      };
    });
    setLast({ result, pts });
    setPhase("done");
  };

  const submit = () => {
    if (phase === "done") return;
    if (!guess.trim()) return;
    if (isMatch(guess, movie)) {
      award(phase === "two" ? "two" : "three");
    } else if (phase === "two") {
      setShake(true); setTimeout(() => setShake(false), 450);
      setHint("Not quite — here's your third clue.");
      setPhase("three"); setGuess("");
    } else {
      setShake(true); setTimeout(() => setShake(false), 450);
      award("miss");
    }
  };

  const next = () => {
    if (idx + 1 >= deck.length) { setScreen("result"); return; }
    setIdx(idx + 1); setPhase("two"); setGuess(""); setHint(""); setLast(null);
  };

  /* ---------------------------------------------------------------- */
  const Shell = ({ children }) => (
    <div style={{ background: C.bg, minHeight: "100%", color: C.ink, fontFamily: "Archivo, sans-serif" }}>
      <style>{FONTS}</style>
      <div style={{ maxWidth: 440, margin: "0 auto", minHeight: "100vh", position: "relative",
        background: `radial-gradient(120% 60% at 50% -10%, ${C.panel} 0%, ${C.bg} 60%)` }}>
        {children}
      </div>
    </div>
  );

  const Marquee = ({ size = 64 }) => (
    <div className="flex items-center justify-center gap-2" style={{ color: C.gold }}>
      <Clapperboard size={size * 0.4} strokeWidth={1.6} />
      <span style={{ fontFamily: "Bebas Neue", fontSize: size, letterSpacing: 2, lineHeight: 1, color: C.goldSoft }}>
        TRIPLE FEATURE
      </span>
    </div>
  );

  const Perf = () => (
    <div className="flex justify-between px-2" style={{ opacity: .5 }}>
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} style={{ width: 10, height: 13, borderRadius: 2, background: C.bg, border: `1px solid ${C.line}` }} />
      ))}
    </div>
  );

  /* ============================= HOME ============================= */
  if (screen === "home") {
    return (
      <Shell>
        <div className="px-6 pt-16 pb-10 flex flex-col items-center" style={{ animation: "tf-fade .5s ease both" }}>
          <Marquee size={58} />
          <p style={{ color: C.dim, marginTop: 14, fontSize: 15, letterSpacing: 3, textTransform: "uppercase" }}>
            Three words. One movie.
          </p>

          <div className="w-full mt-12 rounded-2xl p-5" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
            <p style={{ color: C.gold, fontSize: 13, letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 }}>How it works</p>
            {[
              ["You get 2 clues. Name the movie for the top score.", "100"],
              ["Stuck? Unlock a 3rd clue for half the points.", "50"],
              ["Miss it and the reel rolls on. No points.", "0"],
            ].map(([t, p], i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <span style={{ fontFamily: "Bebas Neue", fontSize: 26, color: C.gold, width: 44, textAlign: "right" }}>{p}</span>
                <span style={{ color: C.ink, fontSize: 14.5, lineHeight: 1.35 }}>{t}</span>
              </div>
            ))}
          </div>

          <button onClick={() => startGame([...BUILT_IN, ...custom])}
            className="w-full mt-8 rounded-xl flex items-center justify-center gap-2"
            style={{ background: C.gold, color: "#1a1407", fontWeight: 700, fontSize: 18, padding: "16px 0", letterSpacing: .5 }}>
            <Film size={20} /> Start the show
          </button>
          <button onClick={() => setScreen("create")}
            className="w-full mt-3 rounded-xl flex items-center justify-center gap-2"
            style={{ background: "transparent", color: C.goldSoft, border: `1px solid ${C.line}`, fontWeight: 600, fontSize: 15, padding: "13px 0" }}>
            <Plus size={18} /> Make your own clue{custom.length ? ` (${custom.length})` : ""}
          </button>
        </div>
      </Shell>
    );
  }

  /* ============================ RESULT ============================ */
  if (screen === "result") {
    const total = deck.length;
    return (
      <Shell>
        <div className="px-6 pt-20 flex flex-col items-center" style={{ animation: "tf-fade .5s ease both" }}>
          <Trophy size={40} style={{ color: C.gold }} />
          <p style={{ fontFamily: "Bebas Neue", fontSize: 46, color: C.goldSoft, letterSpacing: 2, marginTop: 6 }}>THAT'S A WRAP</p>
          <p style={{ fontFamily: "Bebas Neue", fontSize: 92, color: C.gold, lineHeight: .9, marginTop: 8 }}>{stats.score}</p>
          <p style={{ color: C.dim, letterSpacing: 3, textTransform: "uppercase", fontSize: 12 }}>final score</p>

          <div className="w-full mt-10 grid grid-cols-3 gap-3">
            {[["On 2", stats.on2, C.green], ["On 3", stats.on3, C.gold], ["Missed", stats.miss, C.red]].map(([l, v, col]) => (
              <div key={l} className="rounded-xl py-4 text-center" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <p style={{ fontFamily: "Bebas Neue", fontSize: 38, color: col, lineHeight: 1 }}>{v}</p>
                <p style={{ color: C.dim, fontSize: 12, letterSpacing: 1, marginTop: 2 }}>{l}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 flex items-center gap-2" style={{ color: C.dim, fontSize: 14 }}>
            <Flame size={16} style={{ color: C.red }} /> Best streak: <b style={{ color: C.ink }}>{stats.best}</b> &nbsp;·&nbsp; {total} films
          </p>

          <button onClick={() => startGame([...BUILT_IN, ...custom])}
            className="w-full mt-10 rounded-xl flex items-center justify-center gap-2"
            style={{ background: C.gold, color: "#1a1407", fontWeight: 700, fontSize: 17, padding: "15px 0" }}>
            <RotateCcw size={18} /> Play again
          </button>
          <button onClick={() => setScreen("create")}
            className="w-full mt-3 rounded-xl flex items-center justify-center gap-2"
            style={{ background: "transparent", color: C.goldSoft, border: `1px solid ${C.line}`, fontWeight: 600, fontSize: 15, padding: "12px 0" }}>
            <Plus size={18} /> Make a clue
          </button>
        </div>
      </Shell>
    );
  }

  /* ============================ CREATE ============================ */
  if (screen === "create") {
    return <CreateScreen
      C={C} custom={custom} setCustom={setCustom}
      onBack={() => setScreen("home")}
      onTest={() => custom.length && startGame(custom)}
      Perf={Perf}
    />;
  }

  /* ============================= PLAY ============================= */
  const done = phase === "done";
  const showThird = phase === "three" || done;

  return (
    <Shell>
      <div className="px-5 pt-7 pb-10" style={{ animation: "tf-fade .35s ease both" }}>
        {/* top bar */}
        <div className="flex items-center justify-between">
          <span style={{ color: C.dim, fontSize: 13, letterSpacing: 1 }}>
            FILM {idx + 1}<span style={{ opacity: .5 }}> / {deck.length}</span>
          </span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1" style={{ color: stats.streak ? C.red : C.dim, fontSize: 14, fontWeight: 600 }}>
              <Flame size={15} /> {stats.streak}
            </span>
            <span style={{ fontFamily: "Bebas Neue", fontSize: 26, color: C.gold, lineHeight: 1 }}>{stats.score}</span>
          </div>
        </div>

        {/* progress */}
        <div className="flex gap-1 mt-3">
          {deck.map((_, i) => (
            <span key={i} className="flex-1" style={{ height: 3, borderRadius: 2, background: i < idx ? C.gold : i === idx ? C.goldSoft : C.line }} />
          ))}
        </div>

        {/* clue card */}
        <div className="mt-7 rounded-2xl overflow-hidden"
          style={{ background: C.panel, border: `1px solid ${C.line}`, animation: shake ? "tf-shake .45s" : "none" }}>
          <div className="pt-3"><Perf /></div>
          <div className="px-5 py-7">
            <p style={{ color: C.dim, fontSize: 11, letterSpacing: 4, textTransform: "uppercase", textAlign: "center" }}>Name the film from</p>
            <div className="flex flex-col items-center gap-3 mt-5">
              {movie.clues.map((c, i) => {
                const locked = i === 2 && !showThird;
                return (
                  <div key={i} className="w-full flex items-center justify-center gap-3"
                    style={{ animation: i === 2 && showThird ? "tf-flip .5s ease both" : "none" }}>
                    <span style={{ fontFamily: "Bebas Neue", fontSize: 18, color: C.line, width: 22, textAlign: "right" }}>{i + 1}</span>
                    <div className="flex-1 rounded-lg text-center"
                      style={{
                        background: locked ? "transparent" : C.panel2,
                        border: `1px ${locked ? "dashed" : "solid"} ${C.line}`,
                        padding: "14px 10px",
                        maxWidth: 250,
                      }}>
                      {locked
                        ? <span className="flex items-center justify-center gap-2" style={{ color: C.dim, fontSize: 14 }}><Lock size={14} /> third clue</span>
                        : <span style={{ fontFamily: "Bebas Neue", fontSize: 34, letterSpacing: 2, color: i === 2 ? C.gold : C.goldSoft }}>{c.toUpperCase()}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="pb-3"><Perf /></div>
        </div>

        {/* hint */}
        {hint && !done && (
          <p className="mt-4 text-center" style={{ color: C.dim, fontSize: 13 }}>{hint}</p>
        )}

        {/* ---- guessing ---- */}
        {!done && (
          <div className="mt-6">
            <input
              ref={inputRef}
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="Type the movie…"
              className="w-full rounded-xl"
              style={{ background: C.panel2, border: `1px solid ${C.line}`, color: C.ink, fontSize: 16, padding: "14px 16px", outline: "none" }}
            />
            <button onClick={submit}
              className="w-full mt-3 rounded-xl flex items-center justify-center gap-2"
              style={{ background: C.gold, color: "#1a1407", fontWeight: 700, fontSize: 17, padding: "14px 0" }}>
              Guess <ArrowRight size={18} />
            </button>
            {phase === "two" ? (
              <button onClick={() => { setHint("Worth 50 now — good luck."); setPhase("three"); }}
                className="w-full mt-3 flex items-center justify-center gap-2"
                style={{ color: C.goldSoft, fontSize: 14, fontWeight: 600, background: "transparent" }}>
                <Lightbulb size={16} /> Unlock 3rd clue (−50)
              </button>
            ) : (
              <button onClick={() => award("miss")}
                className="w-full mt-3" style={{ color: C.dim, fontSize: 13, background: "transparent" }}>
                Give up
              </button>
            )}
          </div>
        )}

        {/* ---- reveal ---- */}
        {done && (
          <div className="mt-6 rounded-2xl p-5 text-center" style={{ background: C.panel, border: `1px solid ${last.result === "miss" ? C.red : C.green}`, animation: "tf-pop .4s ease both" }}>
            <div className="flex items-center justify-center gap-2" style={{ color: last.result === "miss" ? C.red : C.green }}>
              {last.result === "miss" ? <X size={20} /> : <Check size={20} />}
              <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: 1 }}>
                {last.result === "two" ? "NAILED IT" : last.result === "three" ? "GOT THERE" : "TOUGH ONE"}
              </span>
            </div>
            <p style={{ fontFamily: "Bebas Neue", fontSize: 40, color: C.goldSoft, letterSpacing: 1, marginTop: 6, lineHeight: 1 }}>{movie.title}</p>
            <p style={{ color: last.result === "miss" ? C.dim : C.gold, fontSize: 18, fontWeight: 700, marginTop: 8 }}>
              {last.result === "miss" ? "+0" : `+${last.pts}`}{last.result !== "miss" && stats.streak > 1 ? ` · 🔥 +${(stats.streak - 1) * 10}` : ""}
            </p>
            <button onClick={next}
              className="w-full mt-5 rounded-xl flex items-center justify-center gap-2"
              style={{ background: C.gold, color: "#1a1407", fontWeight: 700, fontSize: 16, padding: "13px 0" }}>
              {idx + 1 >= deck.length ? "See results" : "Next film"} <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/*  CREATE SCREEN                                                      */
/* ------------------------------------------------------------------ */
function CreateScreen({ C, custom, setCustom, onBack, onTest, Perf }) {
  const [title, setTitle] = useState("");
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [c3, setC3] = useState("");
  const [flash, setFlash] = useState("");

  const wordOk = (s) => s.trim().split(/\s+/).filter(Boolean).length <= 2 && s.trim().length > 0;
  const valid = title.trim() && wordOk(c1) && wordOk(c2) && wordOk(c3);

  const add = () => {
    if (!valid) { setFlash("Each clue must be 1–2 words, and the film needs a title."); return; }
    setCustom([...custom, { title: title.trim(), clues: [c1.trim(), c2.trim(), c3.trim()] }]);
    setTitle(""); setC1(""); setC2(""); setC3(""); setFlash("Added! Make another or play your deck.");
  };

  const field = (val, set, ph, label) => (
    <div className="mb-3">
      <label style={{ color: C.dim, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" }}>{label}</label>
      <input value={val} onChange={(e) => set(e.target.value)} placeholder={ph}
        className="w-full rounded-xl mt-1"
        style={{ background: C.panel2, border: `1px solid ${C.line}`, color: C.ink, fontSize: 16, padding: "12px 14px", outline: "none" }} />
    </div>
  );

  return (
    <div style={{ background: C.bg, minHeight: "100%", color: C.ink, fontFamily: "Archivo, sans-serif" }}>
      <style>{FONTS}</style>
      <div style={{ maxWidth: 440, margin: "0 auto", minHeight: "100vh", background: `radial-gradient(120% 60% at 50% -10%, ${C.panel} 0%, ${C.bg} 60%)` }}>
        <div className="px-6 pt-8 pb-10" style={{ animation: "tf-fade .4s ease both" }}>
          <button onClick={onBack} style={{ color: C.dim, fontSize: 14, background: "transparent" }}>← Back</button>
          <p style={{ fontFamily: "Bebas Neue", fontSize: 42, color: C.goldSoft, letterSpacing: 1, marginTop: 10 }}>WRITE A CLUE</p>

          <div className="rounded-xl p-4 mb-6 flex gap-3" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
            <Sparkles size={18} style={{ color: C.gold, flexShrink: 0, marginTop: 2 }} />
            <p style={{ color: C.dim, fontSize: 13.5, lineHeight: 1.4 }}>
              Name <b style={{ color: C.ink }}>three real things from the film</b> — but from oblique angles. Avoid the poster moment (no "Shark", no "Lightsaber"). The fun is making people realise which single movie has all three.
            </p>
          </div>

          {field(title, setTitle, "e.g. Ghostbusters", "Movie")}
          {field(c1, setC1, "an oblique detail", "Clue 1")}
          {field(c2, setC2, "another, from a different angle", "Clue 2")}
          {field(c3, setC3, "the one that ties it together", "Clue 3")}

          {flash && <p className="mb-3" style={{ color: flash.startsWith("Added") ? C.green : C.red, fontSize: 13 }}>{flash}</p>}

          <button onClick={add}
            className="w-full rounded-xl flex items-center justify-center gap-2"
            style={{ background: valid ? C.gold : C.panel2, color: valid ? "#1a1407" : C.dim, fontWeight: 700, fontSize: 16, padding: "14px 0", border: `1px solid ${C.line}` }}>
            <Plus size={18} /> Add to my deck
          </button>

          {custom.length > 0 && (
            <>
              <div className="mt-7 rounded-xl overflow-hidden" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <div className="pt-2"><Perf /></div>
                <div className="px-4 py-2">
                  <p style={{ color: C.gold, fontSize: 12, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>Your deck · {custom.length}</p>
                  {custom.map((m, i) => (
                    <div key={i} className="flex items-center justify-between py-2" style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
                      <span>
                        <span style={{ color: C.ink, fontWeight: 600, fontSize: 14 }}>{m.title}</span>
                        <span style={{ color: C.dim, fontSize: 13 }}> — {m.clues.join(" · ")}</span>
                      </span>
                      <button onClick={() => setCustom(custom.filter((_, j) => j !== i))} style={{ color: C.dim, background: "transparent" }}><X size={15} /></button>
                    </div>
                  ))}
                </div>
                <div className="pb-2"><Perf /></div>
              </div>
              <button onClick={onTest}
                className="w-full mt-4 rounded-xl flex items-center justify-center gap-2"
                style={{ background: C.gold, color: "#1a1407", fontWeight: 700, fontSize: 16, padding: "14px 0" }}>
                <Film size={18} /> Play my deck
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
