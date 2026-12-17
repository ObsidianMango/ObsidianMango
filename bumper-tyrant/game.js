import { dens, denLimit, patrol } from "./cabal.js?v=4";
import { beginFight, breakMirror, fightHint, struckBoss, tickFight, vulnerable, waypoint, floodHalf, laneWidth } from "./bosses.js?v=4";
const ids = [
  "app", "stage", "menu", "districts", "start", "load-error", "hud", "score", "time", "goal", "goal-label",
  "district-name", "combo", "sound", "pause", "feedback", "toast", "controls", "joystick",
  "stick", "smash", "smash-label", "smash-hint", "overlay", "overlay-kicker", "overlay-title",
  "overlay-summary", "results", "final-score", "best-score", "best-combo", "next", "retry",
  "share", "menu-button", "share-status", "arcade", "free", "finish-free", "tips", "pointer", "map", "hunt",
  "mission", "hunt-tips", "hunt-tactic", "tactic", "drop", "banner"
];
const ui = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
const saveKey = "bumper-tyrant-v1";
const number = new Intl.NumberFormat("en-US");
const clamp = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
const angleDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clock = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touchInput = matchMedia("(any-pointer: coarse)");
const movementKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

main();

async function main() {
  try {
    const engine = await import("./world.js?v=8");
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
  const previousGlove = { x: 0, y: 0, z: 0, bodyX: 0, bodyZ: 0, valid: false };
  const gloveRadius = 0.68;
  const ducks = world.ducks;
  let hunt = true;
  let free = false;
  const rats = world.rats;
  const modes = [ui.hunt, ui.arcade, ui.free];
  let destination = null;
  let pressId = null;
  let sweepId = null;
  let pendingSmash = 0;
  const pad = { x: 0, y: 0, held: false, sweep: false, connected: false, prev: [], available: !!navigator.getGamepads };
  const map = ui.map.getContext("2d");
  let mapScale = 2.36;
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
      visualAngle: menu ? 0.6 : startAngle, extension: 0, heavy: false, swing: smashLength,
      whipSide: 1, whipArc: 0, hitId: 0, turnFlex: 0
    });
  }

  function releaseSweep() {
    const id = sweepId;
    sweepId = null;
    if (id !== null && ui.mission.hasPointerCapture(id)) ui.mission.releasePointerCapture(id);
  }

  function resetInputs() {
    keys.clear();
    pad.x = pad.y = 0;
    pad.held = false;
    pad.sweep = false;
    previousGlove.valid = false;
    destination = null;
    pressId = null;
    releaseSweep();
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
    ui.mission.hidden = !hunt || !playing;
    ui.tactic.hidden = !hunt || !playing;
    ui["district-name"].hidden = hunt && !(round?.underground && ui.combo.hidden);
    ui.drop.hidden = !playing || !round?.transition || round.won;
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
      if (hunt) {
        const prize = save.records[index]?.huntMedal;
        note.textContent = item.disabled ? "Locked" : prize ? prize + " medal" : dens[index].boss;
      } else if (free) {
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
    buildings = world.load(districts[pick], true, hunt);
    ui.app.classList.toggle("hunt", hunt);
    ui.banner.textContent = hunt ? "Vs. the Rat Cabal" : "Baron Bonk in";
    ui.start.textContent = hunt ? "Hunt the cabal" : "Start smashing";
    ui.menu.querySelector(".touch-note").textContent = hunt
      ? "Smash a district to uncover its sewer." : "Tap a building or steer and hold Smash";
    ui.menu.querySelector(".keys-note").textContent = hunt
      ? "WASD to move · Space to smash · E for purple action" : "WASD + Space or click a target";
    ui.menu.querySelector(".pad-note").textContent = hunt
      ? "A to play · X for purple action · RT to smash" : "D-pad to choose · A to play · A or RT to smash";
    ui.hunt.setAttribute("aria-pressed", String(hunt));
    drawDistricts();
    ui.arcade.setAttribute("aria-pressed", String(!free && !hunt));
    ui.free.setAttribute("aria-pressed", String(free));
    world.fitMenu();
  }

  for (const button of modes) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      free = button === ui.free;
      hunt = button === ui.hunt;
      loadMenu(free ? pick : Math.min(save.unlock, pick));
    });
  }
  document.fonts.ready.then(world.fitMenu);

  function start(index = pick) {
    if (stopped || (!free && index > save.unlock)) return;
    pick = index;
    const district = districts[pick];
    round = {
      underground: false, transition: 0, won: false, vats: 0, guards: 0, fight: null,
      hatch: null, burialSite: null, checkpoint: null,
      time: hunt ? dens[pick].time : district.deadline, elapsed: 0, smashed: 0, score: 0, energy: 0,
      combo: 0, longest: 0, comboLeft: 0, cooldown: 0, toastUntil: 0, finished: false, duckHits: 0
    };
    buildings = world.load(district, false, hunt);
    round.surfaceTotal = buildings.length;
    if (hunt) {
      const lots = buildings.filter(b => b.type === "house" && Math.hypot(b.x, b.z) < 20);
      const site = lots[Math.floor(Math.random() * lots.length)] ?? buildings[0];
      round.burialSite = { x: site.x, z: site.z };
    }
    mapScale = 2.36;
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
    if (!hunt) announce(free ? "No timer. Tap a duck to launch it!" : "Smash " + district.quota + " buildings. Tap a duck to launch it!", 3);
    sfx.play("start");
  }

  function pause() {
    if (mode !== "playing") return;
    setScreen("paused");
    ui["overlay-kicker"].textContent = round.underground ? dens[pick].name : districts[pick].name;
    ui["overlay-title"].textContent = "Paused";
    ui["overlay-summary"].textContent = free ? "Free play · " + round.smashed + " smashed"
      : hunt && !round.underground ? round.smashed + " / " + round.surfaceTotal + " buildings smashed"
      : Math.ceil(round.time) + " seconds left";
    ui["finish-free"].hidden = !free;
    ui.tips.hidden = hunt;
    ui["hunt-tips"].hidden = !hunt;
    ui["hunt-tactic"].textContent = round.underground ? dens[pick].tactic
      : round.hatch ? "The hatch is open. Tap it or use Enter sewer to go down."
      : "Clear every building to uncover the hatch. The timer starts when you enter the sewer.";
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
    hudValues = "";
    updateHud();
    if (round.toastUntil > round.elapsed) ui.toast.hidden = false;
  }

  function finish() {
    if (round.finished) return;
    round.finished = true;
    const district = districts[pick];
    const clear = hunt ? round.won : round.smashed >= (free ? buildings.length : district.quota);
    round.hasNext = !free && clear && pick < districts.length - 1;
    const old = save.records[pick] ?? {};
    const scoreKey = hunt ? "huntScore" : free ? "freeScore" : "score";
    const best = Math.max(Number(old[scoreKey]) || 0, round.score);
    let medal = "";
    if (clear && hunt) {
      medal = round.guards === dens[pick].guards ? "Gold" : round.guards > 0 ? "Silver" : "Bronze";
    } else if (clear) {
      medal = round.smashed >= district.gold ? "Gold" : round.smashed >= district.silver ? "Silver" : "Bronze";
    }
    const record = { ...old, [scoreKey]: best };
    if (!free) {
      const medals = ["", "Bronze", "Silver", "Gold"];
      const medalKey = hunt ? "huntMedal" : "medal";
      record[medalKey] = medals[Math.max(0, medals.indexOf(old[medalKey]), medals.indexOf(medal))];
    }
    save.records[pick] = record;
    const hasNext = round.hasNext;
    const unlocked = hasNext && save.unlock < pick + 1;
    if (unlocked) save.unlock = pick + 1;
    persist();

    setScreen("results");
    settle = 2.2;
    ui.tips.hidden = true;
    ui["hunt-tips"].hidden = true;
    ui["finish-free"].hidden = true;
    ui["overlay-kicker"].textContent = district.name;
    if (hunt) {
      ui["overlay-kicker"].textContent = dens[pick].name;
      ui["overlay-title"].textContent = clear ? (hasNext ? "Den busted!" : "Cabal crushed!") : "Time’s up";
      const tally = round.guards + " / " + dens[pick].guards + " guards";
      ui["overlay-summary"].textContent = clear
        ? dens[pick].boss + " defeated in " + clock(Math.ceil(round.elapsed)) + " · " + tally + " · " + medal + " medal"
        : dens[pick].boss + " escaped. " + (round.fight
          ? round.fight.boss.hp + " boss HP left." : round.vats + " / " + dens[pick].vats + " vats smashed.");
    } else if (free) {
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
    ui["best-combo"].textContent = round.longest + (round.longest === 1 ? " hit" : " hits");
    ui.results.hidden = false;
    ui.retry.hidden = !hasNext;
    ui.share.hidden = false;
    ui.next.textContent = hasNext ? "Next district" : !clear && round.checkpoint ? "Retry sewer" : "Play again";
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
    const fight = round.fight;
    const surface = hunt && !round.underground;
    const values = [pick, round.vats, round.underground, round.transition > 0, fight?.phase, fight?.passed,
      rats[0]?.hp, round.guards, round.score, seconds, round.smashed, round.combo, round.energy, swinging].join("/");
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
    ui.time.textContent = surface ? "—" : hunt ? clock(seconds) : seconds;
    ui.time.parentElement.classList.toggle("low", !free && !surface && seconds <= 10);
    ui["goal-label"].textContent = gold ? "Gold" : silver ? "To gold" : clear ? "To silver" : "To clear";
    ui.goal.textContent = gold ? String(round.smashed) : round.smashed + " / " + target;
    if (free) {
      ui["goal-label"].textContent = "Smashed";
      ui.goal.textContent = round.smashed + " / " + buildings.length;
    }
    ui.goal.parentElement.classList.toggle("complete", free ? round.smashed === buildings.length : clear);
    if (hunt) {
      const den = dens[pick];
      ui["goal-label"].textContent = surface ? "Surface" : fight ? "Boss HP" : "Vats";
      ui.goal.textContent = surface ? round.smashed + " / " + round.surfaceTotal
        : fight ? fight.boss.hp + " / " + den.hp : round.vats + " / " + den.vats;
      ui.goal.parentElement.classList.toggle("complete", surface ? !!round.hatch : round.won);
      const action = surface ? round.hatch ? "Enter sewer" : "Sweep buildings" : !fight ? "Target cheese vat"
        : fight.phase === "open" ? "Bonk " + den.boss.split(" ")[1] : fight.escape ? (pick === 0 ? "Dodge!" : "Run to dry floor") : "";
      ui.mission.hidden = !action || !!round.transition;
      if (action) ui.mission.textContent = action;
      const hint = round.won ? den.boss + " defeated!" : fight ? fightHint(fight) : !surface
        ? "Smash the vats to start the fight." : round.hatch
        ? "Hatch uncovered! Step onto it to descend." : district.landmark === "gear"
        ? "Follow the bridges between the piers." : "Turn sharply to swing the glove into buildings.";
      if (ui.tactic.textContent !== hint) ui.tactic.textContent = hint;
      ui.tactic.dataset.phase = fight?.phase ?? (surface && round.hatch ? "open" : "search");
    }
    ui.combo.hidden = round.combo < 2 || round.comboLeft <= 0;
    ui.combo.textContent = round.combo + " chain · ×" + multiplier();
    if (hunt) {
      ui["district-name"].hidden = !round.underground || !ui.combo.hidden;
      ui["district-name"].textContent = "Guards " + round.guards + " / " + dens[pick].guards;
    }
    ui.smash.style.setProperty("--fill", Math.floor(round.energy) + "%");
    ui.smash.classList.toggle("ready", ready);
    ui.smash.classList.toggle("swing", swinging);
    ui["smash-label"].textContent = ready ? "MEGA" : "SMASH";
    ui.smash.setAttribute("aria-label", ready ? "Mega smash ready" : "Smash");
  }

  function chainHit() {
    round.combo = round.comboLeft > 0 ? round.combo + 1 : 1;
    round.longest = Math.max(round.longest, round.combo);
    round.comboLeft = 3.6;
    return multiplier();
  }

  function multiplier() {
    return Math.min(5, 1 + Math.floor((Math.max(1, round.combo) - 1) / 3));
  }

  function blocked(x, z) {
    if (!world.walkable(x, z)) return true;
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
    const turn = world.groundRoute(player, destination);
    const goal = turn ? { ...turn, type: "route" } : destination;
    const angle = aimAt(goal);
    const dx = Math.sin(angle), dz = Math.cos(angle);
    let closest = goal;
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
    const steering = Math.hypot(sx, sy) > 0.12;
    if (steering) {
      destination = null;
      releaseSweep();
    } else if (destination?.hp <= 0 || destination?.fly > 0) destination = null;
    const sweeping = sweepId !== null || keys.has("KeyE") || pad.sweep;
    if (sweeping && hunt && !round.underground && !round.hatch && !destination && Math.hypot(sx, sy) <= 0.12) {
      destination = objective();
    }
    if (destination) {
      const next = onRoute();
      const dist = distanceTo(next);
      const angle = aimAt(next);
      const routing = next.type === "route";
      const ground = routing || next.type === "waypoint" || next.type === "hatch";
      if (dist < (next.type === "hatch" ? 1.1 : routing ? 0.12 : ground ? 0.47 : 4.45)) {
        if (next.type === "hatch") descend();
        else if (ground) {
          if (!routing) destination = null;
        }
        else if (round.cooldown <= 0) smash(next);
      } else {
        const pace = ground ? clamp(dist * 0.55, routing ? 0.22 : 0, 1) : 1;
        sx = pace * (Math.sin(angle) * screenRight[0] + Math.cos(angle) * screenRight[1]);
        sy = pace * (Math.sin(angle) * screenDown[0] + Math.cos(angle) * screenDown[1]);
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
    const limit = round.underground ? denLimit : cityLimit;
    const x = clamp(player.x + player.vx * dt, -limit, limit);
    const z = clamp(player.z + player.vz * dt, -limit, limit);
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
    const rotation = angleDelta(player.angle - player.visualAngle);
    player.visualAngle += rotation * (1 - Math.exp(-24 * dt));
    player.turnFlex = Math.max(0, player.turnFlex - 2.85 * dt);
    if (steering && !swinging && !round.underground && Math.abs(rotation) > 0.40) {
      const force = Math.min(1, (Math.abs(rotation) - 0.28) / 1.18);
      player.turnFlex = Math.max(player.turnFlex, force);
    }
    const travel = Math.sqrt(distance);
    player.walk += travel * 2.52;
    player.speed = travel / dt;
    if (!round.underground && round.hatch && distanceTo(round.hatch) < 0.98) descend();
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
      const rank = Math.hypot(dx, dz) + lateral * 0.7 + (b.shield ? 6 : 0);
      if (rank < best) {
        target = b;
        best = rank;
      }
    }
    return target;
  }

  function smash(target = targetAt(player.angle, true)) {
    if (mode !== "playing" || round.cooldown > 0 || round.transition) return;
    player.heavy = round.energy >= 100;
    if (player.heavy) round.energy = 0;
    player.lock = target;
    player.whipSide *= -1;
    player.turnFlex = 0;
    if (target) player.angle = aimAt(target);
    player.swing = 0;
    pendingSmash = 0;
    round.cooldown = player.heavy ? 0.55 : 0.39;
    sfx.play(player.heavy ? "charged" : "swing");
    updateHud();
  }

  function requestSmash() {
    destination = null;
    releaseSweep();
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
      const x = duck.x + Math.sin(duck.yaw) * travel;
      const z = duck.z + Math.cos(duck.yaw) * travel;
      const nextX = clamp(x, -cityLimit, cityLimit);
      const nextZ = clamp(z, -cityLimit, cityLimit);
      const openX = world.walkable(nextX, duck.z);
      if (openX) duck.x = nextX;
      if (!openX || x !== nextX) duck.yaw *= -1;
      const openZ = world.walkable(duck.x, nextZ);
      if (openZ) duck.z = nextZ;
      if (!openZ || z !== nextZ) duck.yaw = Math.PI - duck.yaw;
      const touched = buildings.filter(b => b.hp > 0 && Math.abs(b.x - duck.x) < b.w * 0.5 + duck.power
        && Math.abs(b.z - duck.z) < b.d * 0.5 + duck.power);
      if (touched.length) {
        world.burst(duck.x, duck.z, 2.4, 0xffe544);
        demolish(touched, true, { duck });
      }
    }
  }

  function descend() {
    if (!round.hatch || round.hatch.age < 0.55 || round.transition || round.underground) return;
    round.transition = 0.81;
    resetInputs();
    ui.toast.hidden = true;
    ui.drop.textContent = "Descending to " + dens[pick].name;
    ui.drop.hidden = false;
  }

  function enterDen() {
    round.checkpoint ??= {
      elapsed: round.elapsed, score: round.score, energy: round.energy, longest: round.longest
    };
    round.underground = true;
    round.time = dens[pick].time;
    round.combo = round.comboLeft = 0;
    buildings = world.enterDen(pick);
    targets = buildings.concat(rats);
    resetInputs();
    setPlayer(false);
    player.z = 6.8;
    player.angle = player.visualAngle = -1.47;
    ui.feedback.replaceChildren();
    popups.length = 0;
    round.cooldown = 0;
    mapScale = 5.93;
    mapTime = -1;
    patrol(rats, player, 0, false, () => {});
    updateHud();
    sfx.play("lair");
  }

  function retryDen() {
    Object.assign(round, round.checkpoint, {
      vats: 0, guards: 0, finished: false, fight: null, toastUntil: 0, grace: 0
    });
    ui.toast.hidden = true;
    setScreen("playing");
    enterDen();
  }

  function objective() {
    if (!round.underground && !hunt) return null;
    if (!round.underground && round.hatch) return round.hatch;
    if (round.fight) {
      if (round.fight.phase === "open") return round.fight.boss;
      return round.fight.escape;
    }
    let nearest, best = Infinity;
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      const distance = distanceTo(b);
      if (distance < best) {
        nearest = b;
        best = distance;
      }
    }
    return nearest;
  }

  function chase() {
    if (mode !== "playing" || round.transition || round.won) return;
    const target = objective();
    if (!target) return;
    destination = target;
    pendingSmash = 0;
    sfx.wake();
  }
  ui.mission.addEventListener("click", () => {
    ui.mission.blur();
    chase();
  });
  ui.mission.addEventListener("pointerdown", event => {
    if (!hunt || mode !== "playing" || round.underground || round.hatch || event.button !== 0 || sweepId !== null) return;
    sweepId = event.pointerId;
    ui.mission.setPointerCapture(sweepId);
    chase();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    ui.mission.addEventListener(name, event => {
      if (event.pointerId === sweepId) releaseSweep();
    });
  }

  function loseTime(seconds, message, x = player.x, z = player.z) {
    round.time = Math.max(0, round.time - seconds);
    round.combo = 0;
    round.comboLeft = 0;
    showPop(message + " · −" + seconds + "s", x, 3.1, z);
    sfx.play("end");
  }

  function bossFrame(dt) {
    const { fight } = round;
    const priorEscape = fight.escape;
    const event = tickFight(fight, player, dt);
    if (priorEscape && destination === priorEscape && fight.escape !== priorEscape) destination = null;
    if (event === "rammed" || event === "soaked") {
      loseTime(event === "rammed" ? 6 : 5, event === "rammed" ? "RAMMED!" : "CHEESED!");
      shake = 0.53;
    } else if (event === "crash" || event === "open") {
      const { x, z } = fight.boss;
      world.burst(x, z, 5.3, event === "open" ? 0x65ffdb : 0xffb237);
      shake = event === "open" ? 0.58 : 0.32;
      sfx.play(event === "open" ? "clock" : "break");
      if (event === "open") showPop("BONK NOW!", x, 4.75, z, true);
    } else if (event === "warning") {
      sfx.play("warning");
    } else if (event === "pour" || event === "rush") {
      sfx.play("rush");
    } else if (event === "shuffle" || event === "reveal") {
      sfx.play("mirror");
    }
  }

  function hitRat(rat, heavy) {
    if (rat.hp <= 0 || !rat.active) return;
    if (destination === rat) destination = null;
    const boss = rat.type === "boss";
    const copy = rat.type === "decoy";
    if ((boss || copy) && !vulnerable(round.fight)) {
      showPop("BLOCKED", rat.x, rat.h + 0.36, rat.z);
      sfx.play("crack");
      return;
    }
    if (boss && breakMirror(round.fight)) {
      round.score += 200 * chainHit();
      showPop("MIRROR CRACKED", rat.x, rat.h + 0.55, rat.z, true);
      world.burst(rat.x, rat.z, 4.3, 0xe7baff);
      sfx.play("mirror");
      shake = 0.26;
      return;
    }
    rat.hp--;
    rat.direction *= -1;
    rat.cooldown = 0.68;
    if (copy) {
      loseTime(5, "DECOY", rat.x, rat.z);
      world.burst(rat.x, rat.z, 3.3, 0xf799ff);
      return;
    }
    const points = (boss ? (rat.hp ? 450 : 1500) + (heavy ? 250 : 0) : 300) * chainHit();
    round.score += points;
    round.energy = Math.min(100, round.energy + 18);
    shake = boss ? 0.33 : 0.16;
    sfx.play("squeak");
    if (!boss) {
      round.guards++;
      round.time += 3;
    }
    showPop("+" + number.format(points) + (boss ? "" : " · +3s"), rat.x, rat.h + 0.55, rat.z, true);
    if (boss) struckBoss(round.fight);
    if (boss && !rat.hp) {
      round.won = true;
      round.transition = 0.93;
      round.score += Math.ceil(round.time) * 20;
      resetInputs();
    }
  }

  function impact() {
    player.hitId++;
    const heavy = player.heavy;
    const target = player.lock ?? targetAt(player.angle);
    const x = player.x + Math.sin(player.angle) * 3.06;
    const z = player.z + Math.cos(player.angle) * 3.06;
    world.burst(x, z, heavy ? 5.5 : 2.05, heavy ? 0x7ff9df : 0xffda69);
    if (round.underground) {
      // A wide swing can clear vats and guards. Picking a boss or copy takes a direct hit.
      for (const rat of rats) {
        if (rat === target || (heavy && rat.type === "guard" && Math.hypot(rat.x - x, rat.z - z) <= 5.5)) hitRat(rat, heavy);
      }
      const vats = buildings.filter(b => b.hp > 0 && (b === target || (heavy && Math.hypot(b.x - x, b.z - z) <= 5.5)));
      for (const vat of vats) {
        vat.hp = 0;
        round.vats++;
        const points = 500 * chainHit();
        round.score += points;
        round.energy = Math.min(100, round.energy + 28);
        world.breakBuilding(vat, heavy, player.angle);
        showPop("+" + number.format(points), vat.x, vat.h + 0.5, vat.z);
        shake = 0.24;
        sfx.play("break");
        if (round.vats === buildings.length) {
          round.fight = beginFight(pick, rats);
          showPop(dens[pick].boss, rats[0].x, rats[0].h + 0.58, rats[0].z, true);
          sfx.play("clock");
        }
      }
      return;
    }
    if (target?.type === "duck") launch(target, heavy);
    if (heavy) {
      const pending = buildings.filter(b => b.hp > 0 && Math.hypot(b.x - x, b.z - z) <= 5.5);
      demolish(pending, true);
    } else if (target && target.type !== "duck") {
      const pending = [target];
      if (hunt) {
        const fx = Math.sin(player.angle), fz = Math.cos(player.angle);
        for (const b of buildings) {
          if (b === target || b.hp <= 0) continue;
          const dx = b.x - player.x, dz = b.z - player.z;
          const ahead = dx * fx + dz * fz;
          const side = (dx * fz - dz * fx) * player.whipSide;
          if (ahead > 0.9 && ahead < 5.05 && side > -0.55 && side < 3.15) pending.push(b);
        }
      }
      demolish(pending, false);
    }
  }

  function gloveTouches(b, x, y, z) {
    const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2);
    const dy = Math.max(0, 0.15 - y, y - b.h - 0.15);
    const dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
    return dx * dx + dy * dy + dz * dz <= gloveRadius * gloveRadius;
  }

  function momentumImpact(center, dt) {
    const from = previousGlove;
    const radius0 = Math.hypot(from.x - from.bodyX, from.z - from.bodyZ);
    const radius1 = Math.hypot(center.x - player.x, center.z - player.z);
    const yaw0 = Math.atan2(from.x - from.bodyX, from.z - from.bodyZ);
    const yaw1 = Math.atan2(center.x - player.x, center.z - player.z);
    const turn = angleDelta(yaw1 - yaw0);
    const arc = Math.abs(turn) * (radius0 + radius1) / 2;
    const sidewaysSpeed = arc / dt;
    const travel = Math.hypot(center.x - from.x, center.z - from.z);
    if (sidewaysSpeed < 7.3 || travel / dt < 7.6) return;

    const dx = player.x - from.bodyX, dz = player.z - from.bodyZ;
    const reach = Math.max(radius0, radius1) + gloveRadius + Math.hypot(dx, dz);
    // Sweep around the moving pivot so fast turns do not cut across the arc.
    const candidates = buildings.filter(b => b.hp > 0
      && Math.abs(b.x - player.x) <= reach + b.w / 2
      && Math.abs(b.z - player.z) <= reach + b.d / 2
      && !gloveTouches(b, from.x, from.y, from.z));
    if (!candidates.length) return;
    const steps = Math.max(1, Math.ceil((arc + Math.hypot(dx, dz) + Math.abs(radius0 - radius1)) / 0.22));
    const hits = [];
    let impactX, impactZ;
    for (let i = 1; i <= steps && candidates.length; i++) {
      const u = i / steps;
      const yaw = yaw0 + turn * u, radius = radius0 + (radius1 - radius0) * u;
      const x = from.bodyX + dx * u + Math.sin(yaw) * radius;
      const y = from.y + (center.y - from.y) * u;
      const z = from.bodyZ + dz * u + Math.cos(yaw) * radius;
      for (let j = candidates.length - 1; j >= 0; j--) {
        if (!gloveTouches(candidates[j], x, y, z)) continue;
        if (hits.length === 0) {
          impactX = x;
          impactZ = z;
        }
        hits.push(candidates[j]);
        candidates.splice(j, 1);
      }
    }
    if (hits.length === 0) return;

    const incomingX = center.x - from.x, incomingZ = center.z - from.z;
    const cos = Math.cos(player.visualAngle), sin = Math.sin(player.visualAngle);
    const rebound = -Math.min(7, sidewaysSpeed * 0.3) / travel;
    world.deflectGlove(rebound * (incomingX * cos - incomingZ * sin), rebound * (incomingX * sin + incomingZ * cos));
    const heavy = sidewaysSpeed >= 20;
    world.burst(impactX, impactZ, heavy ? 3.45 : 2.1, 0x83ffde);
    demolish(hits, heavy, { momentumYaw: Math.atan2(incomingX, incomingZ) });
  }

  function sampleGlove(center, dt) {
    if (!center) {
      previousGlove.valid = false;
      return;
    }
    if (previousGlove.valid && player.turnFlex > 0.08 && player.swing === smashLength) momentumImpact(center, dt);
    previousGlove.x = center.x;
    previousGlove.y = center.y;
    previousGlove.z = center.z;
    previousGlove.bodyX = player.x;
    previousGlove.bodyZ = player.z;
    previousGlove.valid = true;
  }

  function demolish(pending, heavy, { duck = null, momentumYaw = null } = {}) {
    const chargedBefore = round.energy >= 100;
    const startedBelowQuota = round.smashed < districts[pick].quota;
    let poppedClock = false;
    let hits = 0;
    let shattered = 0;
    const directHits = pending.length;
    for (let i = 0; i < pending.length; i++) {
      const b = pending[i];
      if (b.hp <= 0) continue;
      hits++;
      b.hp -= i < directHits && !heavy ? 1 : 2;
      if (b.hp > 0) {
        world.crack(b);
        showPop("CRACK!", b.x, b.h + 0.65, b.z);
        continue;
      }

      shattered++;
      round.smashed++;
      if (duck) round.duckHits++;
      const clocks = b.type === "clock";
      const points = rewards[b.type] * chainHit() * (duck ? 2 : 1);
      round.score += points;
      round.energy = Math.min(100, round.energy + (heavy ? 12 : 23));
      world.breakBuilding(b, heavy, momentumYaw ?? duck?.yaw ?? player.angle);
      showPop("+" + number.format(points), b.x, b.h + 0.55, b.z, clocks);
      if (clocks) {
        poppedClock = true;
        if (!free && !hunt) round.time += 3;
        world.burst(b.x, b.z, 5, 0xa2fff0);
        showPop(free || hunt ? "BOOM!" : "+3 SEC", b.x, b.h + 1.4, b.z, true);
        for (const other of buildings) {
          if (other.hp > 0 && Math.hypot(other.x - b.x, other.z - b.z) < 4.95) pending.push(other);
        }
      }
    }
    if (hits) {
      shake = Math.max(shake, heavy || poppedClock ? 0.45 : shattered ? 0.25 : 0.12);
      sfx.play(poppedClock ? "clock" : shattered ? "break" : "crack");
      if (shattered && hunt) sfx.play("scatter");
    }
    if (hunt && !round.hatch && round.smashed === round.surfaceTotal) {
      round.hatch = world.revealHatch(round.burialSite);
      destination = null;
      releaseSweep();
      showPop("HATCH FOUND!", round.hatch.x, 2.75, round.hatch.z, true);
      sfx.play("hatch");
    } else if (!chargedBefore && round.energy >= 100) {
      announce("Mega smash ready!");
    } else if (!hunt && !free && startedBelowQuota && round.smashed >= districts[pick].quota) {
      announce("District cleared! Keep smashing for a medal upgrade.");
    } else if (duck && hits > 0) {
      announce("Duck strike · Double points", 1.1);
    } else if (heavy && hits > 0 && momentumYaw === null) {
      announce("MEGA SMASH");
    }
    if (!hunt && round.smashed >= buildings.length) finish();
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
    const side = round.underground ? 13 : 33;
    map.fillRect(-side, -side, side * 2, side * 2);
    if (!round.underground) world.chart(map);
    const fight = round.fight;
    if (fight?.phase === "charge" || fight?.phase === "rush") {
      const { x, z, dx, dz, length } = fight.line;
      map.beginPath();
      map.moveTo(x, z);
      map.lineTo(x + dx * length, z + dz * length);
      map.strokeStyle = "#ec713d";
      map.lineWidth = 4.6;
      map.stroke();
    } else if (fight?.phase === "flood-warning" || fight?.phase === "pour" || fight?.phase === "drain") {
      const { axis, safe } = fight.lane;
      map.fillStyle = "#b56733";
      map.fillRect(-side, -side, side * 2, side * 2);
      map.fillStyle = "#228377";
      const edge = safe * laneWidth - floodHalf;
      if (fight.cross) map.fillRect(fight.escape.x - laneWidth / 2, fight.escape.z - laneWidth / 2, laneWidth, laneWidth);
      else if (axis === "x") map.fillRect(edge, -floodHalf, laneWidth, floodHalf * 2);
      else map.fillRect(-floodHalf, edge, floodHalf * 2, laneWidth);
    }
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      map.fillStyle = b.type === "clock" ? "#68ffe7" : b.type === "landmark" ? "#ff80ad" : "#f9f2d2";
      if (b.type === "vat") map.fillStyle = "#f084ff";
      const size = b.type === "clock" ? 3.6 : 2.6;
      map.fillRect(b.x - size / 2, b.z - size / 2, size, size);
    }
    for (const rat of rats) {
      if (rat.hp <= 0 || !rat.active) continue;
      const hiddenCrown = fight?.phase === "decoys" || fight?.phase === "shuffle";
      map.beginPath();
      map.arc(rat.x, rat.z, rat.type === "guard" ? 0.77 : 1.63, 0, Math.PI * 2);
      map.fillStyle = rat.type === "guard" ? "#ff4d64" : rat.shield || hiddenCrown ? "#bb96ff" : "#ffdf46";
      map.fill();
    }
    const marker = destination || (hunt && !round.transition && objective());
    if (round.hatch && !round.underground) {
      map.beginPath();
      map.arc(round.hatch.x, round.hatch.z, 3.1, 0, Math.PI * 2);
      map.fillStyle = "#67ffe1";
      map.fill();
    }
    if (marker) {
      map.beginPath();
      map.arc(marker.x, marker.z, round.underground ? 2.2 : 4.4, 0, Math.PI * 2);
      map.strokeStyle = marker.type === "waypoint" || marker.type === "hatch" ? "#83ffee" : "#ff604d";
      map.lineWidth = 2;
      map.stroke();
    }
    map.translate(player.x, player.z);
    if (round.underground) map.scale(0.48, 0.48);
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
    if (mode !== "playing" || event.button !== 0 || round.transition) return;
    releaseSweep();
    if (round.hatch && !round.underground) {
      chase();
      return;
    }
    const rect = ui.map.getBoundingClientRect();
    const dx = ((event.clientX - rect.left) / rect.width - 0.5) * 240 / mapScale;
    const dy = ((event.clientY - rect.top) / rect.height - 0.5) * 240 / mapScale;
    const x = dx * screenRight[0] + dy * screenDown[0];
    const z = dx * screenRight[1] + dy * screenDown[1];
    let nearest = Infinity;
    for (const b of round.underground ? targets : buildings) {
      if (b.hp <= 0 || b.active === false) continue;
      const distance = Math.hypot(b.x - x, b.z - z);
      if (distance < nearest) {
        nearest = distance;
        destination = b;
      }
    }
    if (round.underground && nearest > 2.55) destination = groundWaypoint(x, z);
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
      pad.sweep = false;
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
      pad.sweep = !!down[2];
      if (hunt && tapped(2)) chase();
      if (tapped(9)) pause();
      else if (tapped(0) || tapped(7)) requestSmash();
    } else if (mode === "menu" && !stopped) {
      if (tapped(12) || tapped(13)) {
        const selected = modes.findIndex(button => button.getAttribute("aria-pressed") === "true");
        modes[(selected + (tapped(13) ? 1 : 2)) % modes.length].click();
      }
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
    if (mode === "playing" && round.transition > 0) {
      round.transition = Math.max(0, round.transition - dt);
      if (!round.transition) {
        ui.drop.hidden = true;
        if (round.won) finish();
        else enterDen();
      }
    } else if (mode === "playing") {
      const clockStep = hunt ? dt : elapsed;
      const timed = !free && (!hunt || round.underground);
      round.elapsed += clockStep;
      if (timed) round.time = Math.max(0, round.time - clockStep);
      round.cooldown = Math.max(0, round.cooldown - dt);
      round.comboLeft = Math.max(0, round.comboLeft - clockStep);
      if (round.comboLeft === 0) round.combo = 0;
      if (round.elapsed >= round.toastUntil) ui.toast.hidden = true;

      if (round.underground) {
        patrol(rats, player, dt, !!round.fight, rat => {
          if (round.grace > round.elapsed) return;
          round.grace = round.elapsed + 1.6;
          round.time = Math.max(0, round.time - 2);
          showPop("−2 SEC", rat.x, 2.65, rat.z);
          sfx.play("end");
        });
      }
      move(dt);
      if (round.fight) bossFrame(dt);
      pendingSmash = Math.max(0, pendingSmash - dt);
      if ((pendingSmash > 0 || pressId !== null || keys.has("Space") || pad.held) && round.cooldown <= 0) smash();
      rollDucks(dt);
      const before = player.swing;
      player.swing = Math.min(smashLength, before + dt);
      const windup = 0.12;
      const landing = 0.18;
      if (player.swing <= windup) {
        player.extension = -0.13 * Math.sin(player.swing / windup * Math.PI / 2);
        player.whipArc = -player.whipSide * Math.sin(player.swing / windup * Math.PI / 2) * 1.57;
      } else if (player.swing <= landing) {
        const snap = (player.swing - windup) / (landing - windup);
        player.extension = -0.13 + 1.13 * snap;
        player.whipArc = -player.whipSide * 1.57 * (1 - snap);
      } else {
        const recovery = (player.swing - landing) / (smashLength - landing);
        player.extension = (1 - recovery) ** 2;
        player.whipArc = player.whipSide * Math.sin(recovery * Math.PI) * (player.heavy ? 3.08 : 2.31);
      }
      if (before < landing && player.swing >= landing) impact();
    }
    settle = Math.max(0, settle - dt);
    if (mode === "playing" || mode === "menu" || (mode === "results" && settle > 0) || dirtyDraw) {
      const step = mode === "paused" ? 0 : dt;
      sceneTime += step;
      shake = Math.max(0, shake - step * 1.8);
      const surface = mode === "playing" && !round.underground && !round.transition && !round.hatch;
      const center = world.poseBaron(player, sceneTime, step, mode, surface);
      sampleGlove(center, step);
      if (mode === "playing") {
        const timed = !free && (!hunt || round.underground);
        if (timed && !round.won && round.time === 0) finish();
        else updateHud();
      }
      const target = mode === "playing" && !round.transition
        ? destination || (hunt ? objective() : targetAt(player.angle, true)) : null;
      world.render(player, sceneTime, step, mode, target, shake, round?.fight);
      dirtyDraw = false;
      if (mode === "playing") {
        drawMap();
        drawPopups(dt);
        ui.pointer.hidden = !target;
        if (target) {
          const p = world.screenPoint(target.x, target.h + 0.85, target.z);
          const y = p.y - (reducedMotion ? 0 : 4 * Math.sin(sceneTime * 6));
          ui.pointer.hidden = !p.visible || y < 24;
          const walkMarker = target.type === "waypoint" || target.type === "hatch";
          ui.pointer.classList.toggle("duck", target.type === "duck" || walkMarker);
          ui.pointer.classList.toggle("locked", !!destination && !walkMarker);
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
    if (hunt && event.code === "KeyE" && !event.repeat) {
      event.preventDefault();
      keys.add("KeyE");
      chase();
    }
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
  function groundWaypoint(x, z) {
    const limit = round.underground ? denLimit : cityLimit;
    const tile = world.groundPoint(clamp(x, -limit, limit), clamp(z, -limit, limit));
    return waypoint(tile.x, tile.z);
  }

  ui.stage.addEventListener("pointerdown", event => {
    if (mode !== "playing" || event.button !== 0 || round.transition) return;
    let target = world.pickTarget(event.clientX, event.clientY);
    if (!target && hunt) {
      const tile = world.pickGround(event.clientX, event.clientY);
      if (tile) target = groundWaypoint(tile.x, tile.z);
    }
    if (!target) return;
    releaseSweep();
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
    else if (round.hasNext) start(pick + 1);
    else if (!round.won && round.checkpoint) retryDen();
    else start();
  });
  ui.retry.addEventListener("click", () => start());
  ui["menu-button"].addEventListener("click", () => {
    loadMenu();
    ui.start.focus();
  });
  ui.share.addEventListener("click", async () => {
    const text = hunt ? "I scored " + number.format(round.score) + " hunting " + dens[pick].boss + " in Bumper Tyrant."
      : "I scored " + number.format(round.score) + " in " + districts[pick].name + (free ? " free play" : "")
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
  requestAnimationFrame(frame);
}

function makeSound(save) {
  let context;
  let crunch;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const cues = {
    scatter: [["sine", 1180, 1870, 0.087, 0.039, 0.07], ["triangle", 1460, 980, 0.126, 0.035, 0.137]],
    hatch: [["triangle", 162, 54, 0.31, 0.18], ["sine", 420, 550, 0.16, 0.075, 0.12],
      ["sine", 630, 910, 0.25, 0.1, 0.24]],
    warning: [["square", 380, 260, 0.19, 0.06], ["square", 505, 385, 0.21, 0.045, 0.19]],
    rush: [["sawtooth", 89, 44, 0.53, 0.052], ["triangle", 194, 60, 0.34, 0.13, 0.12]],
    mirror: [["sine", 830, 498, 0.23, 0.075], ["sine", 1115, 815, 0.19, 0.074, 0.081]],
    start: [["triangle", 330, 440, 0.12, 0.11], ["triangle", 494, 698, 0.17, 0.10, 0.09]],
    swing: [["triangle", 230, 86, 0.17, 0.16], ["sine", 440, 124, 0.17, 0.075, 0.035]],
    lair: [["triangle", 392, 98, 0.43, 0.11], ["sine", 147, 73, 0.45, 0.15, 0.14]],
    squeak: [["triangle", 670, 1730, 0.08, 0.11], ["sine", 1520, 639, 0.14, 0.1, 0.071]],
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
