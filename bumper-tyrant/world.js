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
export const startAngle = -2.52;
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
  scene.fog = new THREE.Fog(0xa2d3e4, 36, 91);
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 120);

  scene.add(new THREE.HemisphereLight(0xfff4df, 0x91a9ca, 2.06));
  const sunlight = new THREE.DirectionalLight(0xffe8c0, 2.2);
  sunlight.position.set(-22, 35, 12);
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
    gem: new THREE.OctahedronGeometry(0.5)
  };
  const matte = new THREE.MeshLambertMaterial();
  const robotMaterials = new Map();
  const city = new THREE.Group();
  scene.add(city);
  let cityMeshes = {};
  let buildings = [];
  let width = 1;
  let height = 1;
  let needsCameraSnap = true;

  function mesh(kind, color, x, y, z, sx, sy, sz, parent, glow = false) {
    const key = color + ":" + glow;
    if (!robotMaterials.has(key)) {
      robotMaterials.set(key, new THREE.MeshPhongMaterial({
        color, shininess: 38, emissive: glow ? color : 0, emissiveIntensity: glow ? 0.33 : 0
      }));
    }
    const part = new THREE.Mesh(shapes[kind], robotMaterials.get(key));
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    parent.add(part);
    return part;
  }

  const mech = new THREE.Group();
  const body = new THREE.Group();
  const teal = 0x158f94;
  const lightTeal = 0x50cabb;
  const bronze = 0xd39145;
  const gold = 0xffc75e;
  const pink = 0xf06470;
  const dark = 0x172638;
  const cream = 0xffedbd;
  scene.add(mech);
  mech.add(body);

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.58, 1.08, 0);
    mesh("round", dark, 0, -0.16, 0, 0.66, 0.83, 0.68, leg);
    mesh("cylinder", bronze, 0, -0.24, 0.35, 0.47, 0.17, 0.47, leg).rotation.x = Math.PI / 2;
    mesh("round", teal, 0, -0.72, 0.17, 0.88, 0.48, 1.22, leg);
    mesh("round", bronze, 0, -0.71, 0.58, 0.81, 0.27, 0.34, leg);
    mech.add(leg);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(side * 1.19, 2.51, -0.03);
    mesh("ball", bronze, 0, 0, 0, 0.66, 0.75, 0.71, arm);
    mesh("round", teal, side * 0.12, -0.37, 0, 0.62, 0.89, 0.58, arm);
    mesh("round", dark, side * 0.12, -0.84, 0.11, 0.65, 0.57, 0.65, arm);
    mesh("round", bronze, side * 0.12, -0.93, 0.24, 0.55, 0.25, 0.48, arm);
    body.add(arm);
    arms.push(arm);
  }

  mesh("round", dark, 0, 1.36, 0, 1.73, 0.63, 1.34, body);
  mesh("round", teal, 0, 2.17, 0, 2.17, 1.39, 1.52, body);
  mesh("round", lightTeal, 0, 2.37, 0.72, 1.68, 0.75, 0.24, body);
  mesh("round", dark, 0, 2.41, 0.87, 0.97, 0.27, 0.11, body);
  for (let i = -1; i <= 1; i++) {
    mesh("ball", i ? cream : pink, i * 0.25, 2.41, 0.94, 0.12, 0.12, 0.075, body, true);
  }
  mesh("cylinder", bronze, 0, 2.92, 0, 0.9, 0.31, 0.9, body);

  const head = new THREE.Group();
  head.position.set(0, 3.61, 0.03);
  body.add(head);
  mesh("round", teal, 0, 0, 0, 1.8, 1.27, 1.37, head);
  mesh("round", cream, 0, -0.04, 0.63, 1.53, 0.99, 0.25, head);
  mesh("round", dark, 0, 0.44, 0.26, 1.84, 0.18, 1.37, head);
  mesh("round", gold, 0, 0.58, -0.05, 1.67, 0.17, 1.22, head);
  for (const side of [-1, 1]) {
    mesh("cylinder", bronze, side * 0.95, -0.04, -0.02, 0.48, 0.2, 0.48, head).rotation.z = Math.PI / 2;
    mesh("round", dark, side * 0.37, 0.12, 0.78, 0.34, 0.27, 0.12, head);
    mesh("ball", 0xfff9d3, side * 0.35, 0.13, 0.852, 0.12, 0.13, 0.045, head, true);
    mesh("round", dark, side * 0.37, 0.33, 0.78, 0.44, 0.115, 0.14, head).rotation.z = side * 0.21;
    mesh("round", dark, side * 0.24, -0.28, 0.817, 0.47, 0.15, 0.16, head).rotation.z = side * 0.19;
    mesh("round", dark, side * 0.48, -0.224, 0.82, 0.21, 0.16, 0.15, head).rotation.z = side * 0.58;
    mesh("round", bronze, side * 0.61, 0.74, 0.34, 0.27, 0.31, 0.28, head).rotation.z = -side * 0.14;
  }
  mesh("round", bronze, 0, -0.09, 0.801, 0.26, 0.22, 0.25, head);
  mesh("gem", pink, 0, 0.74, 0.37, 0.5, 0.43, 0.32, head, true);

  const crank = new THREE.Group();
  crank.position.set(0, 2.16, -0.93);
  body.add(crank);
  mesh("cylinder", gold, 0, 0, -0.02, 0.5, 0.51, 0.5, crank).rotation.x = Math.PI / 2;
  mesh("round", gold, 0, 0, -0.29, 1.08, 0.27, 0.23, crank);
  for (const side of [-1, 1]) {
    mesh("round", gold, side * 0.49, 0.22, -0.29, 0.27, 0.54, 0.23, crank);
    mesh("ball", pink, side * 0.49, 0.49, -0.29, 0.32, 0.32, 0.32, crank);
  }

  const launcher = new THREE.Group();
  launcher.position.set(0, 1.46, 0.86);
  body.add(launcher);
  mesh("cylinder", bronze, 0, 0, 0.05, 1.1, 0.25, 1.1, launcher).rotation.x = Math.PI / 2;
  mesh("cylinder", dark, 0, 0, 0.19, 0.82, 0.12, 0.82, launcher).rotation.x = Math.PI / 2;
  const coilPoints = [];
  for (let i = 0; i <= 72; i++) {
    const angle = (i / 72) * tau * 4.5;
    coilPoints.push(new THREE.Vector3(Math.cos(angle) * 0.3, Math.sin(angle) * 0.3, i / 72));
  }
  const spring = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 72, 0.065, 6, false),
    new THREE.MeshPhongMaterial({ color: 0xffd173, shininess: 65 })
  );
  spring.position.z = 0.24;
  launcher.add(spring);
  const bumper = new THREE.Group();
  launcher.add(bumper);
  mesh("round", pink, 0, 0, 0.11, 1.14, 0.91, 0.55, bumper);
  mesh("round", gold, 0, 0, 0.295, 1.17, 0.26, 0.25, bumper);
  mesh("round", cream, 0, 0, 0.43, 0.68, 0.19, 0.115, bumper);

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
  const rubble = new THREE.InstancedMesh(shapes.box, matte, limit);
  rubble.count = 0;
  rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rubble.frustumCulled = false;
  scene.add(rubble);

  function clearEffects() {
    debris.length = 0;
    rubble.count = 0;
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
  }

  function load(district) {
    clearEffects();
    clearCity();
    mark.visible = false;
    needsCameraSnap = true;
    renderer.setClearColor(district.sky);
    scene.fog.color.setHex(district.sky);
    const rng = seededRandom(district.seed);
    const parts = {};
    const between = (lo, hi) => lo + rng() * (hi - lo);
    const choose = (values) => values[Math.floor(rng() * values.length)];

    function add(kind, color, x, y, z, sx, sy, sz, yaw = 0, owner = null) {
      const batch = parts[kind] ?? (parts[kind] = []);
      if (owner) owner.parts.push({ kind, index: batch.length });
      batch.push({ color, x, y, z, sx, sy, sz, yaw });
    }
    function tree(x, z, scale = 1) {
      add("cylinder", 0x684f50, x, 0.65 * scale, z, 0.34 * scale, 1.3 * scale, 0.34 * scale);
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
        put("ball", 0xfff1bd, 0, 2.65, 0, 0.52, 0.59, 0.52);
        put("gem", 0x7df8e3, 0, 3.15, 0, 0.41, 0.57, 0.41, 0.4);
        return;
      }
      put("box", color, 0, h * 0.5 + 0.13, 0, w, h, d);
      put("round", district.trim, 0, h + 0.15, 0, w + 0.16, 0.26, d + 0.12);
      if (tall) {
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

    add("box", district.earth, 0, -0.26, 0, 173, 0.36, 173);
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
          building(-2, -1.47, "house", district.colors[0]);
          building(2.05, -2, "house", district.colors[1]);
          tree(2.66, 2.71, 0.94);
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
    for (let i = 0; i < 15; i++) {
      const angle = (i / 15) * tau;
      const x = Math.sin(angle) * 62;
      const z = Math.cos(angle) * 62;
      const y = between(10, 23);
      add("ball", 0xffeee4, x, y, z, 10, 1.65, 3.8, angle);
      add("ball", 0xfff6ef, x + 1.2, y + 0.65, z, 4.7, 2.6, 4.1, angle);
    }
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
      cityMeshes[name] = instances;
      city.add(instances);
    }
    return buildings;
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

  function breakBuilding(b, heavy) {
    dummy.position.set(b.x, -1, b.z);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (const { kind, index } of b.parts) {
      cityMeshes[kind].setMatrixAt(index, dummy.matrix);
      cityMeshes[kind].instanceMatrix.needsUpdate = true;
    }
    emit(b.x, b.z, b.color, b.h, reducedMotion ? 8 : heavy ? 27 : 18, heavy ? 1.3 : 1);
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
      p.vy -= 16 * dt;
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
      dummy.scale.set(s, s * 0.8, s * 1.29);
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
    for (const wave of waves) {
      if (!wave.ring.visible) continue;
      wave.age += dt;
      const f = Math.min(wave.age / 0.46, 1);
      wave.ring.scale.setScalar(Math.max(0.28, Math.sqrt(f) * wave.radius));
      wave.ring.material.opacity = (1 - f) * 0.9;
      wave.ring.visible = f < 1;
    }
  }

  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    const dpi = width * height > 1600000 ? 1 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dpi));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function render(player, elapsed, dt, mode, target, shake) {
    const menu = mode === "menu";
    const stride = reducedMotion ? 0 : Math.min(player.speed / 8, 1);
    mech.position.set(player.x, 0.13, player.z);
    mech.rotation.y = player.visualAngle;
    body.position.y = (reducedMotion ? 0 : Math.sin(elapsed * 4.2 + player.walk * 2) * 0.047) + stride * 0.07;
    body.rotation.x = player.extension * 0.11;
    head.rotation.y = menu && !reducedMotion ? Math.sin(elapsed * 1.8) * 0.14 : 0;
    crank.rotation.z = -player.walk * 0.68 + (menu && !reducedMotion ? elapsed * 0.7 : 0);
    for (let i = 0; i < 2; i++) {
      const swing = Math.sin(player.walk + i * Math.PI) * stride;
      legs[i].rotation.x = swing * 0.59;
      arms[i].rotation.x = -swing * 0.52 - player.extension * 0.24;
    }
    spring.scale.z = 0.46 + 3.1 * player.extension;
    bumper.position.z = 0.29 + spring.scale.z;
    bumper.scale.setScalar(1 + player.extension * (player.heavy ? 0.57 : 0.15));
    shadow.position.set(player.x + 0.22, 0.163, player.z - 0.25);

    const narrow = camera.aspect < 1;
    const distance = menu ? (narrow ? 12.7 : 13.6) : (narrow ? 14.9 : 16.5);
    const rise = menu ? (narrow ? 7.7 : 7.7) : (narrow ? 13.6 : 14.7);
    if (needsCameraSnap || menu) {
      smoothedPosition.set(player.x, 0, player.z);
      needsCameraSnap = false;
    } else {
      smoothedPosition.lerp(point.set(player.x, 0, player.z), 1 - Math.exp(-10 * dt));
    }
    gaze.copy(smoothedPosition);
    gaze.y = menu ? (narrow ? 1.7 : 1.95) : 0.7;
    if (menu && !narrow) {
      const drift = Math.min(6.6, camera.aspect * 2.83);
      gaze.x -= screenRight[0] * drift;
      gaze.z -= screenRight[1] * drift;
    }
    const wobble = reducedMotion ? 0 : shake;
    camera.position.copy(gaze).add(eye.set(
      screenDown[0] * distance + Math.sin(elapsed * 48) * wobble,
      rise + Math.sin(elapsed * 37) * wobble * 0.58,
      screenDown[1] * distance + Math.cos(elapsed * 44) * wobble
    ));
    camera.lookAt(gaze);
    mark.visible = Boolean(target) && !menu;
    if (mark.visible) {
      mark.position.set(target.x, 0.177, target.z);
      mark.scale.set(target.w * 0.57 + 0.16, target.d * 0.59 + 0.15, 1);
      mark.material.color.setHex(player.heavy ? 0x82f8e9 : 0xffdb6c);
    }
    updateEffects(dt);
    renderer.render(scene, camera);
  }

  function screenPoint(x, y, z) {
    point.set(x, y, z).project(camera);
    return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2, visible: point.z < 1 && point.z > -1 };
  }

  return { load, resize, render, screenPoint, breakBuilding, emit, burst };
}
