import { buildDen, dens } from "./cabal.js?v=4";
import { floodHalf, laneWidth, progress } from "./bosses.js?v=4";
import { toyWorkshop } from "./toys.js?v=7";
let THREE;
try {
  THREE = await import("../castle-smasher/vendor/three.module.js");
} catch {
  THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js");
}

export const districts = [
  {
    name: "Button Borough", seed: 19, deadline: 48, quota: 16, silver: 23, gold: 30,
    sky: 0xa2d3e4, earth: 0x7cb1aa, parks: 0x73bca4, road: 0x405c72,
    colors: [0xf5846d, 0xf6c461, 0x62bfb8, 0x819ed1, 0xff9daf],
    trim: 0xffecc9, wall: 0x96b9c1, accent: "#f5846d", landmark: "button"
  },
  {
    name: "Sundae Strip", seed: 72, deadline: 54, quota: 21, silver: 28, gold: 35,
    sky: 0xf4bda4, earth: 0xdba28f, parks: 0x89bda5, road: 0x56516d,
    colors: [0xeb7f9d, 0xff9668, 0xb99bdf, 0x63cfc0, 0xffcd6f],
    trim: 0xffedc9, wall: 0xd8a6ac, accent: "#ffad85", landmark: "sundae"
  },
  {
    name: "Clockwork Quay", seed: 84, deadline: 62, quota: 26, silver: 33, gold: 41,
    sky: 0x949ed5, earth: 0x8a9cbe, parks: 0x63a9ac, road: 0x323650,
    colors: [0x64cec7, 0xf18a7a, 0xaba2ee, 0x7198d5, 0xf4be66],
    trim: 0xf9db9a, wall: 0x808ab7, accent: "#8dede1", landmark: "gear"
  }
];
export const cityLimit = 31.8;
export const startAngle = -1.2;
const tau = Math.PI * 2;
const randomBetween = (min, max) => min + Math.random() * (max - min);
const cameraYaw = 0.56;
export const screenRight = [Math.cos(cameraYaw), -Math.sin(cameraYaw)];
export const screenDown = [Math.sin(cameraYaw), Math.cos(cameraYaw)];

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function roundedBox() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.4, -0.4);
  shape.lineTo(0.4, -0.4);
  shape.lineTo(0.4, 0.4);
  shape.lineTo(-0.4, 0.4);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.8, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2
  });
  return geometry.translate(0, 0, -0.4);
}

export function makeWorld(canvas, container, reducedMotion) {
  const renderer = new THREE.WebGLRenderer({
    canvas, alpha: false, antialias: true, powerPreference: "high-performance"
  });
  renderer.setClearColor(0xa2d3e4);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xa2d3e4, 17, 71);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 120);

  scene.add(new THREE.HemisphereLight(0xfff9e9, 0xa2adf1, 1.88));
  const sunlight = new THREE.DirectionalLight(0xfff1d0, 2.42);
  sunlight.position.set(-13, 32, 23);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.bias = -0.00045;
  sunlight.shadow.normalBias = 0.039;
  const rim = new THREE.DirectionalLight(0xb4efff, 1.42);
  rim.position.set(2, 5, -9);
  scene.add(rim);
  scene.add(sunlight);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const point = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const smoothedPosition = new THREE.Vector3();
  const shapes = {
    box: new THREE.BoxGeometry(),
    round: roundedBox(),
    cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
    cone: new THREE.ConeGeometry(0.5, 1, 12),
    ball: new THREE.SphereGeometry(0.5, 12, 8),
    gem: new THREE.OctahedronGeometry(0.5),
    clockFace: new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2)
  };
  const matte = new THREE.MeshLambertMaterial();
  const { buildBaron, buildDuck, buildRat, buildStreetRat } = toyWorkshop(THREE, shapes);
  const city = new THREE.Group();
  scene.add(city);
  let cityMeshes = {};
  let buildings = [];
  let width = 1;
  let height = 1;
  let needsCameraSnap = true;

  const baron = buildBaron(scene);
  const ducks = [];
  const showcase = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.2, 0.65, 56),
    new THREE.MeshPhongMaterial({ color: 0x123f59 }));
  plinth.position.set(0, 5.66, 1.48);
  showcase.add(plinth);
  for (const [y, radius, thickness, color] of [[5.82, 4.06, 0.13, 0xffba35], [6.01, 3.94, 0.17, 0xe6463c],
    [6.1, 3.66, 0.105, 0xffbf4c], [6.15, 3.52, 0.046, 0xff6549]]) {
    const layer = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 56),
      new THREE.MeshPhongMaterial({ color }));
    layer.position.set(0, y, 1.48);
    layer.receiveShadow = true;
    showcase.add(layer);
  }
  scene.add(showcase);
  const mascot = buildDuck(showcase);
  const template = mascot.clone();
  const ratModels = [-1, 0, 1, 2].map(rank => buildRat(new THREE.Group(), rank));
  const copyModel = buildRat(new THREE.Group(), 1, { copy: true });
  const bowlerModel = buildRat(new THREE.Group(), -1, { bowler: true });
  const ratGroup = new THREE.Group();
  scene.add(ratGroup);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.42, 18, 14), new THREE.MeshPhongMaterial({
    color: 0x9b64ff, emissive: 0x512fc7, transparent: true, opacity: 0.35, depthWrite: false
  }));
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.055, 6, 48),
    new THREE.MeshBasicMaterial({ color: 0xe4c3ff }));
  shield.add(hoop);
  scene.add(shield);
  const rats = [];
  let den = false;
  let mascotRat;
  let hatch = null;
  const beacon = new THREE.Mesh(new THREE.RingGeometry(1.97, 2.14, 30),
    new THREE.MeshBasicMaterial({ color: 0xce62ff, side: THREE.DoubleSide }));
  beacon.rotation.x = -Math.PI / 2;
  scene.add(beacon);
  const vatBeacons = Array.from({ length: 4 }, () => {
    const marker = beacon.clone();
    scene.add(marker);
    return marker;
  });
  const hatchGroup = new THREE.Group();
  hatchGroup.visible = false;
  scene.add(hatchGroup);
  function hatchPart(parent, shape, color, x, y, z, w, h, d) {
    const part = new THREE.Mesh(shapes[shape], new THREE.MeshLambertMaterial({ color }));
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    parent.add(part);
  }
  hatchPart(hatchGroup, "cylinder", 0xba813d, 0, 0.12, 0, 3.54, 0.21, 3.54);
  hatchPart(hatchGroup, "cylinder", 0x203247, 0, 0.24, 0, 3.18, 0.17, 3.18);
  hatchPart(hatchGroup, "cylinder", 0x0c1024, 0, 0.338, 0, 2.7, 0.04, 2.7);
  for (let step = 0; step < 5; step++) {
    hatchPart(hatchGroup, "box", step % 2 ? 0x384b64 : 0x455f75, 0, 0.368,
      -0.88 + step * 0.35, 1.58 - step * 0.16, 0.072, 0.15);
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * tau / 8;
    hatchPart(hatchGroup, "ball", 0xffda69, Math.sin(angle) * 1.52, 0.36, Math.cos(angle) * 1.52,
      0.16, 0.14, 0.16);
  }
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.36, -1.5);
  hatchGroup.add(hinge);
  hatchPart(hinge, "cylinder", 0x576880, 0, 0.09, 1.5, 3.02, 0.2, 3.02);
  hatchPart(hinge, "cylinder", 0x293c52, 0, 0.207, 1.5, 2.83, 0.06, 2.83);
  for (let i = -2; i <= 2; i++) {
    hatchPart(hinge, "box", 0x75889a, 0, 0.252, 1.5 + i * 0.29, 1.62 - Math.abs(i) * 0.18, 0.061, 0.11);
  }
  hatchPart(hinge, "box", 0xe6a34a, 0, 0.27, 2.65, 0.54, 0.1, 0.22);

  const streetRatLimit = 38;
  const streetRats = [];
  const critter = buildStreetRat(new THREE.Group());
  const ratBodies = new THREE.InstancedMesh(critter.body.geometry, critter.body.material, streetRatLimit);
  const ratTails = new THREE.InstancedMesh(critter.tail.geometry, critter.tail.material, streetRatLimit);
  const ratPaws = new THREE.InstancedMesh(shapes.ball, new THREE.MeshLambertMaterial({ color: 0xea9cab }), streetRatLimit * 4);
  for (const mesh of [ratBodies, ratTails, ratPaws]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  const ratPose = new THREE.Object3D();
  const floorGeometry = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  function floorSignal() {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        tint: { value: new THREE.Color() }, strength: { value: 1 }, clock: { value: 0 },
        fluid: { value: 0 }, flip: { value: 0 }
      },
      vertexShader: `varying vec2 tex;
        void main() {
          tex = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec2 tex;
        uniform vec3 tint;
        uniform float strength, clock, fluid, flip;
        void main() {
          float edge = min(min(tex.x, 1.0 - tex.x), min(tex.y, 1.0 - tex.y));
          float border = 1.0 - smoothstep(0.015, 0.035, edge);
          float bars = step(0.5, fract(tex.x * 8.0 + tex.y * 11.0 - clock * 0.75));
          float opacity = 0.24 + 0.16 * bars + 0.44 * border;
          vec3 ink = tint * (0.88 + 0.12 * bars);
          if (fluid > 0.5) {
            float u = mix(tex.y, 1.0 - tex.y, flip);
            float wave = sin(38.0 * u + 6.0 * sin(tex.x * 9.0 + clock * 1.8) - clock * 9.0);
            float foam = 1.0 - smoothstep(0.01, 0.086, u + sin(tex.x * 18.0 + clock * 4.0) * 0.019);
            float ripple = smoothstep(0.76, 1.0, wave) * 0.23;
            ink = mix(tint, vec3(1.0, 0.94, 0.62), foam * 0.76 + ripple);
            opacity = 0.91;
          }
          gl_FragColor = vec4(ink, strength * opacity);
          #include <colorspace_fragment>
        }`
    });
    const mesh = new THREE.Mesh(floorGeometry, material);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }
  const chargeLane = floorSignal();
  const dryLane = floorSignal();
  const wavesOfCheese = Array.from({ length: 4 }, floorSignal);
  const floorSignals = [chargeLane, dryLane, ...wavesOfCheese];
  const sky = new THREE.Mesh(new THREE.SphereGeometry(105, 20, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: `varying float elevation;
      void main() {
        elevation = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `varying float elevation;
      uniform vec3 top, bottom;
      void main() {
        gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.14, 0.32, elevation)), 1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const shadowContext = shadowCanvas.getContext("2d");
  const gradient = shadowContext.createRadialGradient(32, 32, 3, 32, 32, 31);
  gradient.addColorStop(0, "#142236b0");
  gradient.addColorStop(0.52, "#14223691");
  gradient.addColorStop(1, "#14223600");
  shadowContext.fillStyle = gradient;
  shadowContext.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  const chargedRing = new THREE.Mesh(new THREE.RingGeometry(1.87, 2.01, 42), new THREE.MeshBasicMaterial({
    color: 0x52ffdb, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false
  }));
  chargedRing.rotation.x = -Math.PI / 2;
  scene.add(chargedRing);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.04, 28), new THREE.MeshBasicMaterial({
    color: 0xffdb6c, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false
  }));
  mark.rotation.x = -Math.PI / 2;
  mark.visible = false;
  scene.add(mark);

  const ringGeometry = new THREE.RingGeometry(0.83, 1, 40);
  const waves = Array.from({ length: 7 }, () => {
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);
    return { ring, age: 1, radius: 1 };
  });

  const limit = 330;
  let waveIndex = 0;
  const debris = [];
  const dust = [];
  const puffs = new THREE.InstancedMesh(shapes.ball, matte, 94);
  puffs.count = 0;
  puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  puffs.frustumCulled = false;
  scene.add(puffs);
  const bases = new THREE.InstancedMesh(shapes.box, matte, 600);
  bases.frustumCulled = false;
  bases.count = 0;
  bases.receiveShadow = true;
  scene.add(bases);
  const rubble = new THREE.InstancedMesh(shapes.box, matte, limit);
  rubble.count = 0;
  rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rubble.frustumCulled = false;
  scene.add(rubble);

  function clearEffects() {
    debris.length = 0;
    rubble.count = 0;
    streetRats.length = 0;
    ratBodies.count = ratTails.count = ratPaws.count = 0;
    for (const wave of waves) {
      wave.age = 1;
      wave.ring.visible = false;
    }
  }

  function clearCity() {
    for (const instances of Object.values(cityMeshes)) {
      instances.dispose();
      city.remove(instances);
    }
    cityMeshes = {};
    buildings = [];
    dust.length = 0;
    puffs.count = 0;
    bases.count = 0;
  }

  function batches() {
    const parts = {};
    function add(kind, color, x, y, z, sx, sy, sz, yaw = 0, owner = null) {
      const batch = parts[kind] ?? (parts[kind] = []);
      const part = { color, x, y, z, sx, sy, sz, yaw };
      if (owner) owner.parts.push({ kind, index: batch.length, ...part });
      batch.push(part);
    }
    function bake() {
      for (const [name, list] of Object.entries(parts)) {
        const instances = new THREE.InstancedMesh(shapes[name], matte, list.length);
        for (const [i, part] of list.entries()) {
          dummy.position.set(part.x, part.y, part.z);
          dummy.scale.set(part.sx, part.sy, part.sz);
          dummy.rotation.set(0, part.yaw, 0);
          dummy.updateMatrix();
          instances.setMatrixAt(i, dummy.matrix);
          instances.setColorAt(i, tint.setHex(part.color));
        }
        instances.instanceMatrix.needsUpdate = true;
        instances.castShadow = true;
        instances.receiveShadow = true;
        cityMeshes[name] = instances;
        city.add(instances);
      }
    }
    return { add, bake };
  }

  function enterDen(rank) {
    den = true;
    clearEffects();
    clearCity();
    clearActors();
    sky.visible = false;
    showcase.visible = false;
    renderer.setClearColor(0x0c0c23);
    scene.fog.color.setHex(0x110d2c);
    scene.fog.near = 46.5;
    scene.fog.far = 83;
    sunlight.intensity = 1.63;
    rim.color.setHex(dens[rank].glow);
    Object.assign(sunlight.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24 });
    sunlight.shadow.camera.updateProjectionMatrix();
    sunlight.shadow.needsUpdate = true;
    needsCameraSnap = true;
    const { add, bake } = batches();
    buildDen(rank, add, buildings);
    bake();
    const { hp, guards } = dens[rank];
    const copies = rank === 1 ? 4 : 0;
    for (let i = 0; i <= guards + copies; i++) {
      const boss = i === 0;
      const copy = i > guards;
      const model = copy ? copyModel : boss ? ratModels[rank + 1] : i % 2 === 1 ? bowlerModel : ratModels[0];
      const mesh = model.clone();
      const shade = shadow.clone();
      mesh.castShadow = false;
      const royal = boss || copy;
      const scale = boss && rank === 0 ? 1.34 : royal ? 1.19 : 0.76;
      mesh.scale.setScalar(scale);
      shade.scale.setScalar(royal ? 1.05 : 0.62);
      ratGroup.add(mesh, shade);
      rats.push({
        type: boss ? "boss" : copy ? "decoy" : "guard", hp: boss ? hp : copy ? 0 : 1,
        active: !copy, shield: boss, scale,
        x: 0, z: 0, w: royal ? 3.2 : 2.02, d: royal ? 3.1 : 2, h: royal ? rank === 1 ? 5.32 : 4.45 : 2.36,
        angle: boss ? Math.PI + 0.42 : (i - 1) * tau / guards,
        direction: boss ? -1 : 1, yaw: 0, cooldown: 0, tumble: 0, lean: 0, mesh, shade
      });
    }
    return buildings;
  }

  function clearActors() {
    for (const duck of ducks) scene.remove(duck.mesh, duck.shadow);
    ducks.length = 0;
    rats.length = 0;
    ratGroup.clear();
    shield.visible = false;
    beacon.visible = false;
    hatch = null;
    hatchGroup.visible = false;
    for (const marker of vatBeacons) marker.visible = false;
    for (const signal of floorSignals) signal.visible = false;
    mascotRat = null;
  }

  function load(district, menu = false, hunt = false) {
    den = false;
    clearActors();
    mascot.visible = !hunt;
    if (hunt && menu) {
      mascotRat = ratModels[districts.indexOf(district) + 1].clone();
      ratGroup.add(mascotRat);
    }
    sky.visible = true;
    sunlight.intensity = 2.42;
    rim.color.setHex(0xb4efff);
    const span = menu ? 10 : 48;
    Object.assign(sunlight.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 103 });
    sunlight.shadow.camera.updateProjectionMatrix();
    sunlight.shadow.autoUpdate = menu;
    sunlight.shadow.needsUpdate = true;
    showcase.visible = menu;
    sky.material.uniforms.top.value.setHex({ button: 0x1387ef, sundae: 0xdf618f, gear: 0x443185 }[district.landmark]);
    sky.material.uniforms.bottom.value.setHex(district.sky);
    scene.fog.near = menu ? 13 : 32;
    scene.fog.far = menu ? 64 : 79;
    clearEffects();
    clearCity();
    mark.visible = false;
    needsCameraSnap = true;
    renderer.setClearColor(district.sky);
    scene.fog.color.setHex(district.sky);
    const rng = seededRandom(district.seed);
    const { add, bake } = batches();
    const between = (lo, hi) => lo + rng() * (hi - lo);
    const choose = (values) => values[Math.floor(rng() * values.length)];

    function tree(x, z, scale = 1) {
      add("cylinder", 0x684f50, x, 0.65 * scale, z, 0.34 * scale, 1.3 * scale, 0.34 * scale);
      if (district.landmark === "sundae") {
        add("ball", 0xfc8ea7, x, 1.48 * scale, z, 1.3 * scale, 1.3 * scale, 1.3 * scale);
        add("ball", 0xffedbc, x, 1.88 * scale, z, 0.96 * scale, 0.91 * scale, 0.96 * scale);
        add("ball", 0xdf3548, x, 2.34 * scale, z, 0.35, 0.35, 0.35);
        return;
      }
      if (district.landmark === "gear") {
        add("cone", 0x1f6b7d, x, 1.57 * scale, z, 1.5 * scale, 2.2 * scale, 1.5 * scale);
        add("cone", 0x83dcc5, x, 2.22 * scale, z, 1.14 * scale, 1.64 * scale, 1.14 * scale);
        return;
      }
      add("ball", district.parks, x, 1.53 * scale, z, 1.26 * scale, 1.48 * scale, 1.14 * scale);
      add("ball", 0x8ed8a0, x - 0.28 * scale, 1.67 * scale, z + 0.11 * scale, 0.8 * scale, 1.03 * scale, 0.9 * scale);
    }
    function building(x, z, type, forcedColor) {
      const clock = type === "clock";
      const tall = type === "tower";
      const landmark = type === "landmark";
      const w = type === "house" ? between(2.22, 3.02) : between(2.1, 2.75);
      const d = between(2.25, 2.91);
      const h = tall ? between(4, 5.7) : between(1.55, 3.22);
      const color = forcedColor ?? choose(district.colors);
      const structure = { x, z, w, d, h: landmark ? 3.9 : clock ? 2.9 : h, type, color, hp: tall || landmark ? 2 : 1, parts: [] };
      buildings.push(structure);
      const put = (kind, c, px, py, pz, sx, sy, sz, yaw = 0) => {
        add(kind, c, x + px, py, z + pz, sx, sy, sz, yaw, structure);
      };
      add("box", district.wall, x + 0.26, 0.151, z - 0.17, w + 0.5, 0.022, d + 0.38);
      if (landmark) {
        put("round", district.trim, 0, 0.44, 0, w, 0.67, d);
        put("round", color, 0, 1.08, 0, w * 0.81, 1.21, d * 0.8);
        if (district.landmark === "button") {
          put("round", 0x446287, 0, 2.47, 0, 1.86, 0.84, 1.8, 0.21);
          put("cylinder", 0xf18874, 0, 3.03, 0, 2.75, 0.39, 2.75);
          put("cylinder", 0xffbb91, 0, 3.26, 0, 2.29, 0.18, 2.29);
          for (const side of [-1, 1]) {
            put("cylinder", 0x573d62, side * 0.37, 3.362, -0.27, 0.34, 0.025, 0.34);
            put("cylinder", 0x573d62, side * 0.37, 3.362, 0.27, 0.34, 0.025, 0.34);
          }
        } else if (district.landmark === "sundae") {
          put("cylinder", 0xffcb6f, 0, 1.76, 0, 1.78, 0.3, 1.78);
          put("ball", 0xff98a6, 0, 2.37, 0, 1.91, 1.6, 1.91);
          put("ball", 0xafcee0, -0.23, 3.19, -0.05, 1.51, 1.32, 1.51);
          put("ball", 0xffffcc, 0.12, 3.88, 0.04, 1.04, 0.91, 1.04);
          put("ball", 0xef6379, 0.15, 4.42, 0.05, 0.4, 0.36, 0.4);
        } else {
          put("cylinder", 0xffcb6f, 0, 2.67, 0, 2.05, 0.47, 2.05);
          for (let tooth = 0; tooth < 10; tooth++) {
            const yaw = tooth * tau / 10;
            put("box", 0xffcb6f, Math.sin(yaw) * 1.07, 2.67, Math.cos(yaw) * 1.07, 0.32, 0.47, 0.5, yaw);
          }
          put("cylinder", 0x4e678e, 0, 3, 0, 1.23, 0.3, 1.23);
          put("gem", 0x98fff1, 0, 3.52, 0, 0.96, 1.15, 0.96);
        }
        return;
      }
      if (clock) {
        put("cylinder", district.trim, 0, 0.24, 0, 2.42, 0.26, 2.42);
        put("round", 0xf68d73, 0, 1.44, 0, 1.77, 2.25, 1.77, 0.16);
        for (let i = 0; i < 3; i++) {
          put("cylinder", i % 2 ? 0xe67e6a : 0xffd082, 0, 0.68 + i * 0.66, 0, 1.92, 0.21, 1.92);
        }
        put("clockFace", 0x152445, 0, 2.53, 0.78, 1.8, 1.8, 0.55);
        put("clockFace", 0x7affdf, 0, 2.53, 1.07, 1.56, 1.56, 0.09);
        put("box", 0x163958, 0, 2.78, 1.14, 0.11, 0.64, 0.09);
        put("box", 0x163958, 0.22, 2.53, 1.14, 0.49, 0.11, 0.09);
        for (const side of [-1, 1]) put("ball", 0xffba3f, side * 0.61, 3.22, 0.78, 0.69, 0.41, 0.65);
        return;
      }
      put("box", color, 0, h * 0.5 + 0.13, 0, w, h, d);
      put("box", 0x536181, 0, 0.205, 0, w + 0.065, 0.16, d + 0.065);
      put("round", district.trim, 0, h + 0.15, 0, w + 0.16, 0.26, d + 0.12);
      if (tall) {
        for (let row = 1; row < 4; row++) {
          put("box", district.trim, 0, h * row / 4 + 0.53, 0, w + 0.071, 0.064, d + 0.074);
        }
        put("box", color, -0.14, h + 0.44, 0.06, w * 0.66, 0.46, d * 0.65);
        put("cylinder", district.trim, -0.34, h + 0.91, 0.06, 0.11, 0.65, 0.11);
        put("ball", 0xffa069, -0.34, h + 1.28, 0.06, 0.28, 0.23, 0.28);
      } else {
        const roof = choose(district.colors);
        put("round", roof, 0, h + 0.26, 0, w * 0.86, 0.25, d * 0.88);
        if (rng() < 0.5) {
          put("cylinder", roof, -w * 0.22, h + 0.66, -d * 0.23, 0.57, 0.55, 0.57);
          put("cone", district.trim, -w * 0.22, h + 1.01, -d * 0.23, 0.66, 0.28, 0.66);
        }
      }
      const rows = tall ? 4 : Math.max(1, Math.floor(h / 1.15));
      for (let row = 0; row < rows; row++) {
        const py = 1.25 + row * ((h - 1.18) / rows);
        for (const side of [-1, 1]) {
          for (const offset of [-0.29, 0.29]) {
            const glass = rng() < 0.65 ? 0x324963 : 0xffe3a5;
            put("box", glass, w * offset, py, side * (d * 0.5 + 0.014), w * 0.25, tall ? 0.41 : 0.48, 0.06);
            put("box", glass, side * (w * 0.5 + 0.014), py, d * offset, 0.06, tall ? 0.41 : 0.48, d * 0.25);
          }
        }
      }
      put("box", 0x33485e, 0, 0.54, d / 2 + 0.03, 0.56, 0.8, 0.07);
      if (!tall) {
        for (let i = -2; i <= 2; i++) {
          put("box", i % 2 ? district.trim : 0xf88273, i * 0.2, 0.96, d / 2 + 0.18, 0.21, 0.115, 0.42);
        }
      }
    }

    add("box", district.landmark === "gear" ? 0x267498 : district.earth, 0, -0.32, 0, 173, 0.36, 173);
    for (let i = -34; i <= 34; i += 2) {
      for (const side of [-1, 1]) {
        const color = i % 4 === 0 ? 0xf45137 : 0xffecc2;
        add("box", color, side * 33.91, 0.22, i, 0.53, 0.47, 1.97);
        add("box", color, i, 0.22, side * 33.91, 1.97, 0.47, 0.53);
      }
    }
    add("box", district.road, 0, -0.11, 0, 68.3, 0.2, 68.3);
    for (let ix = -3; ix <= 3; ix++) {
      for (let iz = -3; iz <= 3; iz++) {
        const x = ix * 9.5;
        const z = iz * 9.5;
        const plaza = ix === 0 && iz === 0;
        add("box", district.wall, x, 0.045, z, 7.86, 0.12, 7.86);
        add("box", plaza ? district.parks : district.trim, x, 0.106, z, 7.68, 0.082, 7.68);
        for (const sign of [-1, 1]) {
          add("box", 0xe9d399, x + sign * 3.7, 0.149, z, 0.05, 0.015, 6.6);
          add("box", 0xe9d399, x, 0.149, z + sign * 3.7, 6.6, 0.015, 0.05);
        }
        for (let offset = -2.7; offset <= 2.7; offset += 1.8) {
          add("box", 0xf0ceb7, x + offset, 0.006, z + 4.75, 0.55, 0.017, 0.065);
          add("box", 0xf0ceb7, x + 4.75, 0.006, z + offset, 0.065, 0.017, 0.55);
        }
        if (plaza) {
          building(-2.98, 2.87, "house", district.colors[0]);
          building(2.05, -2, "house", district.colors[1]);
          tree(1.23, -3.46, 0.86);
          continue;
        }
        const sideStreet = Math.abs(ix) === 3 || Math.abs(iz) === 3;
        for (const side of [-1, 1]) {
          const pick = rng();
          const extraClocks = district.seed === 72 ? 0.17 : 0.12;
          const heightChance = district.seed === 84 ? 0.44 : 0.26;
          let type = pick < extraClocks ? "clock" : pick < extraClocks + heightChance && !sideStreet ? "tower" : "house";
          if ((ix === 0 && iz === -1 && side === -1) || (ix === 1 && iz === 1 && side === 1)) type = "landmark";
          building(x + side * 1.77, z + between(-0.89, 0.89), type);
        }
        tree(x + between(-2.6, 2.6), z + 2.52, between(0.74, 1.1));
        add("cylinder", 0x526175, x + 3.17, 0.85, z - 2.85, 0.09, 1.48, 0.09);
        add("ball", 0xffe7b3, x + 3.17, 1.6, z - 2.85, 0.31, 0.3, 0.31);
      }
    }
    for (let i = 0; i < 34; i++) {
      const angle = (i / 34) * tau;
      const radius = between(43, 73);
      add("ball", choose([district.parks, district.earth, district.wall]), Math.sin(angle) * radius,
        -0.26, Math.cos(angle) * radius, between(7, 21), between(2, 6.8), between(7, 19));
    }
    for (let i = 0; i < 29; i++) {
      const angle = (i / 29) * tau;
      const x = Math.sin(angle) * 62;
      const z = Math.cos(angle) * 62;
      const y = between(9.5, 20);
      add("ball", 0xffeee4, x, y, z, 10, 1.65, 3.8, angle);
      add("ball", 0xfff6ef, x + 1.2, y + 0.65, z, 4.7, 2.6, 4.1, angle);
    }
    bake();
    if (!menu) {
      for (const [x, z] of [[2.89, 1.16], [-4.74, -5], [5.1, 10], [13.9, -13], [-15, 4.8], [-14, -17], [5, -23], [23, 0], [-4.7, 22]]) {
        const mesh = template.clone();
        const shade = shadow.clone();
        mesh.castShadow = false;
        scene.add(mesh, shade);
        ducks.push({ type: "duck", x, z, w: 1.52, d: 1.6, h: 1.7, mesh, shadow: shade, phase: rng() * tau, fly: 0 });
      }
    }
    return buildings;
  }

  function revealHatch(site) {
    hatch = { type: "hatch", x: site.x, z: site.z, w: 3.5, d: 3.5, h: 0.82, hp: 1, age: 0 };
    hatchGroup.position.set(hatch.x, 0.12, hatch.z);
    hatchGroup.visible = true;
    hinge.rotation.x = 0;
    beacon.position.set(hatch.x, 0.19, hatch.z);
    beacon.visible = true;
    burst(hatch.x, hatch.z, 4.5, 0x87ffdb);
    return hatch;
  }

  function releaseStreetRats(b, heavy, yaw) {
    const count = (b.type === "landmark" || heavy) && !reducedMotion ? 4 : 2;
    for (let i = 0; i < count; i++) {
      if (streetRats.length >= streetRatLimit) streetRats.shift();
      const side = i % 2 ? -1 : 1;
      const direction = yaw + side * (i < 2 ? 1.42 : 0.48) + randomBetween(-0.34, 0.34);
      streetRats.push({
        x: b.x + Math.sin(direction) * 0.92, z: b.z + Math.cos(direction) * 0.92,
        direction, speed: randomBetween(4.2, 6.7), size: randomBetween(0.67, 0.9),
        stride: randomBetween(0, tau), zig: side, age: -i * 0.043,
        life: randomBetween(1.78, 2.75)
      });
    }
  }

  function streetBlocked(x, z) {
    return buildings.some(b => b.hp > 0 && Math.abs(b.x - x) < b.w / 2 + 0.28 && Math.abs(b.z - z) < b.d / 2 + 0.28);
  }

  function drawStreetRats(dt) {
    if (!streetRats.length) return;
    let living = 0, visible = 0;
    for (const rat of streetRats) {
      rat.age += dt;
      if (rat.age >= rat.life) continue;
      streetRats[living++] = rat;
      if (rat.age < 0) continue;
      rat.direction += dt * Math.cos(rat.age * 7.5 + rat.stride) * 1.32;
      const moveX = Math.sin(rat.direction) * rat.speed * dt;
      const moveZ = Math.cos(rat.direction) * rat.speed * dt;
      if (!streetBlocked(rat.x + moveX, rat.z) && Math.abs(rat.x + moveX) < 33) rat.x += moveX;
      else rat.direction -= rat.zig * 0.91;
      if (!streetBlocked(rat.x, rat.z + moveZ) && Math.abs(rat.z + moveZ) < 33) rat.z += moveZ;
      else rat.direction += rat.zig * 0.63;
      const stride = rat.age * 27 + rat.stride;
      const bounce = reducedMotion ? 0 : Math.abs(Math.sin(stride)) * 0.17;
      const size = rat.size * Math.min(1, (rat.life - rat.age) / 0.27);
      ratPose.position.set(rat.x, 0.12 + bounce, rat.z);
      ratPose.rotation.set(reducedMotion ? 0 : Math.cos(stride) * 0.12, rat.direction, 0);
      ratPose.scale.setScalar(size);
      ratPose.updateMatrix();
      ratBodies.setMatrixAt(visible, ratPose.matrix);
      dummy.position.set(0, 0, -0.76);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, reducedMotion ? 0 : Math.sin(stride * 0.55) * 0.42, 0);
      dummy.updateMatrix();
      ratTails.setMatrixAt(visible, dummy.matrix.premultiply(ratPose.matrix));
      for (let paw = 0; paw < 4; paw++) {
        const side = paw % 2 ? 1 : -1;
        const front = paw > 1 ? 1 : -1;
        const step = reducedMotion ? 0 : Math.sin(stride) * side * front;
        dummy.position.set(side * 0.31, 0.095 + Math.max(0, step) * 0.15, front * 0.36 + 0.21 * step);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.25, 0.16, 0.42);
        dummy.updateMatrix();
        ratPaws.setMatrixAt(visible * 4 + paw, dummy.matrix.premultiply(ratPose.matrix));
      }
      visible++;
    }
    streetRats.length = living;
    ratBodies.count = ratTails.count = visible;
    ratPaws.count = visible * 4;
    ratBodies.instanceMatrix.needsUpdate = ratTails.instanceMatrix.needsUpdate = ratPaws.instanceMatrix.needsUpdate = true;
  }

  function emit(x, z, color, h, count, force) {
    for (let i = 0; i < count; i++) {
      if (debris.length >= limit) debris.shift();
      const size = randomBetween(0.12, 0.53);
      const angle = Math.random() * tau;
      const speed = randomBetween(2.3, 6.8) * force;
      debris.push({
        x: x + randomBetween(-0.7, 0.7), y: randomBetween(0.25, Math.max(0.3, h)), z: z + randomBetween(-0.67, 0.67),
        vx: Math.sin(angle) * speed, vy: randomBetween(1.7, 7.1) * force, vz: Math.cos(angle) * speed,
        spin: randomBetween(-9, 9), angle, size, color: i % 5 === 0 ? 0xffe5a0 : color,
        life: randomBetween(0.95, 2.1)
      });
    }
  }

  function crack(b) {
    const skew = Math.random() < 0.5 ? 0.12 : -0.12;
    for (const part of b.parts) {
      const { kind, index, x, y, z, sx, sy, sz, yaw, color } = part;
      dummy.position.set(x - skew * y, y * 0.89 + (x - b.x) * skew, z);
      dummy.rotation.set(0, yaw, skew);
      dummy.scale.set(sx, sy * 0.89, sz);
      dummy.updateMatrix();
      const mesh = cityMeshes[kind];
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, tint.setHex(color).multiplyScalar(0.58));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    sunlight.shadow.needsUpdate = true;
    emit(b.x, b.z, b.color, 1.8, 7, 0.62);
  }

  // Keep the original roof, trim and glass as tumbling pieces. Split solid walls into bricks.
  function scatter(b, yaw, force) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    function fragment(x, y, z, sx, sy, sz, color) {
      if (debris.length >= limit) debris.shift();
      const lateral = randomBetween(-1.9, 1.9);
      const impulse = randomBetween(1.3, 4.45) * force;
      debris.push({
        x, y, z, sx, sy, sz, color, size: Math.min(0.7, Math.max(0.16, sy)),
        spin: randomBetween(-6, 6), angle: 0, life: randomBetween(1.23, 2.07),
        vx: dx * impulse + dz * lateral + (x - b.x) * 1.6,
        vy: randomBetween(1.9, 4.6) * force,
        vz: dz * impulse - dx * lateral + (z - b.z) * 1.6
      });
    }
    for (const part of b.parts) {
      const { x, y, z, sx, sy, sz, color } = part;
      if (sx * sy * sz > 5.2) {
        const rows = Math.ceil(sy / 0.89);
        for (let row = 0; row < rows; row++) {
          for (const side of [-1, 1]) {
            fragment(x + side * sx * 0.24, 0.15 + (row + 0.5) * sy / rows, z,
              sx * 0.48, sy / rows * 0.94, sz * 0.67, color);
          }
        }
      } else if (sx + sy + sz > 0.9) {
        fragment(x, y, z, sx, sy, sz, color);
      }
    }
    for (let i = 0; i < 7; i++) {
      const angle = tau * i / 7;
      if (dust.length >= puffs.instanceMatrix.count) dust.shift();
      dust.push({ x: b.x, z: b.z, angle, size: randomBetween(0.6, 1.4) * force, age: 0 });
    }
  }

  function breakBuilding(b, heavy, yaw) {
    if (!den) releaseStreetRats(b, heavy, yaw);
    dummy.position.set(b.x, -1, b.z);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (const { kind, index } of b.parts) {
      cityMeshes[kind].setMatrixAt(index, dummy.matrix);
      cityMeshes[kind].instanceMatrix.needsUpdate = true;
    }
    sunlight.shadow.needsUpdate = true;
    const force = heavy ? 1.36 : 1;
    if (!reducedMotion) scatter(b, yaw, force);
    emit(b.x, b.z, b.color, b.h, reducedMotion ? 6 : 11, force);
    for (let i = 0; i < 5; i++) {
      const index = bases.count++;
      dummy.position.set(b.x + randomBetween(-0.96, 0.96), 0.2, b.z + randomBetween(-0.94, 0.94));
      dummy.scale.set(randomBetween(0.27, 0.75), randomBetween(0.13, 0.31), randomBetween(0.23, 0.63));
      dummy.rotation.set(0.1, randomBetween(-2, 2), 0.08);
      dummy.updateMatrix();
      bases.setMatrixAt(index, dummy.matrix);
      bases.setColorAt(index, tint.setHex(i % 2 ? b.color : 0x6c7183));
    }
    bases.instanceMatrix.needsUpdate = true;
    bases.instanceColor.needsUpdate = true;
  }

  function burst(x, z, radius, color) {
    const wave = waves[waveIndex++ % waves.length];
    wave.age = 0;
    wave.radius = radius;
    wave.ring.position.set(x, 0.167, z);
    wave.ring.material.color.setHex(color);
    wave.ring.visible = true;
  }

  function updateEffects(dt) {
    let alive = 0;
    for (const p of debris) {
      p.life -= dt;
      if (p.life <= 0) continue;
      debris[alive] = p;
      p.vy -= 20 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.angle += p.spin * dt;
      if (p.y < 0.14 + p.size * 0.5) {
        p.y = 0.14 + p.size * 0.5;
        p.vy = Math.max(0, -p.vy * 0.34);
        p.vx *= 0.79;
        p.vz *= 0.79;
        p.spin *= 0.72;
      }
      const s = p.size * Math.min(1, p.life * 4);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.angle, p.angle * 0.58, p.angle * 0.2);
      if (p.sx) dummy.scale.set(p.sx, p.sy, p.sz).multiplyScalar(Math.min(1, p.life * 3));
      else dummy.scale.set(s, s * 0.8, s * 1.29);
      dummy.updateMatrix();
      rubble.setMatrixAt(alive, dummy.matrix);
      rubble.setColorAt(alive, tint.setHex(p.color));
      alive++;
    }
    debris.length = alive;
    rubble.count = alive;
    if (rubble.count) {
      rubble.instanceMatrix.needsUpdate = true;
      rubble.instanceColor.needsUpdate = true;
    }
    let puffCount = 0;
    for (const puff of dust) {
      puff.age += dt;
      if (puff.age > 0.64) continue;
      const age = puff.age / 0.64;
      const radius = 0.4 + Math.sqrt(age) * 1.75;
      dummy.position.set(puff.x + Math.cos(puff.angle) * radius, 0.35 + age * 1.23, puff.z + Math.sin(puff.angle) * radius);
      dummy.scale.setScalar(puff.size * Math.sin(Math.PI * Math.sqrt(age)));
      dummy.updateMatrix();
      puffs.setMatrixAt(puffCount, dummy.matrix);
      puffs.setColorAt(puffCount, tint.setHex(0xffebba));
      dust[puffCount++] = puff;
    }
    dust.length = puffs.count = puffCount;
    if (puffCount) {
      puffs.instanceMatrix.needsUpdate = true;
      puffs.instanceColor.needsUpdate = true;
    }
    for (const wave of waves) {
      if (!wave.ring.visible) continue;
      wave.age += dt;
      const f = Math.min(wave.age / 0.46, 1);
      wave.ring.scale.setScalar(Math.max(0.28, Math.sqrt(f) * wave.radius));
      wave.ring.material.opacity = (1 - f) * 0.9;
      wave.ring.visible = f < 1;
    }
  }

  const menuFit = { y: 0.42, size: 0.41 };
  function fitMenu() {
    const top = container.querySelector(".menu-copy").getBoundingClientRect().bottom;
    const bottom = container.querySelector(".menu-card").getBoundingClientRect().top;
    if (top && bottom > top) {
      menuFit.y = (top + bottom) / (2 * height);
      menuFit.size = Math.min(0.5, (bottom - top) / height * 0.86);
    }
  }
  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    const dpi = Math.min(1.75, Math.sqrt(1450000 / (width * height)));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dpi));
    renderer.setSize(width, height, false);
    fitMenu();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function drawRats(t, dt) {
    for (const [i, vat] of buildings.entries()) {
      const marker = vatBeacons[i];
      marker.visible = vat.hp > 0;
      marker.position.set(vat.x, 0.19, vat.z);
      marker.scale.setScalar(1 + Math.sin(t * 5) * 0.09);
    }
    for (const rat of rats) {
      const { mesh, shade } = rat;
      if (!rat.active) {
        mesh.visible = shade.visible = false;
        continue;
      }
      if (rat.type === "boss") {
        shield.visible = rat.shield && rat.hp > 0;
        shield.position.set(rat.x, 2.17, rat.z);
        hoop.rotation.set(1.22, Math.sin(t * 2) * 0.37, 0);
      }
      if (rat.hp <= 0) {
        shade.visible = false;
        rat.tumble += dt;
        const u = Math.min(1, rat.tumble / 0.77);
        mesh.visible = !reducedMotion && u < 1;
        mesh.position.set(rat.x + Math.sin(rat.yaw) * u * 4, 0.19 + 7 * Math.sin(u * Math.PI),
          rat.z + Math.cos(rat.yaw) * u * 4);
        mesh.rotation.x = u * tau * 1.7;
        mesh.scale.setScalar(rat.scale * (1 - u * u));
        continue;
      }
      const hop = reducedMotion ? 0 : Math.abs(Math.sin(t * 8 + rat.angle)) * 0.21;
      mesh.visible = shade.visible = true;
      mesh.scale.setScalar(rat.scale);
      mesh.position.set(rat.x, 0.15 + hop, rat.z);
      mesh.rotation.set(rat.lean, rat.yaw, hop * 0.41);
      shade.position.set(rat.x, 0.165, rat.z);
    }
  }

  function signal(mesh, t, color, x, z, w, d, yaw = 0, strength = 1, fluid = false, flip = false) {
    if (w <= 0 || d <= 0) return;
    mesh.visible = true;
    mesh.position.set(x, fluid ? 0.205 : 0.162, z);
    mesh.rotation.y = yaw;
    mesh.scale.set(w, 1, d);
    const u = mesh.material.uniforms;
    u.tint.value.setHex(color);
    u.strength.value = strength;
    u.clock.value = t;
    u.fluid.value = Number(fluid);
    u.flip.value = Number(flip);
  }

  function drawFloor(fight, t) {
    for (const mesh of floorSignals) mesh.visible = false;
    if (!fight?.boss.hp) return;
    if (fight.phase === "charge" || fight.phase === "rush") {
      const { x, z, dx, dz, length, yaw } = fight.line;
      signal(chargeLane, t, 0xff6328, x + dx * length / 2, z + dz * length / 2, 4.8, length, yaw);
    }
    const warning = fight.phase === "flood-warning";
    if (!warning && fight.phase !== "pour" && fight.phase !== "drain") return;
    const { axis, center } = fight.lane;
    const full = floodHalf * 2;
    if (fight.cross) {
      signal(dryLane, t, 0x5cffe2, fight.escape.x, fight.escape.z, laneWidth, laneWidth, 0, 0.98);
    } else {
      signal(dryLane, t, 0x5cffe2, axis === "x" ? center : 0, axis === "x" ? 0 : center,
        laneWidth, full, axis === "x" ? 0 : Math.PI / 2, 0.83);
    }
    const ratio = warning ? 1 : fight.phase === "pour" ? progress(fight) : 1 - progress(fight);
    const depth = full * ratio;
    let index = 0;
    for (const stream of fight.cross ? [fight.lane, fight.cross] : [fight.lane]) {
      const sideways = stream.axis === "x";
      const flow = stream.direction * (depth / 2 - floodHalf);
      for (let i = 0; i < 3; i++) {
        if (i === stream.safe) continue;
        const lane = (i - 1) * laneWidth;
        signal(wavesOfCheese[index++], t, warning ? 0xea6b2b : 0xffb423,
          sideways ? lane : flow, sideways ? flow : lane, laneWidth, depth, sideways ? 0 : Math.PI / 2,
          1, !warning, sideways ? stream.direction < 0 : stream.direction > 0);
      }
    }
  }

  let zoom = 1;
  let centerBias = 1;
  function poseBaron(player, elapsed, dt, mode, sample) {
    const menu = mode === "menu";
    return baron.animate(player, elapsed, menu, !reducedMotion, menu ? 6.03 : 0, dt, sample);
  }

  function render(player, elapsed, dt, mode, target, shake, fight) {
    const menu = mode === "menu";
    const t = reducedMotion ? 0 : elapsed;
    shadow.position.set(player.x + 0.1, menu ? 6.19 : 0.179, player.z - 0.2);
    const narrow = camera.aspect < 0.96;
    if (menu) {
      const stageHeight = narrow ? menuFit.size : 0.727;
      const heroWidth = narrow ? 0.69 : 0.41;
      const length = Math.max(5.6 / stageHeight, 4.5 / (camera.aspect * heroWidth)) / (2 * Math.tan(camera.fov * Math.PI / 360));
      const vertical = narrow ? menuFit.y : 0.47;
      const horizontal = narrow ? 0.497 : 0.721;
      const yaw = cameraYaw + Math.sin(t * 0.46) * 0.053;
      gaze.set(player.x, 8.88, player.z);
      camera.position.copy(gaze).add(eye.set(Math.sin(yaw) * length, length * 0.117, Math.cos(yaw) * length));
      camera.setViewOffset(width, height, (0.5 - horizontal) * width, (0.5 - vertical) * height, width, height);
      mascot.scale.setScalar(0.88);
      mascot.position.set(2.33, 6.75 + Math.sin(t * 3) * 0.06, 1.21);
      mascot.rotation.y = 0.12 + Math.sin(t * 1.7) * 0.17;
      mascot.rotation.z = Math.sin(t * 3.6) * 0.091;
      if (mascotRat) {
        mascotRat.scale.setScalar(0.69);
        mascotRat.position.set(2.31, 6.18 + Math.abs(Math.sin(t * 3)) * 0.064, 1.03);
        mascotRat.rotation.set(0, 0.15 + Math.sin(t * 1.77) * 0.25, Math.sin(t * 2.2) * 0.054);
      }
    } else {
      if (hatch) {
        hatch.age += dt;
        const open = reducedMotion ? 1 : 1 - (1 - Math.min(1, hatch.age / 0.65)) ** 3;
        hinge.rotation.x = -2.13 * open;
        beacon.scale.setScalar(1 + Math.sin(t * 5) * 0.09);
      }
      if (den) {
        drawRats(t, dt);
        drawFloor(fight, t);
      } else drawStreetRats(dt);
      if (camera.view?.enabled) camera.clearViewOffset();
      for (const duck of ducks) {
        const phase = duck.phase;
        const flying = duck.fly > 0;
        const hop = flying ? Math.abs(Math.sin(duck.fly * 9.6)) * 1.44 : 0.057 * Math.sin(t * 3.4 + phase);
        duck.mesh.position.set(duck.x, 0.797 + hop, duck.z);
        duck.mesh.rotation.set(flying && !reducedMotion ? duck.fly * 8.8 : 0, flying ? duck.yaw : 0.32 + Math.sin(t * 1.15 + phase) * 0.46, Math.sin(t * 2.7 + phase) * 0.09);
        duck.shadow.position.set(duck.x, 0.176, duck.z);
        duck.shadow.scale.setScalar(0.66 - hop * 0.16);
      }
      const nextZoom = !fight ? 1 : narrow ? Math.max(1.17, Math.min(1.63, 0.72 / camera.aspect)) : 1.15;
      const nextBias = fight?.phase === "decoys" || fight?.phase === "shuffle" ? (narrow ? 0.54 : 0.7) : 1;
      const blend = needsCameraSnap || reducedMotion ? 1 : 1 - Math.exp(-5.8 * dt);
      zoom += (nextZoom - zoom) * blend;
      centerBias += (nextBias - centerBias) * blend;
      const distance = (narrow ? 20.8 : 14) * zoom;
      const rise = (narrow ? 22.3 : 17.2) * zoom;
      if (needsCameraSnap) {
        smoothedPosition.set(player.x, 0, player.z);
        needsCameraSnap = false;
      } else {
        smoothedPosition.lerp(point.set(player.x, 0, player.z), 1 - Math.exp(-11 * dt));
      }
      gaze.copy(smoothedPosition).multiplyScalar(centerBias);
      gaze.y = 1.69;
      const wobble = reducedMotion ? 0 : shake;
      camera.position.copy(gaze).add(eye.set(
        screenDown[0] * distance + Math.sin(elapsed * 48) * wobble,
        rise + Math.sin(elapsed * 37) * wobble * 0.58,
        screenDown[1] * distance + Math.cos(elapsed * 44) * wobble
      ));
    }
    sky.position.copy(camera.position);
    camera.lookAt(gaze);
    chargedRing.visible = !menu && player.charged;
    if (chargedRing.visible) {
      chargedRing.position.set(player.x, 0.192, player.z);
      chargedRing.scale.setScalar(1 + Math.sin(t * 8.5) * 0.12);
    }
    mark.visible = Boolean(target) && !menu;
    if (mark.visible) {
      mark.position.set(target.x, 0.177, target.z);
      mark.scale.set(target.w * 0.57 + 0.16, target.d * 0.59 + 0.15, 1);
      mark.material.color.setHex(player.charged || target.type === "duck" || target.type === "waypoint" || target.type === "hatch" ? 0x82f8e9 : 0xffdb6c);
    }
    updateEffects(dt);
    renderer.render(scene, camera);
  }

  function screenPoint(x, y, z) {
    point.set(x, y, z).project(camera);
    return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2, visible: point.z < 1 && point.z > -1 };
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const bounds = new THREE.Box3();
  const contact = new THREE.Vector3();
  function aimRay(clientX, clientY) {
    pointer.set(clientX * 2 / width - 1, 1 - clientY * 2 / height);
    ray.setFromCamera(pointer, camera);
  }
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.14);
  function pickGround(clientX, clientY) {
    aimRay(clientX, clientY);
    if (!ray.ray.intersectPlane(floor, contact)) return null;
    return { x: contact.x, z: contact.z };
  }
  function pickTarget(clientX, clientY) {
    aimRay(clientX, clientY);
    let nearest;
    let depth = Infinity;
    const candidates = hatch ? [hatch, ...ducks] : [...buildings, ...ducks, ...rats];
    for (const b of candidates) {
      if (b.hp <= 0 || b.active === false || b.fly > 0) continue;
      const extra = b.type === "duck" ? 0.27 : 0.085;
      bounds.min.set(b.x - b.w / 2 - extra, 0, b.z - b.d / 2 - extra);
      bounds.max.set(b.x + b.w / 2 + extra, b.h + 0.57, b.z + b.d / 2 + extra);
      if (ray.ray.intersectBox(bounds, contact)) {
        const d = camera.position.distanceToSquared(contact);
        if (d < depth) {
          depth = d;
          nearest = b;
        }
      }
    }
    return nearest;
  }
  return {
    load, enterDen, revealHatch, rats, resize, fitMenu, poseBaron,
    deflectGlove: baron.deflect, render, screenPoint, pickTarget, pickGround, breakBuilding, crack, burst, ducks
  };
}
