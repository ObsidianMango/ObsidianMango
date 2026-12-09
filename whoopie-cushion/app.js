"use strict";

const voices = {
  classic: { color: "#fb83a6", smoke: "255, 160, 186", word: "PFFFT!" },
  deep: { color: "#c4a9ff", smoke: "202, 175, 255", word: "BRRRP!" },
  squeaky: { color: "#d9ec98", smoke: "220, 238, 167", word: "PEEEP!" }
};
// Timings in seconds within the recorded audio bank.
const recordings = {
  classic: [
    { offset: 0, duration: .858, tap: .19, pauses: [.218] },
    { offset: .876, duration: .948, tap: .19, pauses: [.21] },
    { offset: 1.842, duration: .793, tap: .19, pauses: [.198] }
  ],
  deep: [
    { offset: 2.653, duration: 1.392, tap: .23, pauses: [] },
    { offset: 4.063, duration: 1.426, tap: .23, pauses: [.519, 1.057] }
  ],
  squeaky: [
    { offset: 5.507, duration: .909, tap: .24, pauses: [.314, .633] },
    { offset: 6.434, duration: 1.065, tap: .24, pauses: [.33, .753] }
  ]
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
let master;
let monitor;
let samples;
let recordingRequest;
let decodingRecordings;
let recordingBuffer;
let playingVoice = null;
const recentTakes = new Map();

function chooseRecording(mode) {
  const takes = recordings[mode];
  const last = recentTakes.get(mode);
  const index = last === undefined
    ? Math.floor(Math.random() * takes.length)
    : (last + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
  recentTakes.set(mode, index);
  return takes[index];
}

function downloadRecordings() {
  recordingRequest ??= fetch("audio/recordings.wav").then(response => {
    if (!response.ok) throw new Error("Recording download failed");
    return response.arrayBuffer();
  }).catch(error => {
    recordingRequest = null;
    throw error;
  });
  return recordingRequest;
}

function decodeRecordings() {
  decodingRecordings ??= downloadRecordings()
    .then(bytes => audioContext.decodeAudioData(bytes.slice(0)))
    .then(buffer => { recordingBuffer = buffer; return buffer; })
    .catch(error => {
      decodingRecordings = null;
      recordingRequest = null;
      throw error;
    });
  return decodingRecordings;
}

function wakeAudio() {
  if (!settings.sound) return false;
  try {
    if (!audioContext) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error("Web Audio unavailable");
      audioContext = new Audio();
      master = audioContext.createGain();
      master.gain.value = settings.volume / 100;
      monitor = audioContext.createAnalyser();
      monitor.fftSize = 256;
      samples = new Float32Array(monitor.fftSize);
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

function stopVoice(utterance, releaseSeconds, immediate = false) {
  if (!utterance || utterance.ended) return;
  utterance.release = { seconds: releaseSeconds, time: performance.now() };
  if (immediate) {
    utterance.ended = true;
    if (playingVoice === utterance) playingVoice = null;
  }
  if (!utterance.source) return;

  const now = audioContext.currentTime;
  const { clip, start, gain, source } = utterance;
  let fadeAt = now;
  const fadeSpeed = immediate ? .003 : .009;
  if (!immediate) {
    // Finish the first burst on a tap, then favor a natural pause on release.
    const played = Math.max(0, now - start);
    const minimum = Math.max(played, releaseSeconds, clip.tap);
    const pause = clip.pauses.find(time => time >= minimum && time - minimum <= .105);
    fadeAt = start + (pause ?? minimum);
    if (fadeAt + .045 >= start + clip.duration) return;
  }
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(0, fadeAt, fadeSpeed);
  source.stop(fadeAt + fadeSpeed * 5);
}

function playRecording(utterance, buffer) {
  if (playingVoice !== utterance || utterance.ended || !settings.sound) return;
  if (utterance.release && performance.now() - utterance.release.time > 900) {
    playingVoice = null;
    return;
  }

  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(master);
  const start = Math.max(audioContext.currentTime, utterance.startAfter);
  source.addEventListener("ended", () => {
    utterance.ended = true;
    if (playingVoice === utterance) playingVoice = null;
    source.disconnect();
    gain.disconnect();
    requestFrame();
  }, { once: true });
  source.start(start, utterance.clip.offset, utterance.clip.duration);
  Object.assign(utterance, { source, gain, start });
  if (utterance.release) stopVoice(utterance, utterance.release.seconds);
  audioError.hidden = true;
  requestFrame();
}

function startVoice(clip) {
  if (!wakeAudio()) return null;
  const startAfter = audioContext.currentTime + (playingVoice?.source ? .016 : 0);
  stopVoice(playingVoice, 0, true);
  const utterance = { clip, startAfter, source: null, release: null, ended: false };
  playingVoice = utterance;
  const fail = () => {
    if (playingVoice !== utterance) return;
    stopVoice(utterance, 0, true);
    audioError.hidden = false;
  };
  if (recordingBuffer) {
    try {
      playRecording(utterance, recordingBuffer);
    } catch {
      fail();
    }
  } else {
    decodeRecordings().then(buffer => playRecording(utterance, buffer)).catch(fail);
  }
  return utterance;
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
  const sounding = playingVoice?.source && audioContext.state === "running" && settings.sound && settings.volume > 0;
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
  const progress = clamp(elapsed / (press.clip.duration * 1000), 0, 1);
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
    const airTime = press.clip.duration * 1000;
    const release = press.end === null ? Infinity : Math.max(press.start + press.clip.tap * 1000, press.end);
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

  if (stillMoving || particles.length || (playingVoice?.source && audioContext.state === "running")) requestFrame();
}

function begin(source, id, x = 0) {
  if (squeeze && squeeze.end === null) return false;
  const now = performance.now();
  const voice = voices[settings.mode];
  const clip = chooseRecording(settings.mode);
  squeeze = {
    source, id, voice, clip, start: now, end: null, nextPuff: now,
    tilt: reduceMotion.matches ? 0 : x,
    initial: Math.max(0, compression),
    utterance: startVoice(clip)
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

if (settings.sound) downloadRecordings().catch(() => {});
