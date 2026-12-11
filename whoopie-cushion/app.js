"use strict";

const voices = {
  classic: { color: "#fb83a6", smoke: "255, 160, 186", word: "PFFFT!" },
  deep: { color: "#c4a9ff", smoke: "202, 175, 255", word: "BRRRP!" },
  squeaky: { color: "#d9ec98", smoke: "220, 238, 167", word: "PEEEP!" }
};
// Timings in seconds in the decoded audio bank.
const recordings = {
  classic: [
    { offset: 0.0, duration: 0.837, tap: 0.21, pauses: [0.21] },
    { offset: 0.893, duration: 0.98391, tap: 0.19128, pauses: [0.19128] },
    { offset: 1.93291, duration: 1.08997, tap: 0.19622, pauses: [0.19622, 0.71622] },
    { offset: 3.07888, duration: 0.84894, tap: 0.16444, pauses: [0.16444] },
    { offset: 3.98381, duration: 0.95194, tap: 0.318, pauses: [0.16, 0.35834] },
    { offset: 4.99175, duration: 1.03703, tap: 0.1265, pauses: [0.1265] },
    { offset: 6.08478, duration: 1.16172, tap: 0.244, pauses: [0.64341] },
    { offset: 7.3025, duration: 1.086, tap: 0.43, pauses: [0.28266, 0.51303] },
    { offset: 8.4445, duration: 1.04559, tap: 0.37694, pauses: [0.37694] },
    { offset: 9.54609, duration: 1.33712, tap: 0.287, pauses: [] },
    { offset: 10.93922, duration: 0.86834, tap: 0.19347, pauses: [0.19347] },
    { offset: 11.86356, duration: 0.76403, tap: 0.291, pauses: [0.09794, 0.36434] },
    { offset: 12.68359, duration: 0.82656, tap: 0.27575, pauses: [0.27575] },
    { offset: 13.56616, duration: 0.79078, tap: 0.14847, pauses: [0.14847] },
    { offset: 14.41294, duration: 0.88009, tap: 0.304, pauses: [0.45909] },
    { offset: 15.34903, duration: 0.96534, tap: 0.28675, pauses: [0.28675, 0.6445] }
  ],
  deep: [
    { offset: 16.37037, duration: 1.65906, tap: 0.278, pauses: [] },
    { offset: 18.08544, duration: 1.60681, tap: 0.325, pauses: [0.60909, 1.24463] },
    { offset: 19.74825, duration: 0.84306, tap: 0.355, pauses: [0.59122] },
    { offset: 20.64731, duration: 1.00753, tap: 0.18831, pauses: [0.18831, 0.78984] },
    { offset: 21.71084, duration: 1.61706, tap: 0.259, pauses: [0.61531] },
    { offset: 23.38391, duration: 2.02209, tap: 0.376, pauses: [] },
    { offset: 25.462, duration: 1.84466, tap: 0.436, pauses: [1.51238] },
    { offset: 27.36266, duration: 1.22869, tap: 0.51956, pauses: [0.51956] },
    { offset: 28.64734, duration: 0.99444, tap: 0.226, pauses: [0.72859] },
    { offset: 29.69778, duration: 1.23953, tap: 0.352, pauses: [0.54878] },
    { offset: 30.99331, duration: 1.28609, tap: 0.386, pauses: [0.21522, 0.477] },
    { offset: 32.33541, duration: 1.41813, tap: 0.29013, pauses: [0.29013] },
    { offset: 33.80953, duration: 0.91606, tap: 0.418, pauses: [0.45216] },
    { offset: 34.78159, duration: 0.93625, tap: 0.293, pauses: [0.125, 0.38834] },
    { offset: 35.77384, duration: 1.28313, tap: 0.268, pauses: [0.82475] },
    { offset: 37.11297, duration: 1.46566, tap: 0.312, pauses: [1.08606] }
  ],
  squeaky: [
    { offset: 38.63462, duration: 0.79769, tap: 0.301, pauses: [0.301, 0.57084] },
    { offset: 39.48831, duration: 0.83703, tap: 0.177, pauses: [0.177, 0.48691] },
    { offset: 40.38134, duration: 0.69225, tap: 0.246, pauses: [] },
    { offset: 41.12959, duration: 0.95809, tap: 0.296, pauses: [0.67225] },
    { offset: 42.14369, duration: 1.00472, tap: 0.33863, pauses: [0.33863] },
    { offset: 43.20441, duration: 0.84222, tap: 0.21019, pauses: [0.21019] },
    { offset: 44.10263, duration: 0.77931, tap: 0.341, pauses: [0.15753, 0.40763] },
    { offset: 44.93794, duration: 1.05159, tap: 0.24125, pauses: [0.24125, 0.77059] },
    { offset: 46.04553, duration: 1.17116, tap: 0.326, pauses: [0.919] },
    { offset: 47.27269, duration: 1.02906, tap: 0.405, pauses: [0.16775, 0.49006] },
    { offset: 48.35775, duration: 0.83269, tap: 0.247, pauses: [0.15369] },
    { offset: 49.24644, duration: 0.89081, tap: 0.11475, pauses: [0.11475] },
    { offset: 50.19325, duration: 0.83125, tap: 0.19719, pauses: [0.19719, 0.55384] },
    { offset: 51.0805, duration: 0.91438, tap: 0.22662, pauses: [0.22662] },
    { offset: 52.05087, duration: 1.11919, tap: 0.27872, pauses: [0.27872] },
    { offset: 53.22606, duration: 1.14678, tap: 0.303, pauses: [0.13359, 0.39228] }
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
const takePools = new Map();

function chooseRecording(mode) {
  const takes = recordings[mode];
  const pool = takePools.get(mode) ?? { remaining: [], recent: [] };
  if (!pool.remaining.length) pool.remaining = [...takes];

  // Play every take before reusing one. Keep recent takes out of the next round's opening.
  const fresh = pool.remaining.filter(take => !pool.recent.includes(take));
  const choices = fresh.length ? fresh : pool.remaining;
  const take = choices[Math.floor(Math.random() * choices.length)];
  pool.remaining.splice(pool.remaining.indexOf(take), 1);
  pool.recent.push(take);
  if (pool.recent.length > 6) pool.recent.shift();
  takePools.set(mode, pool);

  const semitones = Math.random() * 5 - 2.5;
  const rate = 2 ** (semitones / 12);
  return {
    offset: take.offset,
    sourceDuration: take.duration,
    duration: take.duration / rate,
    tap: take.tap / rate,
    pauses: take.pauses.map(pause => pause / rate),
    rate
  };
}

function downloadRecordings() {
  recordingRequest ??= fetch("audio/takes.mp3").then(response => {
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
    // Give each take time to finish its opening on a tap and favor a natural pause on release.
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
  source.playbackRate.value = utterance.clip.rate;
  source.connect(gain).connect(master);
  const start = Math.max(audioContext.currentTime, utterance.startAfter);
  source.addEventListener("ended", () => {
    utterance.ended = true;
    if (playingVoice === utterance) playingVoice = null;
    source.disconnect();
    gain.disconnect();
    requestFrame();
  }, { once: true });
  source.start(start, utterance.clip.offset, utterance.clip.sourceDuration);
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
