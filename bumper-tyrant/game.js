const ids = [
  "app", "stage", "menu", "districts", "start", "load-error", "hud", "score", "time", "goal", "goal-label",
  "district-name", "combo", "sound", "pause", "feedback", "toast", "controls", "joystick",
  "stick", "smash", "smash-label", "smash-hint", "overlay", "overlay-kicker", "overlay-title",
  "overlay-summary", "results", "final-score", "best-score", "best-combo", "next", "retry",
  "share", "menu-button", "share-status"
];
const ui = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
const saveKey = "bumper-tyrant-v1";
const number = new Intl.NumberFormat("en-US");
const clamp = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touchInput = matchMedia("(any-pointer: coarse)");
const movementKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

main();

async function main() {
  try {
    const engine = await import("./world.js");
    run(engine);
  } catch (error) {
    console.error(error);
    showLoadError("The 3D city couldn’t load. Reload the game to try again.");
  }
}

function showLoadError(message) {
  ui["load-error"].hidden = false;
  ui["load-error"].textContent = message;
  ui.start.textContent = "Reload game";
  ui.start.disabled = false;
  ui.start.onclick = () => location.reload();
}

function readSave() {
  try {
    const save = JSON.parse(localStorage.getItem(saveKey));
    if (save && Array.isArray(save.records)) {
      return {
        unlock: Number.isInteger(save.unlock) ? clamp(save.unlock, 0, 2) : 0,
        muted: save.muted === true,
        records: save.records
      };
    }
  } catch {
    // The game can still run when browser storage is unavailable.
  }
  return { unlock: 0, muted: false, records: [] };
}

function run({ makeWorld, districts, cityLimit, screenRight, screenDown, startAngle }) {
  const world = makeWorld(ui.stage, ui.app, reducedMotion);
  const save = readSave();
  const keys = new Set();
  const stick = { pointer: null, x: 0, y: 0 };
  const popups = [];
  const player = {};
  const smashLength = 0.38;
  const rewards = { house: 100, tower: 150, clock: 180, landmark: 250 };
  const sfx = makeSound(save);
  let round;
  let buildings;
  let pick = 0;
  let mode = "menu";
  let shake = 0;
  let sceneTime = 0;
  let lastFrame = 0;
  let dirtyDraw = true;
  let stopped = false;
  let hudValues = "";
  let settle = 0;

  function persist() {
    try {
      localStorage.setItem(saveKey, JSON.stringify(save));
    } catch {
      // Keep scores for this session even if browser storage is unavailable.
    }
  }

  function setPlayer(menu) {
    Object.assign(player, {
      x: 0, z: 1.48, vx: 0, vz: 0, speed: 0, walk: 0, angle: menu ? 0.6 : startAngle,
      visualAngle: menu ? 0.6 : startAngle, extension: 0, heavy: false, swing: smashLength
    });
  }

  function resetInputs() {
    keys.clear();
    if (stick.pointer !== null && ui.joystick.hasPointerCapture(stick.pointer)) {
      ui.joystick.releasePointerCapture(stick.pointer);
    }
    clearStick();
  }

  function setScreen(screen) {
    mode = screen;
    dirtyDraw = true;
    ui.app.dataset.screen = screen;
    const menu = screen === "menu";
    const playing = screen === "playing";
    ui.menu.hidden = !menu;
    ui.hud.hidden = !playing;
    ui.controls.hidden = !playing;
    ui.overlay.hidden = menu || playing;
    ui.feedback.hidden = !playing;
    if (!playing) {
      ui.toast.hidden = true;
      ui["share-status"].textContent = "";
      resetInputs();
    }
  }

  function drawDistricts() {
    const selected = document.activeElement?.dataset?.district;
    ui.districts.replaceChildren();
    districts.forEach((district, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "district";
      item.dataset.district = index;
      item.style.setProperty("--district", district.accent);
      item.setAttribute("aria-pressed", String(index === pick));
      item.disabled = index > save.unlock;
      const name = document.createElement("strong");
      const note = document.createElement("small");
      name.textContent = district.name;
      const medal = save.records[index]?.medal;
      note.textContent = item.disabled ? "Locked" : medal ? medal + " medal" : district.quota + " to clear";
      item.append(name, note);
      item.addEventListener("click", () => {
        if (pick === index) return;
        loadMenu(index);
      });
      ui.districts.append(item);
      if (!item.disabled && selected === String(index)) item.focus();
    });
  }

  function loadMenu(index = pick) {
    pick = index;
    setScreen("menu");
    setPlayer(true);
    buildings = world.load(districts[pick]);
    drawDistricts();
  }

  function start(index = pick) {
    if (stopped || index > save.unlock) return;
    pick = index;
    const district = districts[pick];
    round = {
      time: district.deadline, elapsed: 0, smashed: 0, score: 0, energy: 0,
      combo: 0, longest: 0, comboLeft: 0, cooldown: 0, toastUntil: 0, finished: false
    };
    buildings = world.load(district);
    shake = 0;
    setPlayer(false);
    resetInputs();
    ui.feedback.replaceChildren();
    popups.length = 0;
    ui["district-name"].textContent = district.name;
    ui["smash-hint"].textContent = touchInput.matches ? "TAP" : "SPACE";
    ui.toast.hidden = true;
    document.activeElement?.blur();
    setScreen("playing");
    updateHud();
    announce("Smash " + district.quota + " buildings. Striped clocks add time.", 3.5);
    sfx.play("start");
  }

  function pause() {
    if (mode !== "playing") return;
    setScreen("paused");
    ui["overlay-kicker"].textContent = districts[pick].name;
    ui["overlay-title"].textContent = "Paused";
    ui["overlay-summary"].textContent = "Drag the stick or use the arrow keys to steer.";
    ui.results.hidden = true;
    ui.retry.hidden = true;
    ui.share.hidden = true;
    ui.next.textContent = "Resume";
    ui.next.focus();
  }

  function resume() {
    if (mode !== "paused") return;
    document.activeElement?.blur();
    setScreen("playing");
    if (round.toastUntil > round.elapsed) ui.toast.hidden = false;
  }

  function finish() {
    if (round.finished) return;
    round.finished = true;
    const district = districts[pick];
    const clear = round.smashed >= district.quota;
    const medal = round.smashed >= district.gold ? "Gold" : round.smashed >= district.silver ? "Silver" : clear ? "Bronze" : "";
    const old = save.records[pick] ?? {};
    const medals = ["", "Bronze", "Silver", "Gold"];
    const best = Math.max(Number(old.score) || 0, round.score);
    const bestMedal = medals[Math.max(0, medals.indexOf(old.medal), medals.indexOf(medal))];
    save.records[pick] = { score: best, medal: bestMedal };
    const hasNext = clear && pick < districts.length - 1;
    const unlocked = hasNext && save.unlock < pick + 1;
    if (unlocked) save.unlock = pick + 1;
    persist();

    setScreen("results");
    settle = 2.2;
    ui["overlay-kicker"].textContent = district.name;
    ui["overlay-title"].textContent = clear ? medal + " medal!" : "Time’s up";
    ui["overlay-summary"].textContent = clear
      ? round.smashed + " buildings smashed." + (unlocked ? " Next district unlocked." : "")
      : "You smashed " + round.smashed + " of the " + district.quota + " buildings required.";
    ui["final-score"].textContent = number.format(round.score);
    ui["best-score"].textContent = number.format(best);
    ui["best-combo"].textContent = round.longest + " hits";
    ui.results.hidden = false;
    ui.retry.hidden = !hasNext;
    ui.share.hidden = false;
    ui.next.textContent = hasNext ? "Next district" : "Play again";
    ui.next.focus();
    sfx.play(clear ? "win" : "end");
  }

  function announce(message, seconds = 1.7) {
    ui.toast.textContent = message;
    ui.toast.hidden = false;
    round.toastUntil = round.elapsed + seconds;
  }

  function updateHud() {
    const seconds = Math.ceil(round.time);
    const swinging = player.swing < 0.24;
    const values = [pick, round.score, seconds, round.smashed, round.combo, round.energy, swinging].join("/");
    if (values === hudValues) return;
    hudValues = values;
    const district = districts[pick];
    const clear = round.smashed >= district.quota;
    const silver = round.smashed >= district.silver;
    const gold = round.smashed >= district.gold;
    const target = !clear ? district.quota : !silver ? district.silver : district.gold;
    const ready = round.energy >= 100;
    ui.score.textContent = number.format(round.score);
    ui.time.textContent = seconds;
    ui.time.parentElement.classList.toggle("low", seconds <= 10);
    ui["goal-label"].textContent = gold ? "Gold" : silver ? "To gold" : clear ? "To silver" : "To clear";
    ui.goal.textContent = gold ? String(round.smashed) : round.smashed + " / " + target;
    ui.goal.parentElement.classList.toggle("complete", clear);
    ui.combo.hidden = round.combo < 2 || round.comboLeft <= 0;
    ui.combo.textContent = round.combo + " chain · ×" + multiplier();
    ui.smash.style.setProperty("--fill", Math.floor(round.energy) + "%");
    ui.smash.classList.toggle("ready", ready);
    ui.smash.classList.toggle("swing", swinging);
    ui["smash-label"].textContent = ready ? "MEGA" : "SMASH";
    ui.smash.setAttribute("aria-label", ready ? "Mega smash ready" : "Smash");
  }

  function multiplier() {
    return Math.min(5, 1 + Math.floor((Math.max(1, round.combo) - 1) / 3));
  }

  function blocked(x, z) {
    return buildings.some((b) => {
      if (b.hp <= 0) return false;
      const dx = Math.max(0, Math.abs(b.x - x) - b.w * 0.5);
      const dz = Math.max(0, Math.abs(b.z - z) - b.d * 0.5);
      return dx * dx + dz * dz < 0.52 * 0.52;
    });
  }

  function pressed(...codes) {
    return codes.some((code) => keys.has(code));
  }

  function move(dt) {
    let sx = stick.x + Number(pressed("ArrowRight", "KeyD")) - Number(pressed("ArrowLeft", "KeyA"));
    let sy = stick.y + Number(pressed("ArrowDown", "KeyS")) - Number(pressed("ArrowUp", "KeyW"));
    const norm = Math.max(1, Math.hypot(sx, sy));
    sx /= norm;
    sy /= norm;
    const dx = screenRight[0] * sx + screenDown[0] * sy;
    const dz = screenRight[1] * sx + screenDown[1] * sy;
    const swinging = player.swing < smashLength;

    if (!swinging && Math.hypot(dx, dz) > 0.08) player.angle = Math.atan2(dx, dz);
    const smoothing = 1 - Math.exp(-14 * dt);
    const topSpeed = swinging ? 5.1 : 10.9;
    player.vx += (dx * topSpeed - player.vx) * smoothing;
    player.vz += (dz * topSpeed - player.vz) * smoothing;
    const x = clamp(player.x + player.vx * dt, -cityLimit, cityLimit);
    const z = clamp(player.z + player.vz * dt, -cityLimit, cityLimit);
    let distance = 0;
    if (!blocked(x, player.z)) {
      distance += (x - player.x) ** 2;
      player.x = x;
    } else {
      player.vx = 0;
    }
    if (!blocked(player.x, z)) {
      distance += (z - player.z) ** 2;
      player.z = z;
    } else {
      player.vz = 0;
    }
    const rotation = player.angle - player.visualAngle;
    player.visualAngle += Math.atan2(Math.sin(rotation), Math.cos(rotation)) * (1 - Math.exp(-24 * dt));
    const travel = Math.sqrt(distance);
    player.walk += travel * 2.52;
    player.speed = travel / dt;
  }

  function targetAt(angle, assist = false) {
    const fx = Math.sin(angle);
    const fz = Math.cos(angle);
    let target = null;
    let best = Infinity;
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      const dx = b.x - player.x;
      const dz = b.z - player.z;
      const ahead = dx * fx + dz * fz;
      const lateral = Math.abs(dx * fz - dz * fx);
      const margin = Math.min(b.w, b.d) * 0.49;
      const reach = 4.6 + margin;
      const side = (assist ? 0.65 + ahead * 0.42 : 0.63) + margin;
      if (ahead < 0.15 || ahead > reach || lateral > side) continue;
      const rank = Math.hypot(dx, dz) + lateral * 0.7;
      if (rank < best) {
        target = b;
        best = rank;
      }
    }
    return target;
  }

  function smash() {
    if (mode !== "playing" || round.cooldown > 0) return;
    player.heavy = round.energy >= 100;
    if (player.heavy) round.energy = 0;
    const target = targetAt(player.angle, true);
    if (target) player.angle = Math.atan2(target.x - player.x, target.z - player.z);
    player.swing = 0;
    round.cooldown = player.heavy ? 0.55 : 0.39;
    sfx.play(player.heavy ? "charged" : "swing");
    updateHud();
  }

  function impact() {
    const fx = Math.sin(player.angle);
    const fz = Math.cos(player.angle);
    const heavy = player.heavy;
    const chargedBefore = round.energy >= 100;
    const startedBelowQuota = round.smashed < districts[pick].quota;
    const x = player.x + fx * (heavy ? 2.9 : 3.06);
    const z = player.z + fz * (heavy ? 2.9 : 3.06);
    world.burst(x, z, heavy ? 5.5 : 2.05, heavy ? 0x7ff9df : 0xffda69);

    const pending = [];
    if (heavy) {
      for (const b of buildings) {
        if (b.hp > 0 && Math.hypot(b.x - x, b.z - z) <= 5.5) pending.push(b);
      }
    } else {
      const target = targetAt(player.angle);
      if (target) pending.push(target);
    }

    let poppedClock = false;
    let hits = 0;
    let shattered = 0;
    for (let i = 0; i < pending.length; i++) {
      const b = pending[i];
      if (b.hp <= 0) continue;
      hits++;
      b.hp -= i === 0 && !heavy ? 1 : 2;
      if (b.hp > 0) {
        world.emit(b.x, b.z, b.color, 1.8, 7, 0.62);
        showPop("CRACK!", b.x, b.h + 0.65, b.z);
        continue;
      }

      shattered++;
      round.smashed++;
      round.combo = round.comboLeft > 0 ? round.combo + 1 : 1;
      round.longest = Math.max(round.longest, round.combo);
      round.comboLeft = 3.6;
      const clocks = b.type === "clock";
      const points = rewards[b.type] * multiplier();
      round.score += points;
      round.energy = Math.min(100, round.energy + (heavy ? 12 : 23));
      world.breakBuilding(b, heavy);
      showPop("+" + number.format(points), b.x, b.h + 0.55, b.z, clocks);
      if (clocks) {
        poppedClock = true;
        round.time += 3;
        world.burst(b.x, b.z, 5, 0xa2fff0);
        showPop("+3 SEC", b.x, b.h + 1.4, b.z, true);
        for (const other of buildings) {
          if (other.hp > 0 && Math.hypot(other.x - b.x, other.z - b.z) < 4.95) pending.push(other);
        }
      }
    }
    if (hits) {
      shake = Math.max(shake, heavy || poppedClock ? 0.45 : shattered ? 0.25 : 0.12);
      sfx.play(poppedClock ? "clock" : shattered ? "break" : "crack");
    }
    if (!chargedBefore && round.energy >= 100) {
      announce("Mega smash ready!");
    } else if (startedBelowQuota && round.smashed >= districts[pick].quota) {
      announce("District cleared! Keep smashing for a medal upgrade.");
    } else if (heavy && hits > 0) {
      announce("MEGA SMASH");
    }
    if (round.smashed >= buildings.length) finish();
  }

  function showPop(text, x, y, z, special = false) {
    const item = document.createElement("span");
    item.className = special ? "pop special" : "pop";
    item.textContent = text;
    ui.feedback.append(item);
    popups.push({ item, x, y, z, age: 0 });
  }

  function drawPopups(dt) {
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.age += dt;
      if (pop.age >= 0.98) {
        pop.item.remove();
        popups.splice(i, 1);
        continue;
      }
      const p = world.screenPoint(pop.x, pop.y + (reducedMotion ? 0 : pop.age * 1.34), pop.z);
      pop.item.hidden = !p.visible;
      pop.item.style.transform = "translate(" + p.x + "px, " + p.y + "px) translate(-50%, -50%)";
      pop.item.style.opacity = Math.min(1, (0.98 - pop.age) * 3);
    }
  }

  function frame(timestamp) {
    if (stopped) return;
    const elapsed = lastFrame ? (timestamp - lastFrame) / 1000 : 0.016;
    lastFrame = timestamp;
    const dt = clamp(elapsed, 0.001, 0.05);
    if (mode === "playing") {
      round.elapsed += elapsed;
      round.time = Math.max(0, round.time - elapsed);
      round.cooldown = Math.max(0, round.cooldown - dt);
      round.comboLeft = Math.max(0, round.comboLeft - elapsed);
      if (round.comboLeft === 0) round.combo = 0;
      if (round.elapsed >= round.toastUntil) ui.toast.hidden = true;

      move(dt);
      const before = player.swing;
      player.swing = Math.min(smashLength, before + dt);
      const windup = 0.12;
      const landing = 0.18;
      if (player.swing <= windup) {
        player.extension = -0.13 * Math.sin(player.swing / windup * Math.PI / 2);
      } else if (player.swing <= landing) {
        player.extension = -0.13 + 1.13 * ((player.swing - windup) / (landing - windup));
      } else {
        player.extension = ((smashLength - player.swing) / (smashLength - landing)) ** 2;
      }
      if (before < landing && player.swing >= landing) impact();
      if (round.time === 0) finish();
      updateHud();
    }
    settle = Math.max(0, settle - dt);
    if (mode === "playing" || mode === "menu" || (mode === "results" && settle > 0) || dirtyDraw) {
      const step = mode === "paused" ? 0 : dt;
      sceneTime += step;
      shake = Math.max(0, shake - step * 1.8);
      const target = mode === "playing" ? targetAt(player.angle, true) : null;
      world.render(player, sceneTime, step, mode, target, shake);
      dirtyDraw = false;
      if (mode === "playing") drawPopups(dt);
    }
    requestAnimationFrame(frame);
  }

  function aimStick(event) {
    const rect = ui.joystick.getBoundingClientRect();
    const radius = rect.width * 0.32;
    const x = (event.clientX - (rect.left + rect.width / 2)) / radius;
    const y = (event.clientY - (rect.top + rect.height / 2)) / radius;
    const norm = Math.max(1, Math.hypot(x, y));
    stick.x = x / norm;
    stick.y = y / norm;
    ui.stick.style.transform = "translate(" + stick.x * radius + "px, " + stick.y * radius + "px)";
  }

  function clearStick() {
    stick.pointer = null;
    stick.x = 0;
    stick.y = 0;
    ui.stick.style.transform = "";
  }

  ui.joystick.addEventListener("pointerdown", (event) => {
    if (mode !== "playing" || stick.pointer !== null) return;
    event.preventDefault();
    stick.pointer = event.pointerId;
    ui.joystick.setPointerCapture(event.pointerId);
    aimStick(event);
    sfx.wake();
  });
  ui.joystick.addEventListener("pointermove", (event) => {
    if (stick.pointer === event.pointerId) aimStick(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    ui.joystick.addEventListener(type, (event) => {
      if (stick.pointer === event.pointerId) clearStick();
    });
  }

  ui.stage.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stopped = true;
    setScreen("menu");
    showLoadError("The browser lost its 3D display. Reload to restart the city.");
  });
  window.addEventListener("resize", () => {
    world.resize();
    dirtyDraw = true;
  });
  window.addEventListener("blur", resetInputs);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  window.addEventListener("keydown", (event) => {
    if (event.code === "Escape" && (mode === "paused" || mode === "playing")) {
      event.preventDefault();
      if (!event.repeat) {
        if (mode === "playing") pause();
        else resume();
      }
      return;
    }
    if (mode !== "playing") return;
    if (movementKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
    if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      if (!event.repeat) smash();
    }
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));

  ui.start.addEventListener("click", () => start());
  ui.smash.addEventListener("pointerdown", (event) => {
    if (event.button === 0) smash();
  });
  ui.smash.addEventListener("click", (event) => {
    if (event.detail === 0) smash();
  });
  ui.pause.addEventListener("click", pause);
  ui.sound.addEventListener("click", () => {
    save.muted = !save.muted;
    persist();
    syncSound();
    sfx.play("swing");
  });
  ui.next.addEventListener("click", () => {
    if (mode === "paused") resume();
    else if (round.smashed >= districts[pick].quota && pick < districts.length - 1) start(pick + 1);
    else start();
  });
  ui.retry.addEventListener("click", () => start());
  ui["menu-button"].addEventListener("click", () => {
    loadMenu();
    ui.start.focus();
  });
  ui.share.addEventListener("click", async () => {
    const text = "I scored " + number.format(round.score) + " in " + districts[pick].name
      + " and smashed " + round.smashed + " buildings in Bumper Tyrant.";
    const url = new URL("./", location.href).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Bumper Tyrant", text, url });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text + " " + url);
      ui["share-status"].textContent = "Score and game link copied.";
    } catch {
      ui["share-status"].textContent = text + " " + url;
    }
  });

  function syncSound() {
    ui.sound.setAttribute("aria-pressed", String(save.muted));
    ui.sound.setAttribute("aria-label", save.muted ? "Unmute sound" : "Mute sound");
  }

  world.resize();
  loadMenu();
  syncSound();
  ui.start.disabled = false;
  ui.start.textContent = "Start smashing";
  requestAnimationFrame(frame);
}

function makeSound(save) {
  let context;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const cues = {
    start: [["triangle", 330, 440, 0.12, 0.11], ["triangle", 494, 698, 0.17, 0.10, 0.09]],
    swing: [["triangle", 230, 86, 0.17, 0.16], ["sine", 440, 124, 0.17, 0.075, 0.035]],
    charged: [["triangle", 140, 570, 0.3, 0.20], ["sine", 70, 118, 0.23, 0.19, 0.045]],
    crack: [["triangle", 108, 43, 0.13, 0.19], ["square", 212, 84, 0.047, 0.055]],
    break: [["triangle", 112, 40, 0.23, 0.24], ["square", 173, 57, 0.07, 0.055], ["triangle", 461, 278, 0.16, 0.06, 0.065]],
    clock: [["triangle", 88, 39, 0.24, 0.25], ["sine", 652, 840, 0.16, 0.12], ["triangle", 800, 1038, 0.21, 0.095, 0.085]],
    win: [["triangle", 392, 405, 0.15, 0.12], ["triangle", 494, 515, 0.16, 0.12, 0.1], ["sine", 659, 659, 0.26, 0.12, 0.21]],
    end: [["triangle", 294, 221, 0.18, 0.08], ["sine", 196, 164, 0.22, 0.09, 0.14]]
  };

  function wake() {
    if (save.muted || !Audio) return;
    try {
      context ??= new Audio();
      if (context.state === "suspended" || context.state === "interrupted") context.resume().catch(() => {});
    } catch {
      // Sound is optional on browsers that block audio.
    }
  }

  function play(cue) {
    if (save.muted) return;
    wake();
    if (!context) return;
    const variation = 0.92 + Math.random() * 0.16;
    for (const [shape, from, to, duration, level, delay = 0] of cues[cue]) {
      const time = context.currentTime + delay;
      const node = context.createOscillator();
      const envelope = context.createGain();
      node.type = shape;
      node.frequency.setValueAtTime(from * variation, time);
      node.frequency.exponentialRampToValueAtTime(to * variation, time + duration);
      envelope.gain.setValueAtTime(0.001, time);
      envelope.gain.exponentialRampToValueAtTime(level, time + 0.009);
      envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
      node.connect(envelope);
      envelope.connect(context.destination);
      node.start(time);
      node.stop(time + duration + 0.01);
    }
  }
  return { play, wake };
}
