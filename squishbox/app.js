import { Ball, MATERIALS, STEP, clamp } from "./physics.js";
import { ImpactSound, MotionInput } from "./inputs.js";
import { TrayRenderer } from "./renderer.js";

const stage = document.querySelector("#stage");
const motionButton = document.querySelector("#motion");
const motionPanel = motionButton.closest(".motion");
const motionStatus = document.querySelector("#motion-status");
const recenterButton = document.querySelector("#recenter");
const soundButton = document.querySelector("#sound");
const soundLabel = document.querySelector("#sound-label");
const feel = document.querySelector("#feel");
const materialButtons = Array.from(document.querySelectorAll(".material-card"));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const sound = new ImpactSound();
const preference = "squishbox.ball";
let kind = 0;
try {
  const saved = localStorage.getItem(preference);
  kind = Math.max(0, MATERIALS.findIndex(material => material.id === saved));
} catch {
  // The toy also works when browser storage is unavailable.
}

const ball = new Ball(MATERIALS[kind], (material, speed, side, surface) => sound.impact(material, speed, side, surface));
let frame = 0;
let previousTime = 0;
let accumulator = 0;
let previousPose = [];
let dirty = true;
let pointer = null;
let statusTimer = 0;

const renderer = new TrayRenderer(stage, invalidate);
const motion = new MotionInput(showMotion, wake, strength => {
  if (!ball.grab) ball.shake(strength);
  wake();
});

function wake() {
  if (!frame) frame = requestAnimationFrame(update);
}

function invalidate() {
  dirty = true;
  wake();
}

function update(now) {
  frame = 0;
  accumulator += previousTime ? clamp((now - previousTime) / 1000, 0, 0.05) : STEP;
  previousTime = now;
  const input = motion.read(now);
  while (accumulator >= STEP) {
    ball.step(STEP, input);
    accumulator -= STEP;
  }

  const pose = [ball.x, ball.y, ball.height, ball.squish, ball.flatten, ball.axisX, ball.axisY,
    ...ball.spin];
  if (dirty || pose.some((value, index) => Math.abs(value - previousPose[index]) > 0.00012)) {
    renderer.draw(ball, kind);
    previousPose = pose;
    dirty = false;
  }

  if (ball.active || input.shakeX || input.shakeY) {
    wake();
  } else {
    previousTime = 0;
    accumulator = 0;
  }
}

function refreshMaterial() {
  const material = MATERIALS[kind];
  document.documentElement.style.setProperty("--accent", material.accent);
  document.documentElement.style.setProperty("--glow", material.glow);
  feel.textContent = material.feel;
  for (const button of materialButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.material === material.id));
  }
}

for (const button of materialButtons) {
  button.addEventListener("click", () => {
    const next = MATERIALS.findIndex(material => material.id === button.dataset.material);
    if (next < 0 || next === kind) return;
    kind = next;
    const material = MATERIALS[kind];
    ball.swap(material, !reducedMotion.matches);
    refreshMaterial();
    try {
      localStorage.setItem(preference, material.id);
    } catch {
      // Keep the current selection in memory if the browser blocks storage.
    }
    invalidate();
  });
}

const motionLabels = {
  off: ["Enable motion", "Tilt or shake to play"],
  permission: ["Waiting…", "Allow motion access"],
  waiting: ["Waiting…", "Finding your sensors"],
  active: ["Motion on", "Tilt or shake"],
  denied: ["Try again", "Motion access is blocked"],
  unavailable: ["Try again", "Motion unavailable here"],
};

function showMotion(state) {
  clearTimeout(statusTimer);
  const [label, status] = motionLabels[state];
  motionPanel.dataset.state = state;
  motionButton.textContent = label;
  motionStatus.textContent = status;
  motionButton.disabled = state === "permission" || state === "waiting";
  motionButton.setAttribute("aria-pressed", String(state === "active"));
  recenterButton.hidden = state !== "active";
}

motionButton.addEventListener("click", () => {
  if (motion.state === "active") motion.disable();
  else motion.enable();
});

recenterButton.addEventListener("click", () => {
  motion.recenter();
  motionStatus.textContent = "Tilt centered";
  clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => showMotion(motion.state), 1250);
});

soundButton.addEventListener("click", async () => {
  if (sound.enabled) {
    sound.enabled = false;
  } else {
    soundButton.disabled = true;
    await sound.enable();
    soundButton.disabled = false;
  }
  soundButton.setAttribute("aria-pressed", String(sound.enabled));
  soundLabel.textContent = sound.enabled ? "Sound on" : "Sound off";
  if (sound.enabled) sound.impact(ball.material, 3, 0);
});

stage.addEventListener("pointerdown", event => {
  if (pointer || event.button !== 0) return;
  const [x, y] = renderer.pointer(event.clientX, event.clientY, ball.height);
  const isOnBall = Math.hypot(ball.x - x, ball.y - y) < ball.material.radius * 1.15;
  pointer = {
    id: event.pointerId, x, y, vx: 0, vy: 0, time: performance.now(),
    offsetX: isOnBall ? ball.x - x : 0,
    offsetY: isOnBall ? ball.y - y : 0,
  };
  ball.pressX = clamp(-pointer.offsetX / ball.material.radius, -0.68, 0.68);
  ball.pressY = clamp(-pointer.offsetY / ball.material.radius, -0.68, 0.68);
  ball.grab = { x: x + pointer.offsetX, y: y + pointer.offsetY };
  stage.setPointerCapture(event.pointerId);
  wake();
});

stage.addEventListener("pointermove", event => {
  if (pointer?.id !== event.pointerId) return;
  const now = performance.now();
  const [x, y] = renderer.pointer(event.clientX, event.clientY, ball.height);
  const dt = clamp((now - pointer.time) / 1000, 0.007, 0.10);
  pointer.vx = pointer.vx * 0.36 + (x - pointer.x) / dt * 0.64;
  pointer.vy = pointer.vy * 0.36 + (y - pointer.y) / dt * 0.64;
  pointer.x = x;
  pointer.y = y;
  pointer.time = now;
  ball.grab.x = x + pointer.offsetX;
  ball.grab.y = y + pointer.offsetY;
  wake();
});

function endGrab(event) {
  if (pointer?.id !== event.pointerId) return;
  if (event.type === "pointerup") {
    const freshness = clamp(1 - (performance.now() - pointer.time) / 105, 0, 1);
    ball.nudge(pointer.vx * freshness * 0.48, pointer.vy * freshness * 0.48);
  }
  pointer = null;
  ball.grab = null;
  wake();
}

for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  stage.addEventListener(name, endGrab);
}
stage.addEventListener("contextmenu", event => event.preventDefault());

const nudges = {
  ArrowLeft: [-4.3, 0],
  ArrowRight: [4.3, 0],
  ArrowUp: [0, 4.3],
  ArrowDown: [0, -4.3],
};

stage.addEventListener("keydown", event => {
  const vector = nudges[event.key];
  if (!vector || event.altKey || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  ball.nudge(...vector);
  wake();
});

const resize = new ResizeObserver(() => {
  renderer.resize();
  invalidate();
});
resize.observe(stage);
document.addEventListener("visibilitychange", () => {
  previousTime = 0;
  accumulator = 0;
  if (!document.hidden) invalidate();
});

refreshMaterial();
invalidate();
