import { describeScene, FIGURES, GHOST_COLORS, scenes, TAKE_SECONDS } from "./scenes.js";
import { createSound } from "./sound.js";
import { createStage } from "./stage.js";

const FPS = 60;
const STEP = 1 / FPS;
const TOTAL_FRAMES = TAKE_SECONDS * FPS;
const RUN_SPEED = 3.55;
const PLAYER_RADIUS = 0.2;
const STORAGE_KEY = "obsidianmango.second-take.1";

const byId = (id) => document.getElementById(id);
const ui = {
  canvas: byId("stage"),
  splash: byId("splash"),
  start: byId("start"),
  startLabel: byId("start-label"),
  slate: byId("slate"),
  camera: byId("camera"),
  cameraLabel: byId("camera-label"),
  splice: byId("splice"),
  cut: byId("cut"),
  cutLabel: byId("cut-label"),
  undo: byId("undo"),
  reset: byId("reset"),
  clock: byId("clock"),
  fill: byId("timeline-fill"),
  timeline: byId("timeline-bar"),
  status: byId("status"),
  sound: byId("sound-button"),
  soundLabel: byId("sound-label"),
  help: byId("help-button"),
  dialog: byId("help-dialog"),
  brief: byId("scene-brief"),
  sceneName: byId("scene-name"),
  sceneCounter: byId("scene-counter"),
  hint: byId("hint"),
  hintButton: byId("hint-button"),
  trail: byId("trail-button"),
  reels: byId("reels"),
  scenes: byId("scenes"),
  clears: byId("clear-count"),
  result: byId("result"),
  resultKicker: byId("result-kicker"),
  resultTitle: byId("result-title"),
  resultDetail: byId("result-detail"),
  next: byId("next-scene"),
  replay: byId("replay-scene"),
};

const directions = [...document.querySelectorAll(".direction")];
const cabinet = document.querySelector(".cabinet");
const screen = byId("screen");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const painter = createStage(ui.canvas, reducedMotion);
const sound = createSound();

const movement = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const keys = new Set();
const fingers = new Map();
let tap = null;
let padActions = { cut: false, undo: false };

function readProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      muted: data?.muted === true,
      best: scenes.map((scene, index) => {
        const value = data?.best?.[index];
        return Number.isInteger(value) && value >= 1 && value <= scene.echoes + 1 ? value : null;
      }),
    };
  } catch {
    return { muted: false, best: scenes.map(() => null) };
  }
}

const progress = readProgress();
let furthest = progress.best.indexOf(null);
if (furthest === -1) furthest = scenes.length - 1;
let current = furthest;
let stage;
let mode = "title";
let player;
let ghosts;
let held;
let frame;
let recording;
let running;
let trails = false;
let statesSinceFootstep;

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // The game also works when private browsing blocks storage.
  }
}

function setStatus(message) {
  if (ui.status.textContent !== message) ui.status.textContent = message;
}

function focusStage() {
  ui.canvas.focus({ preventScroll: true });
}

function polishNumber(value) {
  return String(value).padStart(2, "0");
}

function syncClock() {
  const seconds = frame / FPS;
  ui.clock.textContent = seconds.toFixed(1).padStart(4, "0") + " / " + TAKE_SECONDS;
  ui.fill.style.transform = "scaleX(" + (seconds / TAKE_SECONDS) + ")";
  ui.timeline.setAttribute("aria-valuenow", Math.floor(seconds));
}

function syncCamera() {
  const active = mode === "playing" && running && !ui.dialog.open;
  ui.camera.dataset.active = String(active);
  ui.cameraLabel.textContent = active ? "REC" : mode === "won" ? "WRAPPED" : ui.dialog.open && mode === "playing" ? "PAUSED" : "STANDBY";
}

function setHint(open) {
  ui.hint.hidden = !open;
  ui.hintButton.setAttribute("aria-expanded", String(open));
  ui.hintButton.firstChild.data = open ? "Hide hint " : "Show hint ";
  ui.hintButton.lastElementChild.textContent = open ? "−" : "+";
}

function syncSceneList() {
  ui.scenes.replaceChildren();
  const cleared = progress.best.filter(Boolean).length;
  ui.clears.textContent = cleared + " cleared";

  for (const [index, scene] of scenes.entries()) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const order = document.createElement("span");
    const name = document.createElement("span");
    const result = document.createElement("span");

    button.type = "button";
    button.className = "scene-button";
    button.disabled = index > furthest;
    if (index === current) button.setAttribute("aria-current", "true");
    order.className = "scene-index";
    order.textContent = polishNumber(index + 1);
    name.textContent = scene.name;
    if (progress.best[index]) {
      result.className = "scene-result cleared";
      result.textContent = progress.best[index] + (progress.best[index] === 1 ? " take" : " takes");
    } else if (button.disabled) {
      result.className = "scene-lock";
      result.setAttribute("aria-label", "Locked");
    }
    button.append(order, name, result);
    button.addEventListener("click", () => {
      if (index !== current || mode !== "playing") chooseScene(index, true);
      if (matchMedia("(max-width: 850px)").matches) cabinet.scrollIntoView({ block: "start" });
    });
    item.append(button);
    ui.scenes.append(item);
  }
}

function syncReels() {
  ui.reels.replaceChildren();
  for (let i = 0; i < stage.echoes; i += 1) {
    const reel = document.createElement("span");
    const dot = document.createElement("i");
    reel.className = "reel";
    dot.setAttribute("aria-hidden", "true");
    if (i < ghosts.length) {
      reel.classList.add("recorded");
      reel.style.setProperty("--reel-color", GHOST_COLORS[i]);
    }
    reel.append(dot, (i < ghosts.length ? "Ghost " : "Empty ") + FIGURES[i]);
    ui.reels.append(reel);
  }
}

function syncTransport() {
  syncClock();
  syncCamera();
  syncReels();
  const playing = mode === "playing";
  cabinet.classList.toggle("playing", playing);
  const reelsFull = ghosts.length === stage.echoes;
  ui.cut.disabled = !playing;
  ui.cutLabel.textContent = reelsFull ? "Rewind take" : "Cut & rewind";
  ui.cut.title = reelsFull ? "Start the current take over with the same ghosts" : "";
  ui.undo.disabled = !playing || ghosts.length === 0;
  ui.reset.disabled = !playing;
  ui.trail.disabled = !ghosts.length;
  ui.trail.textContent = trails ? "Hide paths" : "Show paths";
  ui.trail.setAttribute("aria-pressed", String(trails));
  for (const button of directions) button.disabled = !playing;
  ui.slate.textContent = "SCENE " + polishNumber(current + 1) + " / TAKE " + polishNumber(ghosts.length + 1);
}

function syncSound() {
  const on = !progress.muted;
  ui.sound.setAttribute("aria-pressed", String(on));
  ui.soundLabel.textContent = on ? "Sound on" : "Sound off";
  sound.setAudible(on && mode === "playing" && !document.hidden && !ui.dialog.open);
}

function clearMovement() {
  keys.clear();
  fingers.clear();
  tap = null;
  for (const button of directions) button.classList.remove("active");
}

function rewind(message, flash = true) {
  clearMovement();
  player = { ...stage.start, facing: 1, stride: 0, moving: false };
  frame = 0;
  running = false;
  recording = [{ ...player }];
  statesSinceFootstep = 0;
  held = new Set();
  for (const ghost of ghosts) ghost.pose = ghost.tape[0];
  for (const door of stage.doors) door.open = false;
  setStatus(message);
  syncTransport();

  if (flash) {
    ui.splice.classList.remove("active");
    void ui.splice.offsetWidth;
    ui.splice.classList.add("active");
    sound.effect("cut");
  }
}

function chooseScene(index, play) {
  current = index;
  stage = describeScene(scenes[index]);
  ghosts = [];
  trails = false;
  mode = play ? "playing" : "title";
  painter.setScene(stage, index);
  sound.setScene(index);
  ui.splash.hidden = play;
  ui.result.hidden = true;
  ui.startLabel.textContent = progress.best.some(Boolean) ? "Continue" : "Roll camera";
  ui.sceneName.textContent = stage.name;
  ui.brief.textContent = stage.brief;
  ui.hint.textContent = stage.hint;
  ui.sceneCounter.textContent = polishNumber(index + 1) + " / " + polishNumber(scenes.length);
  setHint(false);
  syncSceneList();
  rewind(play ? "Move to start the take. Reach the lit exit." : "Camera ready.", false);
  syncSound();
  if (play) focusStage();
}

function cut() {
  if (mode !== "playing" || ui.dialog.open) return;
  if (ghosts.length >= stage.echoes) {
    rewind("Take rewound. Your recorded ghosts are ready to go again.");
    focusStage();
    return;
  }
  if (!frame) {
    setStatus("Move to start recording before you cut.");
    return;
  }
  recording[frame] = { ...recording[frame], moving: false };
  ghosts.push({ tape: recording, pose: recording[0] });
  rewind("Ghost " + FIGURES[ghosts.length - 1] + " is ready. Move to replay the take.");
  focusStage();
}

function undo() {
  if (!ghosts.length || mode !== "playing" || ui.dialog.open) return;
  ghosts.pop();
  if (!ghosts.length) trails = false;
  rewind("Last ghost removed. Ready for another take.");
  focusStage();
}

function reset() {
  if (mode !== "playing" || ui.dialog.open) return;
  ghosts = [];
  trails = false;
  rewind("Scene reset. Move to start a fresh take.");
  focusStage();
}

function wrap() {
  mode = "won";
  running = false;
  clearMovement();
  sound.effect("win");
  const takes = ghosts.length + 1;
  const previous = progress.best[current];
  progress.best[current] = previous ? Math.min(previous, takes) : takes;
  furthest = Math.max(furthest, Math.min(current + 1, scenes.length - 1));
  saveProgress();
  syncSceneList();
  syncTransport();
  const finished = current === scenes.length - 1;
  ui.resultKicker.textContent = finished ? "All scenes in the can" : "Scene " + polishNumber(current + 1) + " wrapped";
  ui.resultTitle.textContent = finished ? "That’s a wrap." : "In the can.";
  ui.resultDetail.textContent = stage.name + " cleared in " + takes + (takes === 1 ? " take." : " takes.") +
    (previous && takes < previous ? " New personal best." : "");
  ui.next.textContent = finished ? "Back to scene one" : "Next scene →";
  ui.result.hidden = false;
  setStatus("Scene complete.");
  ui.next.focus({ preventScroll: true });
}

function canMove(x, y) {
  for (let row = Math.floor(y - PLAYER_RADIUS); row <= Math.floor(y + PLAYER_RADIUS); row += 1) {
    for (let col = Math.floor(x - PLAYER_RADIUS); col <= Math.floor(x + PLAYER_RADIUS); col += 1) {
      const cell = stage.map[row]?.[col];
      if (cell === undefined || cell === "#" || cell === "o") return false;
      if (stage.gates[cell] && !stage.doors.find((door) => door.id === cell).open) return false;
    }
  }
  return true;
}

function pressesPlate(actor, plate) {
  return Math.abs(actor.x - plate.x) <= 0.36 && Math.abs(actor.y - plate.y) <= 0.36;
}

function updateSwitches() {
  const next = new Set();
  for (const plate of stage.plates) {
    if (pressesPlate(player, plate) || ghosts.some((ghost) => pressesPlate(ghost.pose, plate))) next.add(plate.id);
  }

  if ([...next].some((id) => !held.has(id))) {
    sound.effect("plate");
    if (!ghosts.length && current === 0) setStatus("Switch I is down. Cut to leave a ghost on its mark.");
  }
  held = next;
  for (const door of stage.doors) {
    const inDoorway = Math.abs(door.x - player.x) < 0.5 + PLAYER_RADIUS &&
      Math.abs(door.y - player.y) < 0.5 + PLAYER_RADIUS;
    door.open = door.switches.every((id) => held.has(id)) || (door.open && inDoorway);
  }
}

function tick(xInput, yInput) {
  if (!running && (xInput || yInput)) {
    running = true;
    setStatus(ghosts.length ? "Your ghosts are replaying their takes." : "Cut & rewind when you want to record a ghost.");
    syncCamera();
  }
  if (!running) return;
  frame += 1;

  for (const ghost of ghosts) ghost.pose = ghost.tape[Math.min(frame, ghost.tape.length - 1)];
  let dx = xInput * RUN_SPEED * STEP;
  let dy = yInput * RUN_SPEED * STEP;
  if (!canMove(player.x + dx, player.y)) dx = 0;
  player.x += dx;
  if (!canMove(player.x, player.y + dy)) dy = 0;
  player.y += dy;

  const distance = Math.hypot(dx, dy);
  player.moving = distance > 0;
  if (dx) player.facing = Math.sign(dx);
  player.stride += distance * 12;
  statesSinceFootstep += distance;
  if (statesSinceFootstep > 0.67) {
    sound.effect("foot");
    statesSinceFootstep = 0;
  }

  recording.push({ ...player });
  updateSwitches();
  if (Math.hypot(player.x - stage.exit.x, player.y - stage.exit.y) < 0.44) {
    wrap();
    return;
  }
  if (frame >= TOTAL_FRAMES) {
    rewind("The take ran out. Existing ghosts are ready to go again.");
    return;
  }
  if (frame % 6 === 0) syncClock();
}

function readPad() {
  if (!navigator.getGamepads) return null;
  try {
    return Array.from(navigator.getGamepads()).find(Boolean);
  } catch {
    return null;
  }
}

function input() {
  let x = 0;
  let y = 0;
  for (const key of keys) {
    const [dx, dy] = movement[key];
    x += dx;
    y += dy;
  }
  for (const direction of fingers.values()) {
    x += direction.x;
    y += direction.y;
  }
  if (tap?.until > performance.now() && !fingers.size) {
    x += tap.x;
    y += tap.y;
  }

  const pad = readPad();
  if (pad) {
    const pressed = (i) => pad.buttons[i]?.pressed || false;
    const softAxis = (value) => Math.abs(value) > 0.23 ? Math.sign(value) * ((Math.abs(value) - 0.23) / 0.77) : 0;
    x += Number(pressed(15)) - Number(pressed(14)) + softAxis(pad.axes[0] || 0);
    y += Number(pressed(13)) - Number(pressed(12)) + softAxis(pad.axes[1] || 0);
    const actions = { cut: pressed(0), undo: pressed(1) };
    if (actions.cut && !padActions.cut) cut();
    if (actions.undo && !padActions.undo) undo();
    padActions = actions;
  } else {
    padActions = { cut: false, undo: false };
  }
  const scale = Math.max(1, Math.hypot(x, y));
  return [x / scale, y / scale];
}

function showHelp() {
  if (ui.dialog.open) return;
  clearMovement();
  ui.dialog.showModal();
  syncSound();
  syncCamera();
}

ui.dialog.addEventListener("close", () => {
  syncSound();
  syncCamera();
  if (mode === "playing") focusStage();
});
ui.help.addEventListener("click", showHelp);
ui.sound.addEventListener("click", () => {
  progress.muted = !progress.muted;
  saveProgress();
  syncSound();
});
ui.start.addEventListener("click", () => chooseScene(current, true));
ui.cut.addEventListener("click", cut);
ui.undo.addEventListener("click", undo);
ui.reset.addEventListener("click", reset);
ui.next.addEventListener("click", () => chooseScene((current + 1) % scenes.length, true));
ui.replay.addEventListener("click", () => chooseScene(current, true));
ui.hintButton.addEventListener("click", () => setHint(ui.hint.hidden));
ui.trail.addEventListener("click", () => {
  trails = !trails;
  syncTransport();
});

window.addEventListener("keydown", (event) => {
  if (ui.dialog.open || mode !== "playing" || event.ctrlKey || event.metaKey || event.altKey) return;
  const { code } = event;
  if (code === "Escape") {
    event.preventDefault();
    showHelp();
  } else if (movement[code]) {
    event.preventDefault();
    keys.add(code);
  } else if (code === "Space" && !event.target.closest?.("button,a")) {
    event.preventDefault();
    if (!event.repeat) cut();
  } else if (code === "KeyR" && !event.repeat) {
    event.preventDefault();
    reset();
  }
});
window.addEventListener("keyup", ({ code }) => keys.delete(code));
window.addEventListener("blur", clearMovement);
document.addEventListener("visibilitychange", () => {
  clearMovement();
  syncSound();
});

for (const button of directions) {
  const move = { x: Number(button.dataset.x), y: Number(button.dataset.y) };
  button.addEventListener("pointerdown", (event) => {
    if (mode !== "playing" || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add("active");
    fingers.set(event.pointerId, move);
    tap = { ...move, until: performance.now() + 85 };
  });
  const stop = (event) => {
    button.classList.remove("active");
    fingers.delete(event.pointerId);
  };
  button.addEventListener("pointerup", stop);
  button.addEventListener("pointercancel", stop);
  button.addEventListener("lostpointercapture", stop);
  button.addEventListener("click", (event) => {
    if (event.detail === 0 && mode === "playing") tap = { ...move, until: performance.now() + 140 };
  });
}

let previousTime = performance.now();
let accumulated = 0;
let lastPaint = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - previousTime) / 1000);
  previousTime = now;

  if (mode === "playing" && !ui.dialog.open && !document.hidden) {
    const [dx, dy] = input();
    accumulated += dt;
    while (accumulated >= STEP && mode === "playing") {
      accumulated -= STEP;
      tick(dx, dy);
    }
    sound.pump();
  } else {
    accumulated = 0;
  }
  if (mode !== "title" && !document.hidden && now - lastPaint >= 1000 / 61) {
    lastPaint = now;
    painter.draw(stage, player, ghosts, held, trails, reducedMotion.matches ? 0 : now / 1000);
  }
  requestAnimationFrame(loop);
}

chooseScene(current, false);
screen.addEventListener("pointerdown", (event) => {
  if (mode === "playing" && event.target === ui.canvas) focusStage();
});
requestAnimationFrame(loop);
