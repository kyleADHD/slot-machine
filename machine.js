const SYMBOLS = [
  { id: "seven",   label: "7",    cls: "sym-seven",   weight: 1 },
  { id: "star",    label: "★", cls: "sym-star",    weight: 3 },
  { id: "diamond", label: "♦", cls: "sym-diamond", weight: 4 },
  { id: "bar",     label: "BAR",  cls: "sym-bar",     weight: 5 },
  { id: "cherry",  label: "●●", cls: "sym-cherry",  weight: 6 },
];

const PAYOUTS = {
  three: { seven: 100, star: 40, diamond: 20, bar: 15, cherry: 10 },
  two: 2,
};

const SYMBOL_H  = 74;
const VISIBLE   = 3;
const STRIP_LEN = 24;
const BET_STEPS = [5, 10, 15, 20, 25];

let credits  = 100;
let betIdx   = 0;
let spinning = false;
let spinCount = 0;
let winCount  = 0;
let bestWin   = 0;

const creditsEl   = document.getElementById("creditsVal");
const betValEl    = document.getElementById("betVal");
const spinBtn     = document.getElementById("spinBtn");
const maxBtn      = document.getElementById("maxBtn");
const betDown     = document.getElementById("betDown");
const betUp       = document.getElementById("betUp");
const winMsg      = document.getElementById("winMsg");
const winLabelEl  = document.getElementById("winLabel");
const winDetailEl = document.getElementById("winDetail");
const spinCountEl = document.getElementById("spinCount");
const winCountEl  = document.getElementById("winCount");
const bestWinEl   = document.getElementById("bestWin");
const coinCanvas  = document.getElementById("coins");
const cctx        = coinCanvas.getContext("2d");
const winLine     = document.getElementById("winLine");

const lights = [];
for (let i = 0; i < 10; i++) {
  const el = document.getElementById("l" + i);
  if (el) lights.push(el);
}

let strips    = [];
let stripData = [];
let targets   = [0, 0, 0];
let coins     = [];
let lightTimer = null;

function syncCanvasSize() {
  coinCanvas.width  = window.innerWidth;
  coinCanvas.height = window.innerHeight;
}
syncCanvasSize();
window.addEventListener("resize", syncCanvasSize);

function weightedPick() {
  const total = SYMBOLS.reduce((s, sym) => s + sym.weight, 0);
  let r = Math.random() * total;
  for (const sym of SYMBOLS) { r -= sym.weight; if (r <= 0) return sym; }
  return SYMBOLS[SYMBOLS.length - 1];
}

function buildStrip(stripEl) {
  const data = [];
  for (let i = 0; i < STRIP_LEN; i++) {
    const sym = weightedPick();
    data.push(sym);
    const div = document.createElement("div");
    div.className = `reel-symbol ${sym.cls}`;
    div.textContent = sym.label;
    stripEl.appendChild(div);
  }
  return data;
}

let reelCenterOffset = 0;

function getReelCenterOffset() {
  const win = document.querySelector('.reel-window');
  if (!win) return 0;
  return Math.floor(win.offsetHeight / 2 - SYMBOL_H / 2);
}

function initReels() {
  reelCenterOffset = getReelCenterOffset();
  for (let r = 0; r < 3; r++) {
    const el = document.getElementById("reel" + r);
    el.innerHTML = "";
    const data = buildStrip(el);
    strips.push(el);
    stripData.push(data);
    const startIdx = Math.floor(STRIP_LEN / 2);
    el.style.transform = `translateY(${-(startIdx * SYMBOL_H) + reelCenterOffset}px)`;
    targets[r] = startIdx;
  }
}

function getCurrentY(el) {
  const mat = new DOMMatrix(getComputedStyle(el).transform);
  return mat.m42;
}

function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

function spinReel(reelIdx, targetSymIdx, delay, duration, onDone) {
  const el      = strips[reelIdx];
  const startY  = getCurrentY(el);
  const fullLoops = (3 + reelIdx) * STRIP_LEN * SYMBOL_H;
  const destY   = -(targetSymIdx * SYMBOL_H) + reelCenterOffset;
  const totalDist = -fullLoops + (destY - startY);
  const t0      = performance.now() + delay;
  let started   = false;

  function tick(now) {
    if (now < t0) { requestAnimationFrame(tick); return; }
    if (!started) started = true;
    const elapsed = now - t0;
    const t = Math.min(elapsed / duration, 1);
    const eased = easeOutQuint(t);
    el.style.transform = `translateY(${startY + totalDist * eased}px)`;
    if (t < 1) requestAnimationFrame(tick);
    else { el.style.transform = `translateY(${destY}px)`; if (onDone) onDone(); }
  }
  requestAnimationFrame(tick);
}

function calcWin(result, bet) {
  const ids = result.map(s => s.id);
  if (ids[0] === ids[1] && ids[1] === ids[2]) {
    const mult = PAYOUTS.three[ids[0]] ?? 5;
    return { amount: bet * mult, type: "three", label: ids[0] === "seven" ? "JACKPOT!" : "BIG WIN" };
  }
  if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) {
    return { amount: bet * PAYOUTS.two, type: "two", label: "SMALL WIN" };
  }
  return { amount: 0, type: "none", label: "" };
}

function flashLights(mode) {
  if (lightTimer) clearInterval(lightTimer);
  lights.forEach(l => l.classList.remove("on", "won"));

  if (mode === "spin") {
    let i = 0;
    lightTimer = setInterval(() => {
      lights.forEach((l, idx) => l.classList.toggle("on", idx === i % lights.length));
      i++;
    }, 100);
  } else if (mode === "win") {
    let frame = 0;
    lightTimer = setInterval(() => {
      lights.forEach((l, idx) => l.classList.toggle("on", (idx + frame) % 2 === 0));
      frame++;
    }, 90);
  } else if (mode === "jackpot") {
    let frame = 0;
    lightTimer = setInterval(() => {
      lights.forEach((l, idx) => {
        l.classList.toggle("won", (idx + frame) % 2 === 0);
        l.classList.remove("on");
      });
      frame++;
    }, 70);
  } else {
    clearInterval(lightTimer);
    lightTimer = null;
  }
}

function spawnCoins(count, isJackpot) {
  const palette = isJackpot
    ? ["#f59e0b", "#fbbf24", "#fde68a", "#00e676", "#ffffff"]
    : ["#f59e0b", "#fbbf24", "#fde68a", "#e0c888"];
  for (let i = 0; i < count; i++) {
    coins.push({
      x: Math.random() * coinCanvas.width,
      y: -10 - Math.random() * 40,
      r: Math.random() * 7 + 4,
      vx: Math.random() * 6 - 3,
      vy: Math.random() * 4 + 1.5,
      rot: Math.random() * Math.PI * 2,
      rv: (Math.random() - 0.5) * 0.18,
      color: palette[Math.floor(Math.random() * palette.length)],
      life: 1,
    });
  }
  stepCoins();
}

function stepCoins() {
  if (!coins.length) return;
  cctx.clearRect(0, 0, coinCanvas.width, coinCanvas.height);
  coins = coins.filter(c => c.y < coinCanvas.height + 20 && c.life > 0.05);
  coins.forEach(c => {
    c.x += c.vx + Math.sin(c.rot * 0.4) * 0.5;
    c.y += c.vy;
    c.vy += 0.08;
    c.rot += c.rv;
    c.life -= 0.007;
    cctx.save();
    cctx.globalAlpha = c.life;
    cctx.translate(c.x, c.y);
    cctx.rotate(c.rot);
    cctx.beginPath();
    cctx.ellipse(0, 0, c.r, c.r * 0.55, 0, 0, Math.PI * 2);
    cctx.fillStyle = c.color;
    cctx.fill();
    cctx.restore();
  });
  if (coins.length) requestAnimationFrame(stepCoins);
  else cctx.clearRect(0, 0, coinCanvas.width, coinCanvas.height);
}

function doSpin() {
  if (spinning) return;
  const bet = BET_STEPS[betIdx];
  if (credits < bet) {
    creditsEl.textContent = "NO CREDITS";
    return;
  }

  spinning = true;
  spinBtn.disabled = true;
  winMsg.classList.add("hidden");
  winLine.classList.remove("active", "green");

  credits -= bet;
  creditsEl.textContent = credits;
  creditsEl.classList.remove("flash");
  spinCount++;
  spinCountEl.textContent = spinCount;

  flashLights("spin");

  const newTargets = [];
  for (let r = 0; r < 3; r++) {
    const t = Math.floor(Math.random() * STRIP_LEN);
    newTargets.push(t);
    targets[r] = t;
  }

  const baseDur = 1800;
  const reelGap = 380;
  let done = 0;

  for (let r = 0; r < 3; r++) {
    spinReel(r, newTargets[r], r * reelGap, baseDur + r * 320, () => {
      done++;
      if (done === 3) onAllStopped(bet);
    });
  }
}

function onAllStopped(bet) {
  spinning = false;
  spinBtn.disabled = false;

  const result = targets.map(idx => {
    const safe = ((idx % STRIP_LEN) + STRIP_LEN) % STRIP_LEN;
    return stripData[0][safe];
  });

  const outcome = calcWin(result, bet);

  if (outcome.amount > 0) {
    credits += outcome.amount;
    winCount++;
    if (outcome.amount > bestWin) { bestWin = outcome.amount; bestWinEl.textContent = bestWin; }
    creditsEl.textContent = credits;
    creditsEl.classList.add("flash");
    winCountEl.textContent = winCount;

    winLabelEl.textContent = outcome.label;
    winDetailEl.textContent = `+${outcome.amount} credits`;
    winMsg.classList.remove("hidden");

    if (outcome.type === "three" && result[0].id === "seven") {
      flashLights("jackpot");
      winLine.classList.add("green");
      spawnCoins(200, true);
    } else if (outcome.type === "three") {
      flashLights("win");
      winLine.classList.add("active");
      spawnCoins(100, false);
    } else {
      flashLights("win");
      winLine.classList.add("active");
      spawnCoins(40, false);
    }

    setTimeout(() => {
      flashLights("off");
      winLine.classList.remove("active", "green");
    }, 4000);
  } else {
    flashLights("off");
  }
}

betDown.addEventListener("click", () => {
  if (betIdx > 0) { betIdx--; betValEl.textContent = BET_STEPS[betIdx]; }
});
betUp.addEventListener("click", () => {
  if (betIdx < BET_STEPS.length - 1) { betIdx++; betValEl.textContent = BET_STEPS[betIdx]; }
});
maxBtn.addEventListener("click", () => {
  betIdx = BET_STEPS.length - 1;
  betValEl.textContent = BET_STEPS[betIdx];
});
spinBtn.addEventListener("click", doSpin);

document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !spinning) { e.preventDefault(); doSpin(); }
});

initReels();
