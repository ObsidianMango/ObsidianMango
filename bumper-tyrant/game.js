const ids = [
  "app", "stage", "menu", "districts", "start", "load-error", "hud", "score", "time", "goal", "goal-label",
  "district-name", "combo", "sound", "pause", "feedback", "toast", "controls", "joystick",
  "stick", "smash", "smash-label", "smash-hint", "overlay", "overlay-kicker", "overlay-title",
  "overlay-summary", "results", "final-score", "best-score", "best-combo", "next", "retry",
  "share", "menu-button", "share-status", "arcade", "free", "finish-free", "tips", "pointer", "map"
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
    const engine = await import("./world.js?v=2");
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
  const ducks = world.ducks;
  let free = false;
  let destination = null;
  let pressId = null;
  let pendingSmash = 0;
  const pad = { x: 0, y: 0, held: false, connected: false, prev: [], available: !!navigator.getGamepads };
  const map = ui.map.getContext("2d");
  const mapScale = 2.36;
  let mapTime = -1;
  const smashLength = 0.38;
  const rewards = { house: 100, tower: 150, clock: 180, landmark: 250 };
  const sfx = makeSound(save);
  let round;
  let buildings;
  let targets = [];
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
      charged: false, lock: null,
      x: 0, z: 1.48, vx: 0, vz: 0, speed: 0, walk: 0, angle: menu ? 0.6 : startAngle,
      visualAngle: menu ? 0.6 : startAngle, extension: 0, heavy: false, swing: smashLength
    });
  }

  function resetInputs() {
    keys.clear();
    pad.x = pad.y = 0;
    pad.held = false;
    destination = null;
    pressId = null;
    pendingSmash = 0;
    ui.pointer.hidden = true;
    if (stick.pointer !== null && ui.joystick.hasPointerCapture(stick.pointer)) {
      ui.joystick.releasePointerCapture(stick.pointer);
    }
    clearStick();
  }

  function setScreen(screen) {
    mode = screen;
    lastFrame = 0;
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
      item.disabled = !free && index > save.unlock;
      const name = document.createElement("strong");
      const note = document.createElement("small");
      name.textContent = district.name;
      const medal = save.records[index]?.medal;
      if (free) {
        const best = save.records[index]?.freeScore;
        note.textContent = best ? "Best " + number.format(best) : "Untimed";
      } else {
        note.textContent = item.disabled ? "Locked" : medal ? medal + " medal" : district.quota + " to clear";
      }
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
    buildings = world.load(districts[pick], true);
    drawDistricts();
    ui.arcade.setAttribute("aria-pressed", String(!free));
    ui.free.setAttribute("aria-pressed", String(free));
    world.fitMenu();
  }

  ui.free.addEventListener("click", () => {
    if (free) return;
    free = true;
    loadMenu();
  });
  ui.arcade.addEventListener("click", () => {
    if (!free) return;
    free = false;
    loadMenu(Math.min(save.unlock, pick));
  });
  document.fonts.ready.then(world.fitMenu);

  function start(index = pick) {
    if (stopped || (!free && index > save.unlock)) return;
    pick = index;
    const district = districts[pick];
    round = {
      time: district.deadline, elapsed: 0, smashed: 0, score: 0, energy: 0,
      combo: 0, longest: 0, comboLeft: 0, cooldown: 0, toastUntil: 0, finished: false, duckHits: 0
    };
    buildings = world.load(district);
    targets = buildings.concat(ducks);
    shake = 0;
    setPlayer(false);
    resetInputs();
    ui.feedback.replaceChildren();
    popups.length = 0;
    ui["district-name"].textContent = district.name;
    ui.time.previousElementSibling.textContent = free ? "Mode" : "Time";
    hudValues = "";
    mapTime = -1;
    ui["smash-hint"].textContent = smashHint();
    ui.toast.hidden = true;
    document.activeElement?.blur();
    setScreen("playing");
    updateHud();
    announce(free ? "No timer. Tap a duck to launch it!" : "Smash " + district.quota + " buildings. Tap a duck to launch it!", 3);
    sfx.play("start");
  }

  function pause() {
    if (mode !== "playing") return;
    setScreen("paused");
    ui["overlay-kicker"].textContent = districts[pick].name;
    ui["overlay-title"].textContent = "Paused";
    ui["overlay-summary"].textContent = free ? "Free play · " + round.smashed + " smashed" : Math.ceil(round.time) + " seconds left";
    ui["finish-free"].hidden = !free;
    ui.tips.hidden = false;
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
    const clear = round.smashed >= (free ? buildings.length : district.quota);
    const old = save.records[pick] ?? {};
    const scoreKey = free ? "freeScore" : "score";
    const best = Math.max(Number(old[scoreKey]) || 0, round.score);
    const medal = round.smashed >= district.gold ? "Gold" : round.smashed >= district.silver ? "Silver" : clear ? "Bronze" : "";
    const record = { ...old, [scoreKey]: best };
    if (!free) {
      const medals = ["", "Bronze", "Silver", "Gold"];
      record.medal = medals[Math.max(0, medals.indexOf(old.medal), medals.indexOf(medal))];
    }
    save.records[pick] = record;
    const hasNext = !free && clear && pick < districts.length - 1;
    const unlocked = hasNext && save.unlock < pick + 1;
    if (unlocked) save.unlock = pick + 1;
    persist();

    setScreen("results");
    settle = 2.2;
    ui.tips.hidden = true;
    ui["finish-free"].hidden = true;
    ui["overlay-kicker"].textContent = district.name;
    if (free) {
      ui["overlay-title"].textContent = clear ? "City cleared!" : "Free play";
      ui["overlay-summary"].textContent = round.smashed + " buildings smashed · " + round.duckHits + " by duck";
    } else {
      ui["overlay-title"].textContent = clear ? medal + " medal!" : "Time’s up";
      ui["overlay-summary"].textContent = clear
        ? round.smashed + " buildings smashed." + (unlocked ? " Next district unlocked." : "")
        : "You smashed " + round.smashed + " of the " + district.quota + " buildings required.";
    }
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
    const seconds = free ? "Free" : Math.ceil(round.time);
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
    player.charged = ready;
    ui.score.textContent = number.format(round.score);
    ui.time.textContent = seconds;
    ui.time.parentElement.classList.toggle("low", !free && seconds <= 10);
    ui["goal-label"].textContent = gold ? "Gold" : silver ? "To gold" : clear ? "To silver" : "To clear";
    ui.goal.textContent = gold ? String(round.smashed) : round.smashed + " / " + target;
    if (free) {
      ui["goal-label"].textContent = "Smashed";
      ui.goal.textContent = round.smashed + " / " + buildings.length;
    }
    ui.goal.parentElement.classList.toggle("complete", free ? round.smashed === buildings.length : clear);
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

  function distanceTo(target) {
    return Math.hypot(target.x - player.x, target.z - player.z);
  }

  function aimAt(target) {
    return Math.atan2(target.x - player.x, target.z - player.z);
  }

  // Clear the nearest obstruction on the way to a tapped target.
  function onRoute() {
    const angle = aimAt(destination);
    const dx = Math.sin(angle), dz = Math.cos(angle);
    let closest = destination;
    let distance = distanceTo(closest);
    for (const b of buildings) {
      if (b.hp <= 0 || b === destination) continue;
      const x = b.x - player.x, z = b.z - player.z;
      const ahead = x * dx + z * dz;
      if (ahead <= 0 || ahead >= distance) continue;
      const side = Math.abs(x * dz - z * dx);
      if (side < 0.53 + (Math.abs(dz) * b.w + Math.abs(dx) * b.d) / 2) {
        closest = b;
        distance = ahead;
      }
    }
    return closest;
  }

  function move(dt) {
    let sx = stick.x + pad.x + Number(pressed("ArrowRight", "KeyD")) - Number(pressed("ArrowLeft", "KeyA"));
    let sy = stick.y + pad.y + Number(pressed("ArrowDown", "KeyS")) - Number(pressed("ArrowUp", "KeyW"));
    if (Math.hypot(sx, sy) > 0.12 || destination?.hp <= 0 || destination?.fly > 0) destination = null;
    if (destination) {
      const next = onRoute();
      const dist = distanceTo(next);
      const angle = aimAt(next);
      if (dist < 4.45) {
        if (round.cooldown <= 0) smash(next);
      } else {
        sx = Math.sin(angle) * screenRight[0] + Math.cos(angle) * screenRight[1];
        sy = Math.sin(angle) * screenDown[0] + Math.cos(angle) * screenDown[1];
      }
    }
    const norm = Math.max(1, Math.hypot(sx, sy));
    sx /= norm;
    sy /= norm;
    const dx = screenRight[0] * sx + screenDown[0] * sy;
    const dz = screenRight[1] * sx + screenDown[1] * sy;
    const swinging = player.swing < smashLength;

    if (!swinging && Math.hypot(dx, dz) > 0.08) player.angle = Math.atan2(dx, dz);
    const smoothing = 1 - Math.exp(-14 * dt);
    const topSpeed = swinging ? 6.4 : 11.8;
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
    for (const b of targets) {
      if (b.hp <= 0 || b.fly > 0) continue;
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

  function smash(target = targetAt(player.angle, true)) {
    if (mode !== "playing" || round.cooldown > 0) return;
    player.heavy = round.energy >= 100;
    if (player.heavy) round.energy = 0;
    player.lock = target;
    if (target) player.angle = aimAt(target);
    player.swing = 0;
    pendingSmash = 0;
    round.cooldown = player.heavy ? 0.55 : 0.39;
    sfx.play(player.heavy ? "charged" : "swing");
    updateHud();
  }

  function requestSmash() {
    destination = null;
    if (round.cooldown <= 0) smash();
    else pendingSmash = 0.2;
  }

  function launch(duck, heavy) {
    let angle = player.angle;
    let best = Infinity;
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      const x = b.x - duck.x, z = b.z - duck.z;
      const distance = Math.hypot(x, z);
      const alignment = (x * Math.sin(player.angle) + z * Math.cos(player.angle)) / distance;
      if (alignment < 0.67) continue;
      const cost = distance + (1 - alignment) * 15;
      if (cost < best) {
        best = cost;
        angle = Math.atan2(x, z);
      }
    }
    duck.yaw = angle;
    duck.fly = heavy ? 2.6 : 1.8;
    duck.speed = heavy ? 22 : 17;
    duck.power = heavy ? 1.35 : 0.87;
    if (destination === duck) destination = null;
    showPop("QUACK!", duck.x, 2.26, duck.z, true);
    sfx.play("quack");
    shake = 0.16;
  }

  function rollDucks(dt) {
    for (const duck of ducks) {
      if (duck.fly <= 0) continue;
      duck.fly = Math.max(0, duck.fly - dt);
      const travel = duck.speed * dt * Math.min(1, duck.fly * 2.1);
      duck.x += Math.sin(duck.yaw) * travel;
      duck.z += Math.cos(duck.yaw) * travel;
      if (Math.abs(duck.x) > cityLimit) duck.yaw *= -1;
      if (Math.abs(duck.z) > cityLimit) duck.yaw = Math.PI - duck.yaw;
      duck.x = clamp(duck.x, -cityLimit, cityLimit);
      duck.z = clamp(duck.z, -cityLimit, cityLimit);
      const touched = buildings.filter(b => b.hp > 0 && Math.abs(b.x - duck.x) < b.w * 0.5 + duck.power
        && Math.abs(b.z - duck.z) < b.d * 0.5 + duck.power);
      if (touched.length) {
        world.burst(duck.x, duck.z, 2.4, 0xffe544);
        demolish(touched, true, duck);
      }
    }
  }

  function impact() {
    const heavy = player.heavy;
    const target = player.lock ?? targetAt(player.angle);
    const x = player.x + Math.sin(player.angle) * 3.06;
    const z = player.z + Math.cos(player.angle) * 3.06;
    world.burst(x, z, heavy ? 5.5 : 2.05, heavy ? 0x7ff9df : 0xffda69);
    if (target?.type === "duck") launch(target, heavy);
    if (heavy) {
      const pending = buildings.filter(b => b.hp > 0 && Math.hypot(b.x - x, b.z - z) <= 5.5);
      demolish(pending, true);
    } else if (target && target.type !== "duck") {
      demolish([target], false);
    }
  }

  function demolish(pending, heavy, duck = null) {
    const chargedBefore = round.energy >= 100;
    const startedBelowQuota = round.smashed < districts[pick].quota;
    let poppedClock = false;
    let hits = 0;
    let shattered = 0;
    for (let i = 0; i < pending.length; i++) {
      const b = pending[i];
      if (b.hp <= 0) continue;
      hits++;
      b.hp -= i === 0 && !heavy ? 1 : 2;
      if (b.hp > 0) {
        world.crack(b);
        showPop("CRACK!", b.x, b.h + 0.65, b.z);
        continue;
      }

      shattered++;
      round.smashed++;
      if (duck) round.duckHits++;
      round.combo = round.comboLeft > 0 ? round.combo + 1 : 1;
      round.longest = Math.max(round.longest, round.combo);
      round.comboLeft = 3.6;
      const clocks = b.type === "clock";
      const points = rewards[b.type] * multiplier() * (duck ? 2 : 1);
      round.score += points;
      round.energy = Math.min(100, round.energy + (heavy ? 12 : 23));
      world.breakBuilding(b, heavy, duck ? duck.yaw : player.angle);
      showPop("+" + number.format(points), b.x, b.h + 0.55, b.z, clocks);
      if (clocks) {
        poppedClock = true;
        if (!free) round.time += 3;
        world.burst(b.x, b.z, 5, 0xa2fff0);
        showPop(free ? "BOOM!" : "+3 SEC", b.x, b.h + 1.4, b.z, true);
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
    } else if (!free && startedBelowQuota && round.smashed >= districts[pick].quota) {
      announce("District cleared! Keep smashing for a medal upgrade.");
    } else if (duck && hits > 0) {
      announce("Duck strike · Double points", 1.1);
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

  function drawMap() {
    if (round.elapsed - mapTime < 0.07) return;
    mapTime = round.elapsed;
    map.clearRect(0, 0, 240, 240);
    map.save();
    map.translate(120, 120);
    map.rotate(Math.atan2(screenDown[0], screenDown[1]));
    map.scale(mapScale, mapScale);
    map.fillStyle = "#234567";
    map.fillRect(-33, -33, 66, 66);
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      map.fillStyle = b.type === "clock" ? "#68ffe7" : b.type === "landmark" ? "#ff80ad" : "#f9f2d2";
      const size = b.type === "clock" ? 3.6 : 2.6;
      map.fillRect(b.x - size / 2, b.z - size / 2, size, size);
    }
    if (destination) {
      map.beginPath();
      map.arc(destination.x, destination.z, 3.5, 0, Math.PI * 2);
      map.strokeStyle = "#ff604d";
      map.lineWidth = 2;
      map.stroke();
    }
    map.translate(player.x, player.z);
    map.rotate(-player.angle);
    map.beginPath();
    map.moveTo(0, 6);
    map.lineTo(-4, -4);
    map.lineTo(0, -2);
    map.lineTo(4, -4);
    map.closePath();
    map.lineWidth = 2.7;
    map.strokeStyle = "#081832";
    map.stroke();
    map.fillStyle = "#ffb522";
    map.fill();
    map.restore();
  }

  ui.map.addEventListener("pointerdown", event => {
    if (mode !== "playing" || event.button !== 0) return;
    const rect = ui.map.getBoundingClientRect();
    const dx = ((event.clientX - rect.left) / rect.width - 0.5) * 240 / mapScale;
    const dy = ((event.clientY - rect.top) / rect.height - 0.5) * 240 / mapScale;
    const x = dx * screenRight[0] + dy * screenDown[0];
    const z = dx * screenRight[1] + dy * screenDown[1];
    let nearest = Infinity;
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      const distance = Math.hypot(b.x - x, b.z - z);
      if (distance < nearest) {
        nearest = distance;
        destination = b;
      }
    }
    pendingSmash = 0;
    sfx.wake();
  });

  function smashHint() {
    if (pad.connected) return "A / RT";
    return touchInput.matches ? "HOLD" : "SPACE";
  }

  function checkPad() {
    if (!pad.available || document.hidden) return;
    let device;
    try {
      device = Array.from(navigator.getGamepads()).find(p => p?.mapping === "standard");
    } catch {
      pad.available = false;
    }
    if (pad.connected !== !!device) {
      pad.connected = !!device;
      pad.prev = [];
      pad.held = false;
      pad.x = pad.y = 0;
      ui["smash-hint"].textContent = smashHint();
      ui.app.classList.toggle("has-pad", pad.connected);
    }
    if (!device) return;
    const down = device.buttons.map(b => b.pressed || b.value > 0.45);
    const tapped = i => down[i] && !pad.prev[i];
    if (mode === "playing") {
      const deadzone = v => Math.abs(v) < 0.18 ? 0 : v;
      pad.x = deadzone(device.axes[0] || 0) + Number(down[15]) - Number(down[14]);
      pad.y = deadzone(device.axes[1] || 0) + Number(down[13]) - Number(down[12]);
      pad.held = down[0] || down[7];
      if (tapped(9)) pause();
      else if (tapped(0) || tapped(7)) requestSmash();
    } else if (mode === "menu" && !stopped) {
      if (tapped(12) || tapped(13)) (free ? ui.arcade : ui.free).click();
      if (tapped(14) || tapped(15)) {
        const count = free ? districts.length : save.unlock + 1;
        loadMenu((pick + (tapped(15) ? 1 : -1) + count) % count);
      }
      if (tapped(0) || tapped(9)) start();
    } else if (tapped(1)) {
      ui["menu-button"].click();
    } else if (tapped(0) || tapped(9)) {
      ui.next.click();
    }
    pad.prev = down;
  }

  function frame(timestamp) {
    if (stopped) return;
    checkPad();
    const elapsed = lastFrame ? Math.max(0, (timestamp - lastFrame) / 1000) : 0.016;
    lastFrame = timestamp;
    const dt = clamp(elapsed, 0.001, 0.05);
    if (mode === "playing") {
      round.elapsed += elapsed;
      if (!free) round.time = Math.max(0, round.time - elapsed);
      round.cooldown = Math.max(0, round.cooldown - dt);
      round.comboLeft = Math.max(0, round.comboLeft - elapsed);
      if (round.comboLeft === 0) round.combo = 0;
      if (round.elapsed >= round.toastUntil) ui.toast.hidden = true;

      move(dt);
      pendingSmash = Math.max(0, pendingSmash - dt);
      if ((pendingSmash > 0 || pressId !== null || keys.has("Space") || pad.held) && round.cooldown <= 0) smash();
      rollDucks(dt);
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
      if (!free && round.time === 0) finish();
      updateHud();
    }
    settle = Math.max(0, settle - dt);
    if (mode === "playing" || mode === "menu" || (mode === "results" && settle > 0) || dirtyDraw) {
      const step = mode === "paused" ? 0 : dt;
      sceneTime += step;
      shake = Math.max(0, shake - step * 1.8);
      const target = mode === "playing" ? destination || targetAt(player.angle, true) : null;
      world.render(player, sceneTime, step, mode, target, shake);
      dirtyDraw = false;
      if (mode === "playing") {
        drawMap();
        drawPopups(dt);
        ui.pointer.hidden = !target;
        if (target) {
          const p = world.screenPoint(target.x, target.h + 0.85, target.z);
          const y = p.y - (reducedMotion ? 0 : 4 * Math.sin(sceneTime * 6));
          ui.pointer.hidden = !p.visible || y < 24;
          ui.pointer.classList.toggle("duck", target.type === "duck");
          ui.pointer.classList.toggle("locked", !!destination);
          ui.pointer.style.transform = "translate(" + p.x + "px, " + y + "px) translate(-50%, -100%)";
        }
        if (!ui.combo.hidden) ui.combo.style.setProperty("--leftover", (round.comboLeft / 3.6 * 100) + "%");
      }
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
      if (!event.repeat) {
        keys.add("Space");
        requestSmash();
      }
    }
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));

  ui.start.addEventListener("click", () => start());
  ui.smash.addEventListener("pointerdown", (event) => {
    if (mode !== "playing" || event.button !== 0 || pressId !== null) return;
    event.preventDefault();
    pressId = event.pointerId;
    ui.smash.setPointerCapture(pressId);
    requestSmash();
  });
  ui.smash.addEventListener("click", (event) => {
    if (event.detail === 0 && mode === "playing") requestSmash();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    ui.smash.addEventListener(type, event => {
      if (event.pointerId === pressId) pressId = null;
    });
  }
  ui.stage.addEventListener("pointerdown", event => {
    if (mode !== "playing" || event.button !== 0) return;
    const target = world.pickTarget(event.clientX, event.clientY);
    if (!target) return;
    destination = target;
    pendingSmash = 0;
    sfx.wake();
  });
  ui.pause.addEventListener("click", pause);
  ui["finish-free"].addEventListener("click", finish);
  ui.sound.addEventListener("click", () => {
    ui.sound.blur();
    save.muted = !save.muted;
    persist();
    syncSound();
    sfx.play("swing");
  });
  ui.next.addEventListener("click", () => {
    if (mode === "paused") resume();
    else if (!free && round.smashed >= districts[pick].quota && pick < districts.length - 1) start(pick + 1);
    else start();
  });
  ui.retry.addEventListener("click", () => start());
  ui["menu-button"].addEventListener("click", () => {
    loadMenu();
    ui.start.focus();
  });
  ui.share.addEventListener("click", async () => {
    const text = "I scored " + number.format(round.score) + " in " + districts[pick].name + (free ? " free play" : "")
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
  let crunch;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const cues = {
    start: [["triangle", 330, 440, 0.12, 0.11], ["triangle", 494, 698, 0.17, 0.10, 0.09]],
    swing: [["triangle", 230, 86, 0.17, 0.16], ["sine", 440, 124, 0.17, 0.075, 0.035]],
    quack: [["sawtooth", 405, 245, 0.116, 0.066], ["sawtooth", 346, 194, 0.18, 0.068, 0.12], ["triangle", 844, 443, 0.29, 0.047]],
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

  function clatter(level) {
    if (!crunch) {
      crunch = context.createBuffer(1, Math.ceil(context.sampleRate * 0.42), context.sampleRate);
      const channel = crunch.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    const when = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = crunch;
    source.playbackRate.value = 0.84 + Math.random() * 0.28;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(3200 + 2600 * Math.random(), when);
    filter.frequency.exponentialRampToValueAtTime(170, when + 0.25);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.36);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(when);
  }

  function play(cue) {
    if (save.muted) return;
    wake();
    if (!context) return;
    if (cue === "break" || cue === "clock") clatter(0.165);
    if (cue === "crack") clatter(0.085);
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
