"use strict";

const voices = {
  classic: {
    pitch: 119, jitter: .29, opening: .34, body: 550, rasp: 1710,
    pressure: .39, spit: .53, spacing: .105, scoop: .14, seconds: 1.18,
    color: "#fb83a6", smoke: "255, 160, 186", word: "PFFFT!"
  },
  deep: {
    pitch: 68, jitter: .37, opening: .27, body: 370, rasp: 1240,
    pressure: .31, spit: .45, spacing: .15, scoop: .07, seconds: 1.47,
    color: "#c4a9ff", smoke: "202, 175, 255", word: "BRRRP!"
  },
  squeaky: {
    pitch: 238, jitter: .16, opening: .43, body: 940, rasp: 2370,
    pressure: .51, spit: .29, spacing: .083, scoop: .67, seconds: .89,
    color: "#d9ec98", smoke: "220, 238, 167", word: "PEEEP!"
  }
};
const storageKey = "whoopie-cushion-v1";
const tau = 2 * Math.PI;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

const pad = document.getElementById("pad");
const canvas = document.getElementById("cushion");
const context = canvas.getContext("2d");
const padState = document.getElementById("pad-state");
const callout = document.getElementById("callout");
const airFill = document.getElementById("air-fill");
const airTrack = document.getElementById("air-track");
const airValue = document.getElementById("air-value");
const waveBars = [...document.querySelectorAll("#waveform i")];
const soundButton = document.getElementById("sound");
const soundLabel = document.getElementById("sound-label");
const soundOptions = [...document.querySelectorAll("input[name=voice]")];
const volumeInput = document.getElementById("volume");
const volumeValue = document.getElementById("volume-value");
const audioError = document.getElementById("audio-error");

const settings = { mode: "classic", sound: true, volume: 65 };
try {
  const previous = JSON.parse(localStorage.getItem(storageKey));
  if (previous && Object.hasOwn(voices, previous.mode)) settings.mode = previous.mode;
  if (typeof previous?.sound === "boolean") settings.sound = previous.sound;
  if (typeof previous?.volume === "number") settings.volume = clamp(previous.volume, 0, 100);
} catch {
  // The cushion still works when browser storage is unavailable.
}

function saveSettings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    // In a private or storage-restricted window, settings last for this session.
  }
}

let audioContext;
let limiter;
let master;
let monitor;
let samples;
let playingVoice = null;

function wakeAudio() {
  if (!settings.sound) return false;
  try {
    if (!audioContext) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error("Web Audio unavailable");
      audioContext = new Audio();
      limiter = audioContext.createDynamicsCompressor();
      limiter.threshold.value = -3.8;
      limiter.knee.value = 2;
      limiter.ratio.value = 8;
      limiter.attack.value = .002;
      limiter.release.value = .05;
      master = audioContext.createGain();
      master.gain.value = settings.volume / 100;
      monitor = audioContext.createAnalyser();
      monitor.fftSize = 256;
      samples = new Float32Array(monitor.fftSize);
      limiter.connect(master);
      master.connect(monitor);
      monitor.connect(audioContext.destination);
    }
    if (audioContext.state !== "running") {
      audioContext.resume().catch(() => {});
    }
    return true;
  } catch {
    audioError.hidden = false;
    return false;
  }
}

function bandPass(rate, hz, q) {
  const radians = tau * hz / rate;
  const alpha = Math.sin(radians) / (2 * q);
  const gain = alpha / (1 + alpha);
  const feedback = 2 * Math.cos(radians) / (1 + alpha);
  const damping = (1 - alpha) / (1 + alpha);
  let delay1 = 0;
  let delay2 = 0;
  return input => {
    const output = gain * input + delay1;
    delay1 = feedback * output + delay2;
    delay2 = -gain * input - damping * output;
    return output;
  };
}

function makeSound(voice) {
  const rate = 32000;
  const buffer = audioContext.createBuffer(1, Math.round(voice.seconds * rate), rate);
  const output = buffer.getChannelData(0);
  const pitch = voice.pitch * (.91 + Math.random() * .20);
  const body = bandPass(rate, voice.body * (.93 + Math.random() * .14), 1.15);
  const rasp = bandPass(rate, voice.rasp, .83);
  let phase = 0;
  let opening = voice.opening;
  let flutter = 1;
  let pulseStrength = 1;
  let nextChuff = rate * .09;
  let chuffStrength = 1;
  let airFlow = 1;
  let previousPulse = 0;
  let airNoise = 0;
  let low = 0;

  for (let i = 0; i < output.length; i++) {
    const time = i / rate;
    const remaining = 1 - i / output.length;
    if (i >= nextChuff) {
      // Air escapes in uneven bursts, with more sputters as the cushion runs down.
      const gap = Math.random();
      chuffStrength = gap < .19 ? .23 + gap : .49 + gap * .50;
      nextChuff = i + rate * voice.spacing * (.44 + Math.random() * 1.15) * (.74 + .26 * remaining);
    }
    airFlow += (chuffStrength - airFlow) * .006;

    const scoop = 1 + voice.scoop * (time / .049) * Math.exp(1 - time / .049);
    const speed = pitch * (1 - voice.pressure * (1 - remaining)) * flutter * scoop;
    phase += speed / rate;
    if (phase >= 1) {
      phase -= 1;
      flutter = 1 + (Math.random() * 2 - 1) * voice.jitter;
      opening = voice.opening * (.65 + Math.random() * .74);
      pulseStrength = .55 + Math.random() * .53;
    }

    // An asymmetric pulse sounds like a lip opening and snapping shut under pressure.
    const lip = phase / opening;
    const pulse = lip < 1 ? Math.sin(Math.PI * lip) * (1.30 - .64 * lip) * pulseStrength : 0;
    const snap = clamp((pulse - previousPulse) * (rate / speed) * .16, -2.3, 2.3);
    previousPulse = pulse;
    const white = Math.random() * 2 - 1;
    airNoise += (white - airNoise) * .24;
    const breath = (airNoise + .29 * white) * voice.spit * (.45 + .75 * pulse);
    const onset = Math.exp(-time * 37);
    const buzz = body(pulse + .40 * snap + 1.3 * breath);
    const crackle = rasp(.24 * snap + breath * (1.35 + onset * 1.8));
    const mix = .38 * pulse + 1.91 * buzz + 1.55 * crackle;
    low += (mix - low) * .012;

    const attack = Math.min(1, time / .004);
    const tail = Math.min(1, remaining * 11);
    const envelope = attack * tail * remaining ** .30 * airFlow;
    output[i] = .91 * Math.tanh(2.85 * (mix - low) * envelope);
  }
  return buffer;
}

function stopVoice(utterance, releaseSeconds, immediate = false) {
  if (!utterance || utterance.ended) return;
  const now = audioContext.currentTime;
  const played = now - utterance.start;
  const waitedForGesture = releaseSeconds - played > .085;
  // Let even a quick tap play the initial burst before the release ramp.
  const pressLength = waitedForGesture ? Math.max(.164, releaseSeconds) : .164;
  const fadeAt = immediate ? now : Math.max(now, utterance.start + pressLength);
  const fadeSpeed = immediate ? .008 : .025;
  utterance.gain.gain.cancelScheduledValues(now);
  utterance.gain.gain.setTargetAtTime(0, fadeAt, fadeSpeed);
  utterance.source.stop(fadeAt + fadeSpeed * 5);
}

function startVoice(voice) {
  if (!wakeAudio()) return null;
  try {
    stopVoice(playingVoice, 0, true);
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    source.buffer = makeSound(voice);
    source.connect(gain).connect(limiter);
    const utterance = { source, gain, start: audioContext.currentTime, ended: false };
    playingVoice = utterance;
    source.addEventListener("ended", () => {
      utterance.ended = true;
      if (playingVoice === utterance) playingVoice = null;
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    source.start();
    audioError.hidden = true;
    return utterance;
  } catch {
    audioError.hidden = false;
    return null;
  }
}

function renderSettings() {
  document.body.dataset.mode = settings.mode;
  soundOptions.forEach(option => { option.checked = option.value === settings.mode; });
  soundButton.setAttribute("aria-pressed", String(settings.sound));
  soundLabel.textContent = settings.sound ? "Sound on" : "Muted";
  volumeInput.value = settings.volume;
  const percent = settings.volume + "%";
  volumeInput.style.setProperty("--percent", percent);
  volumeInput.setAttribute("aria-valuetext", percent);
  volumeValue.value = percent;
  if (master) {
    master.gain.setTargetAtTime(settings.sound ? settings.volume / 100 : 0, audioContext.currentTime, .013);
  }
}

const atlas = new Image();
const columns = 4;
const rows = 3;
const frames = columns * rows;
const particles = [];
let width = 0;
let height = 0;
let frameRequest = 0;
let squeeze = null;
let compression = 0;
let previousAir = 100;

function requestFrame() {
  if (!frameRequest) frameRequest = requestAnimationFrame(render);
}

atlas.addEventListener("load", requestFrame);
atlas.src = "cushion.webp";

function fitCanvas() {
  const bounds = pad.getBoundingClientRect();
  const density = Math.min(2, window.devicePixelRatio || 1);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.max(1, Math.round(width * density));
  canvas.height = Math.max(1, Math.round(height * density));
  context.setTransform(canvas.width / Math.max(1, width), 0, 0, canvas.height / Math.max(1, height), 0, 0);
  requestFrame();
}

new ResizeObserver(fitCanvas).observe(pad);
fitCanvas();

function drawBackup(modelWidth, modelHeight) {
  const latex = context.createRadialGradient(-modelWidth*.18, -modelHeight*.25, 0, 0, 0, modelWidth*.63);
  latex.addColorStop(0, "#ffb5ca");
  latex.addColorStop(.62, "#ef6591");
  latex.addColorStop(1, "#9b254e");
  context.fillStyle = latex;
  context.strokeStyle = "#ed86aa";
  context.lineWidth = 1.5;
  context.beginPath();
  context.ellipse(0, -modelHeight*.06, modelWidth*.47, modelHeight*.43, 0, 0, tau);
  context.moveTo(modelWidth*.08, modelHeight*.24);
  context.lineTo(modelWidth*.29, modelHeight*.23);
  context.lineTo(modelWidth*.34, modelHeight*.47);
  context.lineTo(modelWidth*.18, modelHeight*.5);
  context.closePath();
  context.fill();
  context.stroke();
}

function drawCushion(press, tilt) {
  const tileWidth = atlas.naturalWidth / columns;
  const tileHeight = atlas.naturalHeight / rows;
  const ratio = tileWidth && tileHeight ? tileWidth / tileHeight : 1.055;
  const amount = Math.max(0, press);
  const restingWidth = Math.min(width * .87, Math.max(80, (height - 67) * ratio));
  const modelWidth = restingWidth * (1 + .065 * amount - .1 * Math.min(0, press));
  const modelHeight = restingWidth / ratio * (1 - .10 * amount - .14 * Math.min(0, press));
  const cx = width * .49;
  const cy = height * .49 + restingWidth * .079 * amount;
  const rotation = tilt * .083 * amount;

  context.save();
  context.translate(cx, cy + modelHeight * .367);
  context.scale(1, .30);
  const shadow = context.createRadialGradient(1, 0, restingWidth * .04, 1, 0, modelWidth * .64);
  shadow.addColorStop(0, "#0b0514df");
  shadow.addColorStop(.58, "#0b0514a5");
  shadow.addColorStop(1, "#0b051400");
  context.fillStyle = shadow;
  context.fillRect(-modelWidth, -modelWidth, modelWidth * 2, modelWidth * 2);
  context.restore();

  context.save();
  context.translate(cx, cy);
  context.rotate(rotation);
  if (tileWidth && tileHeight) {
    const frame = Math.round(amount * (frames - 1));
    context.drawImage(
      atlas, (frame % columns) * tileWidth, Math.floor(frame / columns) * tileHeight, tileWidth, tileHeight,
      -modelWidth / 2, -modelHeight / 2, modelWidth, modelHeight
    );
  } else {
    drawBackup(modelWidth, modelHeight);
  }
  context.restore();

  return {
    x: cx + modelWidth * .207 * Math.cos(rotation) - modelHeight * .428 * Math.sin(rotation),
    y: cy + modelHeight * .428 * Math.cos(rotation) + modelWidth * .207 * Math.sin(rotation)
  };
}

function spawnPuff(now, origin, voice, initial) {
  particles.push({
    x: origin.x,
    y: origin.y,
    dx: (31 + Math.random() * 45) * (width < 460 ? .72 : 1),
    dy: -30 - Math.random() * 29,
    size: (width < 460 ? 7 : 10) + Math.random() * 7,
    born: now,
    lifetime: 460 + Math.random() * 190,
    spin: Math.random() * 1.1 - .55,
    tint: voice.smoke,
    phase: Math.random() * tau
  });
  if (initial) {
    particles.push({
      ...particles.at(-1),
      dx: particles.at(-1).dx + 13,
      dy: particles.at(-1).dy + 23,
      size: particles.at(-1).size * .65,
      lifetime: 390,
      phase: Math.random() * tau
    });
  }
}

function drawPuffs(now) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const puff = particles[i];
    const age = (now - puff.born) / puff.lifetime;
    if (age >= 1) {
      particles.splice(i, 1);
      continue;
    }
    const travel = 1 - (1 - age) ** 1.72;
    const radius = puff.size * (.57 + 1.02 * age);
    context.save();
    context.translate(puff.x + travel * puff.dx, puff.y + travel * puff.dy);
    context.rotate(puff.spin * travel);
    context.globalAlpha = Math.min(1, age * 13 + .15) * ((1 - age) ** 1.4);
    context.beginPath();
    for (let lobe = 0; lobe < 56; lobe++) {
      const angle = lobe / 56 * tau;
      const r = radius * (1 + .12 * Math.sin(angle * 5 + puff.phase) + .045 * Math.cos(angle * 8));
      const x = r * Math.cos(angle);
      const y = r * Math.sin(angle) * .82;
      if (lobe === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    const gradient = context.createRadialGradient(-radius*.2, -radius*.15, 0, 0, 0, radius*1.2);
    gradient.addColorStop(0, "rgba(" + puff.tint + ", .83)");
    gradient.addColorStop(1, "rgba(" + puff.tint + ", .2)");
    context.fillStyle = gradient;
    context.strokeStyle = "rgba(" + puff.tint + ", .28)";
    context.lineWidth = 1;
    context.fill();
    context.stroke();
    context.restore();
  }
}

function drawWaveform() {
  const sounding = playingVoice && audioContext.state === "running" && settings.sound && settings.volume > 0;
  if (sounding) monitor.getFloatTimeDomainData(samples);
  const stride = 25;
  waveBars.forEach((bar, i) => {
    let total = 0;
    if (sounding) {
      for (let j = i * stride; j < (i + 1) * stride; j++) total += samples[j] ** 2;
    }
    const signal = Math.sqrt(total / stride);
    const base = i % 4 === 2 ? 7 : 3;
    bar.style.setProperty("--wave", (base + Math.min(20, signal * 96)).toFixed(1) + "px");
  });
}

const stateLabels = {
  ready: "Ready",
  squeezing: "Squeezing",
  empty: "Out of air",
  refilling: "Refilling"
};

function updateAir(state) {
  if (state !== pad.dataset.state) {
    pad.dataset.state = state;
    padState.textContent = stateLabels[state];
  }
  const percent = Math.round((1 - Math.max(0, compression)) * 100);
  if (percent !== previousAir) {
    previousAir = percent;
    airFill.style.setProperty("--air", percent / 100);
    airValue.textContent = percent + "%";
    airTrack.setAttribute("aria-valuenow", percent);
  }
}

function pressAmount(elapsed, press) {
  const progress = clamp(elapsed / (press.voice.seconds * 1000), 0, 1);
  const amount = .77 * progress ** .48 + .23 * Math.min(1, elapsed / 180);
  return clamp(press.initial + (1 - press.initial) * amount, 0, 1);
}

function render(now) {
  frameRequest = 0;
  let state = "ready";
  let tilt = 0;
  let stillMoving = false;
  let puff = false;
  let showWord = false;
  const press = squeeze;

  if (press) {
    tilt = press.tilt;
    const elapsed = Math.max(0, now - press.start);
    const airTime = press.voice.seconds * 1000;
    const release = press.end === null ? Infinity : Math.max(press.start + 124, press.end);
    const beganRefill = now >= release;
    if (beganRefill) {
      const dt = (now - release) / 1000;
      if (dt < .57) {
        const peak = pressAmount(release - press.start, press);
        const rebound = reduceMotion.matches ? Math.exp(-14 * dt) : Math.exp(-8.1 * dt) * Math.cos(14.5 * dt);
        compression = peak * rebound;
        state = "refilling";
        stillMoving = true;
      } else {
        compression = 0;
        squeeze = null;
      }
    } else {
      compression = pressAmount(elapsed, press);
      state = elapsed >= airTime ? "empty" : "squeezing";
      stillMoving = elapsed < airTime + 280;
      puff = elapsed < airTime - 65 && now >= press.nextPuff && !reduceMotion.matches;
    }
    showWord = elapsed < airTime - 15 && now < release + 130;
  } else {
    compression = 0;
  }

  context.clearRect(0, 0, width, height);
  const origin = drawCushion(compression, tilt);
  if (puff) {
    spawnPuff(now, origin, press.voice, press.nextPuff === press.start);
    press.nextPuff = now + 113 + compression * 150;
  }
  drawPuffs(now);
  callout.classList.toggle("active", showWord);
  updateAir(state);
  drawWaveform();

  if (stillMoving || particles.length) requestFrame();
}

function begin(source, id, x = 0) {
  if (squeeze && squeeze.end === null) return false;
  const now = performance.now();
  const voice = voices[settings.mode];
  squeeze = {
    source, id, voice, start: now, end: null, nextPuff: now,
    tilt: reduceMotion.matches ? 0 : x,
    initial: Math.max(0, compression),
    utterance: startVoice(voice)
  };
  callout.textContent = voice.word;
  callout.style.setProperty("--burst-color", voice.color);
  requestFrame();
  return true;
}

function finish(source, id, cancelled = false) {
  if (!squeeze || squeeze.end !== null || squeeze.source !== source || squeeze.id !== id) return;
  squeeze.end = performance.now();
  if (!cancelled && squeeze.utterance) wakeAudio();
  stopVoice(squeeze.utterance, (squeeze.end - squeeze.start) / 1000, cancelled);
  requestFrame();
}

pad.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  const bounds = pad.getBoundingClientRect();
  const x = clamp((event.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1);
  if (begin("pointer", event.pointerId, x)) {
    event.preventDefault();
    if (event.pointerType === "mouse") pad.focus({ preventScroll: true });
    pad.setPointerCapture(event.pointerId);
  }
});
pad.addEventListener("pointerup", event => finish("pointer", event.pointerId));
pad.addEventListener("pointercancel", event => finish("pointer", event.pointerId, true));
pad.addEventListener("lostpointercapture", event => finish("pointer", event.pointerId, true));
pad.addEventListener("touchend", () => {
  // Some touch browsers grant the initial audio gesture when the finger lifts.
  if (playingVoice && settings.sound) wakeAudio();
}, { passive: true });

window.addEventListener("keydown", event => {
  const padKey = event.target === pad && (event.code === "Space" || event.code === "Enter");
  const spaceShortcut = event.target === document.body && event.code === "Space";
  if ((!padKey && !spaceShortcut) || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  if (!event.repeat) begin("key", event.code);
});
window.addEventListener("keyup", event => {
  if (squeeze?.source !== "key" || squeeze.id !== event.code) return;
  event.preventDefault();
  finish("key", event.code);
});
pad.addEventListener("click", event => {
  if (event.detail === 0 && begin("click", 0)) finish("click", 0);
});

function cancelSqueeze() {
  if (squeeze?.end === null) finish(squeeze.source, squeeze.id, true);
  stopVoice(playingVoice, 0, true);
}
window.addEventListener("blur", cancelSqueeze);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelSqueeze();
});

soundButton.addEventListener("click", () => {
  settings.sound = !settings.sound;
  if (settings.sound) wakeAudio();
  else stopVoice(playingVoice, 0, true);
  renderSettings();
  saveSettings();
  requestFrame();
});

for (const option of soundOptions) {
  option.addEventListener("change", () => {
    settings.mode = option.value;
    wakeAudio();
    renderSettings();
    saveSettings();
    requestFrame();
  });
}
volumeInput.addEventListener("input", () => {
  settings.volume = Number(volumeInput.value);
  renderSettings();
  requestFrame();
});
volumeInput.addEventListener("change", saveSettings);
renderSettings();
requestFrame();
