function texture(T, width, height, paint, colorSpace = T.SRGBColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = colorSpace;
  map.anisotropy = 4;
  return map;
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createChurchStreetSurfaces(T) {
  const random = seededRandom(27);
  const asphalt = texture(T, 512, 512, (ctx, size) => {
    ctx.fillStyle = '#505963';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9500; i++) {
      const shade = 42 + Math.floor(random() * 94);
      ctx.fillStyle = `rgba(${shade},${shade + 5},${shade + 10},.48)`;
      ctx.fillRect(random() * size, random() * size, .5 + random() * 3, .6 + random() * 2.2);
    }

    for (let i = 0; i < 19; i++) {
      let x = random() * size;
      let y = random() * size;
      const heading = random() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let joint = 0; joint < 6; joint++) {
        const angle = heading + (random() - .5) * 2;
        const length = 3 + random() * 11;
        x += Math.cos(angle) * length;
        y += Math.sin(angle) * length;
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = .65 + random() * 1.28;
      ctx.strokeStyle = i % 3 === 0 ? '#343941' : '#272c34';
      ctx.stroke();
    }
  });

  const wetness = texture(T, 256, 256, (ctx, size) => {
    ctx.fillStyle = '#dedede';
    ctx.fillRect(0, 0, size, size);
    for (const [x, y, r] of [[34, 86, 30], [94, 189, 43], [175, 65, 32], [205, 181, 42], [124, 103, 22]]) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, '#242424');
      gradient.addColorStop(.55, '#646464');
      gradient.addColorStop(1, '#dedede00');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, T.NoColorSpace);
  for (const map of [asphalt, wetness]) map.wrapS = map.wrapT = T.RepeatWrapping;

  const brick = texture(T, 512, 512, (ctx, width, height) => {
    ctx.fillStyle = '#635854';
    ctx.fillRect(0, 0, width, height);
    const course = 8;
    const brickWidth = width / 25;
    for (let row = 0; row < 55; row++) {
      const y = 6 + row * course;
      for (let col = -1; col < 25; col++) {
        const x = (col + (row % 2) * .5) * brickWidth;
        const shade = Math.floor(random() * 29);
        ctx.fillStyle = `rgb(${101 + shade},${53 + shade},${43 + shade})`;
        ctx.fillRect(x + .65, y, brickWidth - 1.3, course - .9);
        ctx.fillStyle = '#ecd0ad25';
        ctx.fillRect(x + 1.4, y + .6, brickWidth - 2.6, .9);
      }
    }
    ctx.fillStyle = '#89817a';
    ctx.fillRect(0, 446, width, 66);
    ctx.fillStyle = '#aaa093';
    ctx.fillRect(0, 446, width, 3);
    ctx.fillStyle = '#45434a';
    ctx.fillRect(0, 0, width, 6);
    for (let i = 0; i < 3900; i++) {
      ctx.fillStyle = i % 2 ? '#21150f28' : '#e6c3a21c';
      ctx.fillRect(random() * width, random() * height, .35 + random() * 3, .5 + random() * 1.7);
    }
  });

  return {
    paving: new T.MeshStandardMaterial({
      name: 'Church Street wet asphalt',
      map: asphalt, roughnessMap: wetness, roughness: .72, metalness: .06,
      bumpMap: asphalt, bumpScale: .065
    }),
    masonry: new T.MeshStandardMaterial({
      name: 'ACME weathered brick', map: brick, roughness: .86, bumpMap: brick, bumpScale: .055
    })
  };
}

export function addChurchStreetDocks({ T, group, ox, walls }) {
  const doorMap = texture(T, 256, 256, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, '#61666c');
    gradient.addColorStop(.35, '#8b8b87');
    gradient.addColorStop(1, '#57575a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      ctx.fillStyle = '#272b31';
      ctx.fillRect(0, y, size, 1);
      ctx.fillStyle = '#d2c6b86b';
      ctx.fillRect(0, y + 1, size, .85);
    }
  });
  const reflectionMap = texture(T, 64, 128, (ctx, w, h) => {
    ctx.scale(1, 2);
    const gradient = ctx.createRadialGradient(w / 2, h / 4, 0, w / 2, h / 4, w / 2);
    gradient.addColorStop(0, '#ffc475df');
    gradient.addColorStop(.3, '#f6a75889');
    gradient.addColorStop(.72, '#f18c4c33');
    gradient.addColorStop(1, '#f18c4c00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h / 2);
  });
  const signMap = texture(T, 512, 160, (ctx, w, h) => {
    ctx.font = '900 italic 130px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#29191b';
    ctx.fillText('ACME', w / 2 + 4, h / 2 + 9);
    ctx.fillStyle = '#e35359';
    ctx.fillText('ACME', w / 2, h / 2);
  });
  const mat = (color, roughness = .7) => new T.MeshStandardMaterial({ color, roughness });
  const rubber = mat(0x29292b, .94);
  const steel = mat(0x55585d, .54);
  const yellow = mat(0xdfa529, .67);
  const door = new T.MeshStandardMaterial({ map: doorMap, roughness: .65, metalness: .14 });
  const bulb = new T.MeshStandardMaterial({ color: 0xffe4b0, emissive: 0xffb560, emissiveIntensity: 2.75 });
  const reflection = new T.MeshBasicMaterial({
    map: reflectionMap, transparent: true, opacity: .58, depthWrite: false,
    blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1
  });
  const mount = (object, z) => {
    const wall = walls.reduce((closest, entry) => (
      Math.abs(entry.mesh.position.z - z) < Math.abs(closest.mesh.position.z - z) ? entry : closest
    ));
    group.add(object);
    group.updateMatrixWorld(true);
    wall.mesh.attach(object);
    return wall;
  };
  const box = (parent, w, h, d, x, y, z, material) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
  };
  const sign = new T.Mesh(new T.PlaneGeometry(5.8, 1.8), new T.MeshBasicMaterial({
    map: signMap, transparent: true, depthWrite: false
  }));
  sign.position.set(ox - 30.24, 5.65, -66.6);
  sign.rotation.y = -Math.PI / 2;
  mount(sign, -66.6);

  const bays = [-74, -59].map(z => {
    const assembly = new T.Group();
    assembly.position.set(ox - 30.24, 0, z);
    const shutter = new T.Mesh(new T.PlaneGeometry(3.75, 3.06), door);
    shutter.position.set(-.08, 2.44, 0);
    shutter.rotation.y = -Math.PI / 2;
    shutter.receiveShadow = true;
    assembly.add(shutter);
    for (const end of [-1, 1]) {
      box(assembly, .45, 3.25, .19, -.19, 2.48, end * 1.98, rubber);
      box(assembly, .32, .44, .26, -.91, 1.12, end * 1.28, rubber);
      box(assembly, .18, 1.06, .20, -1.18, .53, end * 2.23, yellow);
    }
    box(assembly, .58, .26, 4.22, -.21, 4.13, 0, rubber);
    box(assembly, .37, .24, .72, -.38, 4.52, 0, steel);
    box(assembly, .26, .07, .56, -.46, 4.37, 0, bulb);
    const wall = mount(assembly, z);

    const lamp = new T.SpotLight(0xffb966, 175, 19, .85, .72, 2);
    lamp.position.set(ox - 30.92, 4.36, z);
    lamp.target.position.set(ox - 35.4, .12, z);
    group.add(lamp, lamp.target);
    const glow = new T.Mesh(new T.PlaneGeometry(6.5, 3.2), reflection);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(ox - 34.3, .072, z);
    glow.userData.guide = true;
    group.add(glow);
    return { wall, lamp, glow };
  });
  return {
    sign,
    update(powered) {
      bulb.emissiveIntensity = powered ? 2.75 : 0;
      bulb.color.setHex(powered ? 0xffe4b0 : 0x555459);
      for (const { wall, lamp, glow } of bays) {
        const working = powered && !wall.broken;
        lamp.intensity = working ? 175 : 0;
        glow.visible = working;
      }
    }
  };
}
