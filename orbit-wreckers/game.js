import {
  HEIGHT, LEVELS, MAX_ANGLE, STEP, WIDTH, advance, clamp, launch, makeSector, recall
} from "./physics.js";
import { createRenderer } from "./art.js";
import { createAudio } from "./audio.js";

const byId = id => document.getElementById(id);
const canvas = byId("field");
const arena = canvas.parentElement;
const controls = byId("controls");
const power = byId("power");
const recallButton = byId("recall");
const soundButton = byId("sound");
const result = byId("result");
const retry = byId("retry");
const next = byId("next");
const streak = byId("streak");
const announcement = byId("announcement");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scoreFormat = new Intl.NumberFormat();
const scoreText = score => scoreFormat.format(score);
const sectorNumber = index => String(index + 1).padStart(2, "0");
const progressKey = "orbit-wreckers.progress.v1";
const soundKey = "orbit-wreckers.sound.v1";

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A blocked storage session can still play and unlock every board.
  }
}

const saved = load(progressKey, []);
const records = LEVELS.map((_, index) => {
  const record = Array.isArray(saved) ? saved[index] : null;
  return Number.isInteger(record?.score) && record.score > 0 &&
    Number.isInteger(record.stars) && record.stars >= 1 && record.stars <= 3 ? record : null;
});
const unlocked = index => index === 0 || Boolean(records[index] || records[index - 1]);
const firstUnfinished = records.findIndex((record, index) => !record && unlocked(index));

let soundOn = load(soundKey, true) !== false;
const audio = createAudio(soundOn);
const renderer = createRenderer(canvas, reduceMotion);
const aim = { angle: 0, power: .76, active: false, pulling: false };
let drag = null;
let state;
let lastFrame = performance.now();
let clock = 0;
let accumulator = 0;
let streakUntil = 0;
let showResultAt = Infinity;
let dirty = true;

const sectorButtons = LEVELS.map((_, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.append(sectorNumber(index));
  const rank = document.createElement("span");
  rank.className = "rank";
  rank.setAttribute("aria-hidden", "true");
  button.append(rank);
  button.addEventListener("click", () => {
    audio.wake();
    openSector(index, true);
  });
  byId("sectors").append(button);
  return { button, rank };
});

function refreshRoute() {
  for (const [index, { button, rank }] of sectorButtons.entries()) {
    const record = records[index];
    button.disabled = !unlocked(index);
    button.setAttribute("aria-current", String(index === state.index));
    const status = record ? ", " + record.stars + " of 3 stars" : button.disabled ? ", locked" : "";
    button.setAttribute("aria-label", "Sector " + (index + 1) + ", " + LEVELS[index].name + status);
    rank.textContent = record ? "★".repeat(record.stars) : button.disabled ? "·" : "";
  }
  byId("personal-best").textContent = "Best " + scoreText(records[state.index]?.score ?? 0);
}

function refreshSound() {
  soundButton.textContent = soundOn ? "Sound on" : "Sound off";
  soundButton.setAttribute("aria-pressed", String(soundOn));
}

function updatePower() {
  power.hidden = !aim.active || state.phase !== "ready";
  power.style.setProperty("--strength", aim.power);
}

function refreshTable() {
  byId("shots").textContent = state.shots;
  byId("shots").classList.toggle("low", state.shots <= 1);
  byId("scrap").textContent = state.remaining;
  byId("score").textContent = scoreText(state.score);
  const flying = state.phase === "flying";
  recallButton.hidden = !flying;
  arena.classList.toggle("flying", flying);
  const help = {
    ready: "Drag back anywhere and release",
    flying: "Puck in flight",
    settling: "Clearing debris",
    cleared: "Sector cleared",
    exhausted: "Out of shots"
  };
  controls.textContent = help[state.phase];
  byId("keyboard-help").textContent = flying ? "Space to recall" : "Arrows to aim and set power · Space to launch";
  updatePower();
}

function openSector(index, focus = false) {
  if (!unlocked(index)) return;
  state = makeSector(index);
  const level = LEVELS[index];
  drag = null;
  Object.assign(aim, { angle: 0, power: .76, active: false, pulling: false });
  renderer.reset(level.hue);
  showResultAt = Infinity;
  streakUntil = 0;
  streak.textContent = "";
  result.hidden = true;
  byId("sector-number").textContent = "Sector " + sectorNumber(index);
  byId("sector-name").textContent = level.name;
  refreshTable();
  refreshRoute();
  if (focus) {
    canvas.focus({ preventScroll: true });
    announcement.textContent = level.name + ". " + state.shots + " shots. " + state.remaining + " pieces of scrap.";
  }
}

function showResult() {
  const cleared = state.phase === "cleared";
  const finalLevel = state.index === LEVELS.length - 1;
  byId("result-title").textContent = cleared ? (finalLevel ? "Orbit cleared" : "Sector cleared") : "Out of shots";
  const stars = byId("result-stars");
  stars.textContent = cleared ? "★".repeat(state.stars) + "☆".repeat(3 - state.stars) : "";
  stars.setAttribute("aria-label", state.stars + " out of 3 stars");
  byId("result-detail").textContent = scoreText(state.score) + " points · " +
    (cleared ? "Best chain ×" + state.bestCombo : state.remaining + " scrap left");
  retry.textContent = cleared ? "Replay" : "Try again";
  next.hidden = !cleared || finalLevel;
  retry.classList.toggle("primary", next.hidden);
  result.hidden = false;
  if (document.activeElement === canvas || document.activeElement === recallButton ||
    document.activeElement === document.body) {
    (next.hidden ? retry : next).focus({ preventScroll: true });
  }
}

function react(event) {
  renderer.effect(event);
  audio.play(event);
  dirty = true;
  if (event.type === "break" && event.combo > 1) {
    streak.textContent = "×" + event.combo + " Chain";
    streakUntil = clock + 1.10;
  }
  if (event.type !== "settled") return;
  if (event.phase === "cleared") {
    const previous = records[state.index];
    records[state.index] = {
      score: Math.max(state.score, previous?.score ?? 0),
      stars: Math.max(state.stars, previous?.stars ?? 0)
    };
    save(progressKey, records);
    refreshRoute();
  }
  if (event.phase === "cleared" || event.phase === "exhausted") {
    showResultAt = clock + (reduceMotion ? .2 : .68);
  }
  announcement.textContent = event.phase === "cleared" ? "Sector cleared. " + state.stars + " stars." :
    state.remaining + " scrap left. " + state.shots + " shots remaining.";
}

function shoot() {
  audio.wake();
  aim.active = false;
  aim.pulling = false;
  streak.textContent = "";
  launch(state, aim.angle, aim.power, react);
  refreshTable();
  dirty = false;
}

function aimFromPointer(event) {
  const dx = (event.clientX - drag.x) * drag.scaleX;
  const dy = (event.clientY - drag.y) * drag.scaleY;
  drag.distance = Math.hypot(dx, dy);
  aim.angle = clamp(Math.atan2(-dx, Math.max(0, dy)), -MAX_ANGLE, MAX_ANGLE);
  aim.power = clamp(drag.distance / 91, 0, 1);
  updatePower();
}

canvas.addEventListener("pointerdown", event => {
  if (drag || !event.isPrimary || event.button !== 0 || state.phase !== "ready") return;
  audio.wake();
  const bounds = canvas.getBoundingClientRect();
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    scaleX: WIDTH / bounds.width, scaleY: HEIGHT / bounds.height,
    angle: aim.angle, power: aim.power, distance: 0
  };
  aim.active = true;
  aim.pulling = true;
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add("pointer-input");
  canvas.focus({ preventScroll: true });
  aimFromPointer(event);
});

canvas.addEventListener("pointermove", event => {
  if (drag?.id === event.pointerId) aimFromPointer(event);
});

function cancelPull() {
  if (!drag) return;
  Object.assign(aim, { angle: drag.angle, power: drag.power, active: false, pulling: false });
  drag = null;
  updatePower();
}

canvas.addEventListener("pointerup", event => {
  if (drag?.id !== event.pointerId) return;
  aimFromPointer(event);
  if (drag.distance < 9) {
    cancelPull();
    return;
  }
  drag = null;
  shoot();
});
canvas.addEventListener("pointercancel", cancelPull);
canvas.addEventListener("lostpointercapture", cancelPull);
canvas.addEventListener("blur", () => canvas.classList.remove("pointer-input"));

canvas.addEventListener("keydown", event => {
  canvas.classList.remove("pointer-input");
  if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
  if (event.code === "Space" && (state.phase === "ready" || state.phase === "flying")) {
    event.preventDefault();
    if (event.repeat) return;
    if (state.phase === "ready") shoot();
    else recall(state, react);
    return;
  }
  if (state.phase !== "ready" || !event.key.startsWith("Arrow")) return;
  event.preventDefault();
  if (event.key === "ArrowLeft") aim.angle = clamp(aim.angle - .045, -MAX_ANGLE, MAX_ANGLE);
  if (event.key === "ArrowRight") aim.angle = clamp(aim.angle + .045, -MAX_ANGLE, MAX_ANGLE);
  if (event.key === "ArrowUp") aim.power = clamp(aim.power + .055, 0, 1);
  if (event.key === "ArrowDown") aim.power = clamp(aim.power - .055, 0, 1);
  aim.active = true;
  updatePower();
});

soundButton.addEventListener("click", () => {
  soundOn = !soundOn;
  audio.setEnabled(soundOn);
  save(soundKey, soundOn);
  refreshSound();
});
recallButton.addEventListener("click", () => {
  audio.wake();
  recall(state, react);
  canvas.focus({ preventScroll: true });
});
byId("restart").addEventListener("click", () => {
  audio.wake();
  openSector(state.index, true);
});
retry.addEventListener("click", () => openSector(state.index, true));
next.addEventListener("click", () => openSector(state.index + 1, true));

function frame(timestamp) {
  const elapsed = clamp((timestamp - lastFrame) / 1000, 0, .055);
  lastFrame = timestamp;
  clock += elapsed;
  accumulator += elapsed;
  while (accumulator >= STEP) {
    if (state.phase === "flying" || state.phase === "settling") advance(state, STEP, react);
    accumulator -= STEP;
  }
  if (dirty) {
    refreshTable();
    dirty = false;
  }
  if (streak.textContent && clock > streakUntil) streak.textContent = "";
  if (clock >= showResultAt) {
    showResultAt = Infinity;
    showResult();
  }
  renderer.draw(state, aim, clock, elapsed);
  requestAnimationFrame(frame);
}

refreshSound();
openSector(firstUnfinished >= 0 ? firstUnfinished : LEVELS.length - 1);
requestAnimationFrame(frame);

