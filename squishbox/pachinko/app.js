import { Ball, STEP, TRAY, clamp } from "../physics.js";
import { ImpactSound, MotionInput } from "../inputs.js";
import { TrayRenderer } from "../renderer.js";
import { BALLS, LANE, START, LEVELS, Pachinko } from "./board.js";

const find = id => document.getElementById(id);
const stage = find("stage");
const launch = find("launch");
const launchLabel = find("launch-label");
const result = find("result");
const soundButton = find("sound");
const motionButton = find("motion");
const recenter = find("recenter");
const materialButtons = [...document.querySelectorAll(".material-card")];
const sound = new ImpactSound();
const number = new Intl.NumberFormat("en-US");
const store = {
  get(key) {
    try { return localStorage.getItem("squishbox.pachinko." + key); }
    catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem("squishbox.pachinko." + key, value); }
    catch { /* Play remains available without persistent storage. */ }
  },
};

const savedKind = BALLS.findIndex(material => material.id === store.get("ball"));
let kind = savedKind >= 0 ? savedKind : 3;
let queuedKind = kind;
let score = 0;
let best = Math.max(0, Number(store.get("best")) || 0);
let levelIndex = clamp(Math.trunc(Number(store.get("checkpoint"))) || 0, 0, LEVELS.length - 1);
let progress = 0;
let shots = LEVELS[levelIndex].balls;
let frame = 0;
let previousTime = 0;
let accumulator = 0;
let charge = null;

const ball = new Ball(BALLS[kind], (...impact) => sound.impact(...impact));
const game = new Pachinko(ball, (speed, x, gold) => {
  sound.impact(ball.material, speed, x / TRAY.x, gold ? "bumper" : "brass");
}, scoreShot);
game.setLevel(levelIndex);
const renderer = new TrayRenderer(stage, wake);
const motion = new MotionInput(showMotion, () => {}, () => {});
new ResizeObserver(() => {
  renderer.resize();
  wake();
}).observe(stage);

function wake() {
  if (!frame) frame = requestAnimationFrame(update);
}

function update(now) {
  frame = 0;
  if (charge) {
    game.plunger = chargePower(now);
    launch.style.setProperty("--power", game.plunger);
  }
  const active = game.phase === "rail" || game.phase === "field" || game.phase === "slot" || game.phase === "scored";
  if (active) {
    accumulator += previousTime ? clamp((now - previousTime) / 1000, 0, 0.055) : STEP;
    previousTime = now;
    const tilt = motion.read(now);
    while (accumulator >= STEP) {
      game.step(STEP, tilt);
      accumulator -= STEP;
    }
    if (game.phase === "scored" && game.time > 1.08) {
      if (shots && progress < game.level.target) {
        loadBall();
        launchLabel.textContent = "Launch ball";
      } else {
        game.phase = "finished";
        const cleared = progress >= game.level.target;
        const final = levelIndex === LEVELS.length - 1;
        launchLabel.textContent = cleared ? (final ? "Replay campaign" : "Next level") : "Retry level";
        result.textContent = cleared ? (final ? "Campaign complete!" : game.level.name + " cleared!") : "Out of balls · Try another launch strength";
      }
      launch.setAttribute("aria-disabled", "false");
    }
  }
  renderer.draw(ball, kind, game);
  if (charge || (active && game.phase !== "ready" && game.phase !== "finished")) {
    wake();
  } else {
    previousTime = 0;
    accumulator = 0;
  }
}

function updateScores() {
  const level = LEVELS[levelIndex];
  find("level-name").textContent = level.name;
  find("level-number").textContent = `Level ${levelIndex + 1} / ${LEVELS.length}`;
  find("goal").textContent = level.goal;
  find("progress-count").textContent = Math.min(progress, level.target) + " / " + level.target;
  find("goal-meter").max = level.target;
  find("goal-meter").value = progress;
  document.documentElement.style.setProperty("--level-color", level.color);
  find("score").textContent = number.format(score);
  find("shots").textContent = number.format(shots);
  find("best").textContent = number.format(best);
}

function scoreShot(slot, value, bonus) {
  const earned = value + bonus;
  score += earned;
  if (levelIndex === 0) progress = score;
  if (levelIndex === 1) progress += bonus / 150;
  if (levelIndex === 2 || (levelIndex === 3 && slot % 2 === 0)) {
    game.collected.add(slot);
    game.boardPixels = null;
    progress = game.collected.size;
  }
  if (progress >= game.level.target) {
    store.set("checkpoint", Math.min(levelIndex + 1, LEVELS.length - 1));
  }
  if (score > best) {
    best = score;
    store.set("best", best);
  }
  updateScores();
  const points = "+" + number.format(value);
  const pocket = slot === 2 ? `Jackpot! ${points}` : points;
  const bumper = bonus ? ` · +${number.format(bonus)} bumper bonus` : "";
  const round = shots ? "" : ` · Round total ${number.format(score)}`;
  result.textContent = pocket + bumper + round;
  sound.impact(ball.material, slot === 2 ? 13 : 6, (slot - 2) * 0.33, "bumper");
}

function selectMaterial() {
  const material = BALLS[queuedKind];
  find("feel").textContent = material.feel + (queuedKind !== kind && game.phase !== "ready" ? " · next ball" : "");
  document.documentElement.style.setProperty("--accent", material.accent);
  document.documentElement.style.setProperty("--glow", material.glow);
  for (const button of materialButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.material === material.id));
  }
}

function loadBall() {
  kind = queuedKind;
  ball.swap(BALLS[kind], false);
  game.load();
  selectMaterial();
}

for (const button of materialButtons) {
  button.addEventListener("click", () => {
    queuedKind = BALLS.findIndex(material => material.id === button.dataset.material);
    store.set("ball", BALLS[queuedKind].id);
    if (game.phase === "ready") loadBall();
    else selectMaterial();
    wake();
  });
}

function chargePower(now) {
  return clamp(Math.max((now - charge.time) / 1200, charge.pull), 0, 1);
}

function startCharge(input, id, y = 0) {
  if (charge || game.phase !== "ready") return false;
  charge = {input, id, y, time: performance.now(), pull: 0};
  result.textContent = "Hold longer for more power";
  launchLabel.textContent = "Release to shoot";
  wake();
  return true;
}

function resetCharge() {
  charge = null;
  game.plunger = 0;
  launch.style.setProperty("--power", 0);
  if (game.phase === "ready") launchLabel.textContent = "Launch ball";
  wake();
}

function fire(power) {
  if (game.phase !== "ready") return;
  shots--;
  updateScores();
  game.launch(power);
  launch.setAttribute("aria-disabled", "true");
  launchLabel.textContent = "Ball in play";
  result.textContent = "Ball in play";
  sound.impact(ball.material, 3 + power * 5, 0.65);
  wake();
}

function releaseCharge() {
  const power = Math.max(0.14, chargePower(performance.now()));
  resetCharge();
  fire(power);
}

for (const target of [launch, stage]) {
  target.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    if (target === stage) {
      const [x, y] = renderer.pointer(event.clientX, event.clientY, ball.height);
      if (Math.abs(x - LANE) > 0.5 || Math.abs(y - START) > 0.55) return;
    }
    if (startCharge("pointer", event.pointerId, event.clientY)) target.setPointerCapture(event.pointerId);
  });
  target.addEventListener("pointermove", event => {
    if (charge?.input === "pointer" && charge.id === event.pointerId) {
      charge.pull = clamp((event.clientY - charge.y) / 95, 0, 1);
    }
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    target.addEventListener(name, event => {
      if (charge?.input !== "pointer" || charge.id !== event.pointerId) return;
      if (name === "pointerup") releaseCharge();
      else resetCharge();
    });
  }
  target.addEventListener("keydown", event => {
    if ((event.key !== " " && event.key !== "Enter") || game.phase !== "ready") return;
    event.preventDefault();
    if (!event.repeat) startCharge("key", event.key);
  });
  target.addEventListener("keyup", event => {
    if (charge?.input !== "key" || charge.id !== event.key) return;
    event.preventDefault();
    releaseCharge();
  });
  target.addEventListener("blur", () => {
    if (charge?.input === "key") resetCharge();
  });
}

launch.addEventListener("click", () => {
  if (game.phase === "finished") {
    if (progress >= game.level.target) levelIndex = (levelIndex + 1) % LEVELS.length;
    store.set("checkpoint", levelIndex);
    game.setLevel(levelIndex);
    progress = 0;
    shots = game.level.balls;
    score = 0;
    loadBall();
    updateScores();
    launchLabel.textContent = "Launch ball";
    result.textContent = "Hold to charge, release to shoot";
    wake();
  } else if (!charge) {
    fire(0.46);
  }
});

const motionLabels = {
  off: ["Enable motion", "Tilt to steer while the ball falls"],
  permission: ["Waiting…", "Allow motion access"],
  waiting: ["Waiting…", "Finding your sensors"],
  active: ["Motion on", "Tilt for a small nudge"],
  denied: ["Try again", "Motion access is blocked"],
  unavailable: ["Try again", "Motion unavailable here"],
};

function showMotion(state) {
  const [label, status] = motionLabels[state];
  motionButton.closest(".motion").dataset.state = state;
  motionButton.textContent = label;
  find("motion-status").textContent = status;
  motionButton.disabled = state === "permission" || state === "waiting";
  motionButton.setAttribute("aria-pressed", String(state === "active"));
  recenter.hidden = state !== "active";
}

motionButton.addEventListener("click", () => {
  if (motion.state === "active") motion.disable();
  else motion.enable();
});

recenter.addEventListener("click", () => {
  motion.recenter();
  find("motion-status").textContent = "Tilt centered";
});

soundButton.addEventListener("click", async () => {
  if (sound.enabled) sound.enabled = false;
  else {
    soundButton.disabled = true;
    await sound.enable();
    soundButton.disabled = false;
  }
  soundButton.setAttribute("aria-pressed", String(sound.enabled));
  find("sound-label").textContent = sound.enabled ? "Sound on" : "Sound off";
  sound.impact(ball.material, 3, 0, "brass");
});

document.addEventListener("visibilitychange", () => {
  previousTime = 0;
  accumulator = 0;
  if (document.hidden) resetCharge();
  else wake();
});

selectMaterial();
updateScores();
wake();
