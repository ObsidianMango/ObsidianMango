// The light captures were ray-traced in the tray's actual studio. Screen-space
// normals index them; object-space coordinates index material inclusions as it rolls.
const C = 0.97029573;
const S = 0.24192190;
const GRID = 64;
const SLICE = GRID * GRID;
const HALF_GRID = (GRID - 1) * 0.5;
const saturate = x => Math.max(0, Math.min(1, x));
const noise = new Uint8Array(GRID ** 3);
let seed = 23031;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
for (let i = 0; i < noise.length; i++) noise[i] = random() * 255;

// Spherical air pockets are intersected analytically, including through the gel lens.
const bubbles = [];
for (let i = 0; i < 32; i++) {
  let x, y, z;
  do {
    x = random()*2-1;
    y = random()*2-1;
    z = random()*2-1;
  } while (x*x+y*y+z*z > 0.72);
  const radius = i < 6 ? 0.036+0.028*random() : 0.012+0.023*random();
  bubbles.push(x,y,z,radius);
}
const air = new Float32Array(bubbles);

// The coloured glass cane has a continuous cross-section and rounded ends.
const bands = [
  [-1,[226,164,85]],[-0.82,[216,143,66]],[-0.72,[233,210,159]],
  [-0.60,[204,219,183]],[-0.51,[42,126,154]],[-0.32,[29,101,139]],
  [-0.22,[51,161,163]],[0.34,[46,175,166]],[0.49,[39,129,160]],
  [0.70,[116,185,199]],[0.82,[213,225,195]],[1,[168,198,185]],
];
const cane = new Float32Array(256*3);
for (let i = 0, stop = 0; i < 256; i++) {
  const t = 2*i/255-1;
  while (stop+2 < bands.length && t > bands[stop+1][0]) stop++;
  const [a,b] = [bands[stop],bands[stop+1]];
  const blend = saturate((t-a[0])/(b[0]-a[0]));
  for (let k=0;k<3;k++) cane[i*3+k] = a[1][k]*(1-blend)+b[1][k]*blend;
}

function inverseRotation([x, y, z, w]) {
  return [
    1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y),
    2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x),
    2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y),
  ];
}

export class BallSurface {
  constructor() {
    this.size = 0;
    this.geometryKey = "";
  }

  prepare(ball, capture, size, span) {
    const { scaleX, scaleY, scaleZ, axisX, axisY, flatten, pressX, pressY } = ball;
    const key = [size, ball.material.id, scaleX, scaleY, scaleZ, axisX, axisY,
      flatten, pressX, pressY].map(v => typeof v === "number" ? Math.round(v*950) : v).join("/");
    if (key === this.geometryKey) return;
    this.geometryKey = key;
    if (size !== this.size) {
      this.size = size;
      this.geometry = new Float32Array(size*size*6);
      this.base = new Uint8ClampedArray(size*size*4);
      this.rgba = new Uint8ClampedArray(size*size*4);
    }
    this.base.fill(0);
    const invX = 1/scaleX, invY = 1/scaleY, invZ = 1/scaleZ;
    const rayX = -S*axisY*invX, rayY = -S*axisX*invY, rayZ = C*invZ;
    const aa = rayX*rayX + rayY*rayY + rayZ*rayZ;
    const eta = ball.material.id === "marble" ? 1/1.51 : 1/1.44;
    const { data, width } = capture;
    const capRadius = width / 2.08 - 1.2;
    for (let py = 0; py < size; py++) {
      const up = (1 - 2*(py+0.5)/size)*span;
      for (let px = 0; px < size; px++) {
        const right = (2*(px+0.5)/size - 1)*span;
        const ox = (right*axisX + up*C*axisY)*invX;
        const oy = (-right*axisY + up*C*axisX)*invY;
        const oz = up*S*invZ;
        const bb = ox*rayX + oy*rayY + oz*rayZ;
        const cc = ox*ox + oy*oy + oz*oz - 1;
        const disc = bb*bb - aa*cc;
        if (disc <= 0) continue;
        const hit = (Math.sqrt(disc) - bb)/aa;
        const lx = ox+hit*rayX, ly = oy+hit*rayY, lz = oz+hit*rayZ;
        const wx = lx*axisX - ly*axisY, wy = lx*axisY + ly*axisX;
        let nx = lx*invX*axisX - ly*invY*axisY;
        let ny = lx*invX*axisY + ly*invY*axisX;
        let nz = lz*invZ;

        // A thumb depresses the top locally, shifting reflected light into the dimple.
        if (flatten > 0.007 && lz > 0) {
          const dx = wx-pressX, dy = wy-pressY;
          const dent = Math.max(0, flatten) * 4.1 * Math.exp(-(dx*dx+dy*dy)*5.6) * lz;
          nx -= dx*dent;
          ny -= dy*dent;
        }
        const invNormal = 1/Math.sqrt(nx*nx + ny*ny + nz*nz);
        nx *= invNormal; ny *= invNormal; nz *= invNormal;
        const u = width*0.5-0.5 + nx*capRadius;
        const v = width*0.5-0.5 - (ny*C+nz*S)*capRadius;
        const x0 = Math.floor(u), y0 = Math.floor(v), tx = u-x0, ty = v-y0;
        const a = (x0+y0*width)*4, b = a+width*4;
        const pixel = px + py*size;
        const offset = pixel*4;
        for (let channel=0; channel<3; channel++) {
          const upper = data[a+channel]*(1-tx) + data[a+4+channel]*tx;
          const lower = data[b+channel]*(1-tx) + data[b+4+channel]*tx;
          this.base[offset+channel] = upper*(1-ty) + lower*ty;
        }
        this.base[offset+3] = 255*saturate(disc*size*0.34/aa);
        const g = pixel*6;
        this.geometry[g] = wx; this.geometry[g+1] = wy; this.geometry[g+2] = lz;
        // Refract on entry, then intersect the far side to find the interior chord.
        const cosine = Math.max(0, -S*ny+C*nz);
        const bend = eta*cosine - Math.sqrt(1-eta*eta*(1-cosine*cosine));
        const dx = bend*nx, dy = eta*S+bend*ny, dz = -eta*C+bend*nz;
        const hx = (dx*axisX+dy*axisY)*invX, hy = (-dx*axisY+dy*axisX)*invY, hz = dz*invZ;
        const length = Math.max(0, -2*(lx*hx+ly*hy+lz*hz)/(hx*hx+hy*hy+hz*hz));
        this.geometry[g+3] = length*(hx*axisX-hy*axisY);
        this.geometry[g+4] = length*(hx*axisY+hy*axisX);
        this.geometry[g+5] = length*hz;
      }
    }
  }

  paint(ball, capture, size, span) {
    this.prepare(ball, capture, size, span);
    const id = ball.material.id;
    const transparent = id === "jelly" || id === "marble";
    const m = inverseRotation(ball.spin);
    const geo = this.geometry, base = this.base, rgba = this.rgba;
    rgba.set(base);
    const glass = id === "marble";
    const rubber = id === "rubber";
    const hx=-0.28, hy=0.10, hz=0.955;
    const lightX=m[0]*hx+m[1]*hy+m[2]*hz;
    const lightY=m[3]*hx+m[4]*hy+m[5]*hz;
    const lightZ=m[6]*hx+m[7]*hy+m[8]*hz;

    for (let i=0, g=0; i<rgba.length; i+=4, g+=6) {
      if (!base[i+3]) continue;
      const wx=geo[g], wy=geo[g+1], wz=geo[g+2];
      const x=m[0]*wx+m[1]*wy+m[2]*wz, y=m[3]*wx+m[4]*wy+m[5]*wz, z=m[6]*wx+m[7]*wy+m[8]*wz;
      if (transparent) {
        const ex=geo[g+3], ey=geo[g+4], ez=geo[g+5];
        const dx=m[0]*ex+m[1]*ey+m[2]*ez;
        const dy=m[3]*ex+m[4]*ey+m[5]*ez;
        const dz=m[6]*ex+m[7]*ey+m[8]*ez;
        const luminance = (base[i]*0.21 + base[i+1]*0.72 + base[i+2]*0.07)/255;
        const transmission = saturate((0.94-luminance)*3.3);
        if (glass) {
          // Locate intersections with the curved ribbon and resolve the colour
          // at each crossing. The glass reflections remain in front of the cane.
          const count=10, twist=3.05;
          const d0=0.63*x+0.77*z, dd=0.63*dx+0.77*dz;
          const s0=0.77*x-0.63*z, ds=0.77*dx-0.63*dz;
          const angle=twist*d0+0.43, delta=twist*dd/count;
          const co=Math.cos(delta), si=Math.sin(delta);
          let cos=Math.cos(angle), sin=Math.sin(angle);
          let u=s0*cos+y*sin, v=-s0*sin+y*cos;
          let previous=v-0.18*u*u-0.07*d0;
          let through=1, red=0, green=0, blue=0;
          for (let j=1; j<=count; j++) {
            const t=j/count;
            const nextCos=cos*co-sin*si;
            sin=sin*co+cos*si;
            cos=nextCos;
            const side=s0+ds*t, lateral=y+dy*t, depth=d0+dd*t;
            u=side*cos+lateral*sin;
            v=-side*sin+lateral*cos;
            const f=v-0.18*u*u-0.07*depth;
            if (previous*f < 0) {
              const hit=(j-1+previous/(previous-f))/count;
              const depthHit=d0+dd*hit;
              const angleHit=twist*depthHit+0.43;
              const ch=Math.cos(angleHit), sh=Math.sin(angleHit);
              const shPos=s0+ds*hit, yh=y+dy*hit;
              const across=shPos*ch+yh*sh;
              const width=0.70*Math.sqrt(Math.max(0,1-(depthHit/0.90)**2));
              const edge=saturate((width-Math.abs(across))*size*0.45);
              if (edge>0) {
                const normalSide=-sh-0.36*across*ch;
                const normalY=ch-0.36*across*sh;
                const normalD=-twist*across-0.07;
                const nx=0.77*normalSide+0.63*normalD;
                const nz=-0.63*normalSide+0.77*normalD;
                const facing=Math.abs(nx*lightX+normalY*lightY+nz*lightZ)/Math.sqrt(nx*nx+normalY*normalY+nz*nz);
                const brightness=0.73+facing*0.31;
                const index=Math.round(saturate(across/width*0.5+0.5)*255)*3;
                const weight=through*edge*(0.57+0.19*facing);
                red+=cane[index]*brightness*weight;
                green+=cane[index+1]*brightness*weight;
                blue+=cane[index+2]*brightness*weight;
                through-=weight;
              }
            }
            previous=f;
          }
          const keep=1-(1-through)*transmission;
          rgba[i]=base[i]*keep+red*transmission;
          rgba[i+1]=base[i+1]*keep+green*transmission;
          rgba[i+2]=base[i+2]*keep+blue*transmission;
        } else {
          const length2=dx*dx+dy*dy+dz*dz;
          for (let b=0; b<air.length; b+=4) {
            const bx=air[b]-x, by=air[b+1]-y, bz=air[b+2]-z;
            const radius=air[b+3], rr=radius*radius;
            const t=(bx*dx+by*dy+bz*dz)/length2;
            if (t<=0 || t>=1) continue;
            const qx=t*dx-bx, qy=t*dy-by, qz=t*dz-bz;
            const h=rr-qx*qx-qy*qy-qz*qz;
            if (h<=0) continue;
            const edge=saturate(h/radius*size*0.95);
            const front=Math.sqrt(h/length2);
            const light=((qx-front*dx)*lightX+(qy-front*dy)*lightY+(qz-front*dz)*lightZ)/radius;
            const rim=1-Math.sqrt(h/rr);
            const attenuation=edge*transmission;
            const dark=1-attenuation*(0.10+rim*0.52);
            const glint=(Math.max(0,light-0.48)*1.35 + Math.max(0,-light-0.70)*0.75)*attenuation;
            rgba[i]=rgba[i]*dark+glint*164;
            rgba[i+1]=rgba[i+1]*dark+glint*155;
            rgba[i+2]=rgba[i+2]*dark+glint*136;
          }
        }
      } else {
        const grain = noise[((x+1)*HALF_GRID|0) + ((y+1)*HALF_GRID|0)*GRID + ((z+1)*HALF_GRID|0)*SLICE]/255;
        let relief;
        if (rubber) {
          const seam = x*0.72+y*0.67-z*0.19-0.075*Math.sin(z*4);
          const groove = Math.exp(-seam*seam*1850);
          const edge = Math.exp(-2400*(seam-0.032)**2);
          relief = 0.977 + grain*0.046 - groove*0.21 + edge*0.095;
        } else {
          const fold = y*0.82 + z*0.29 + Math.sin(x*4.6+z*1.7)*0.20 - 0.07;
          const fade = saturate(1.15-Math.abs(x+0.14)*1.3);
          const crease = Math.exp(-fold*fold*960)*fade;
          const lip = Math.exp(-740*(fold-0.049)**2)*fade;
          const fleck = grain > 0.945 ? (grain-0.945)*2.1 : 0;
          relief = 0.98 + grain*0.04 - crease*0.12 + lip*0.06 - fleck*0.65;
        }
        rgba[i]=base[i]*relief; rgba[i+1]=base[i+1]*relief; rgba[i+2]=base[i+2]*relief;
      }
    }
    return rgba;
  }
}
