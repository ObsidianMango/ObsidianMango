import { TRAY, MATERIALS, clamp } from "./physics.js";
import { BallSurface } from "./ball-surface.js";

const CAMERA_COS = 0.97029573;
const CAMERA_SIN = 0.24192190;
const CAMERA_CENTER = 0.095;

function asset(name) {
  return new URL("./assets/" + name, import.meta.url).href;
}

async function loadCaptures() {
  const atlas = new Image();
  atlas.src = asset("studio.webp");
  await atlas.decode();
  const canvas = document.createElement("canvas");
  const size = atlas.naturalHeight;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  return MATERIALS.map((material, index) => {
    ctx.drawImage(atlas, index*size, 0, size, size, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size);
  });
}

function patch(ctx, x, y, rx, ry, stops) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export class TrayRenderer {
  constructor(stage, invalidate) {
    this.stage = stage;
    this.canvas = stage.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.tray = new Image();
    this.tray.className = "tray-photo";
    this.tray.alt = "";
    this.tray.draggable = false;
    this.tray.src = asset("tray.webp");
    stage.insertBefore(this.tray, this.canvas);
    this.surface = new BallSurface();
    this.stamp = document.createElement("canvas");
    this.ink = this.stamp.getContext("2d");
    this.pixelBudget = 164;
    this.fastFrames = 0;
    this.captures = null;
    loadCaptures().then(captures => {
      this.captures = captures;
      invalidate();
    }).catch(() => {
      // Touch and motion continue to work while the browser retrieves the swatches.
      this.fallback = new Image();
      this.fallback.onload = invalidate;
      this.fallback.src = asset("swatches.webp");
    });
    this.resize();
  }

  resize() {
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    if (!width || !height) return;
    const aspect = width/height;
    this.viewX = Math.max(3.80, 4.56*aspect);
    this.viewY = this.viewX/aspect;
    const cssPixels = width/(2*this.viewX);
    this.tray.style.width = (8*cssPixels) + "px";
    this.tray.style.height = (9.6*cssPixels) + "px";
    const ratio = Math.min(window.devicePixelRatio || 1, 2.3, Math.sqrt(730000/(width*height)));
    this.canvas.width = Math.max(1, Math.round(width*ratio));
    this.canvas.height = Math.max(1, Math.round(height*ratio));
  }

  pointer(clientX, clientY, height) {
    const rect = this.stage.getBoundingClientRect();
    const x = ((clientX - rect.left)/rect.width*2 - 1)*this.viewX;
    const screenY = (1 - (clientY - rect.top)/rect.height*2)*this.viewY;
    const y = (screenY+CAMERA_CENTER-height*CAMERA_SIN)/CAMERA_COS;
    return [clamp(x,-TRAY.x-0.15,TRAY.x+0.15),clamp(y,-TRAY.y-0.15,TRAY.y+0.15)];
  }

  shadow(ball, pixels) {
    const ctx = this.ctx;
    const h = ball.height, r = ball.material.radius, lift = ball.hop;
    ctx.save();
    ctx.scale(pixels, -pixels*CAMERA_COS);
    // The bottom of the cavity is the receiver. Keep cast light and shadow inside it.
    ctx.beginPath();
    ctx.roundRect(-TRAY.x+0.027, -TRAY.y+0.027, (TRAY.x-0.027)*2, (TRAY.y-0.027)*2, TRAY.corner-0.027);
    ctx.clip();
    const darkness = 0.48/(1+lift*0.40);
    patch(ctx, ball.x+0.49*h, ball.y-0.36*h, r*(1.10+lift*0.25),r*(1.02+lift*0.25),[
      [0,"rgba(11,8,7,"+darkness+")"], [0.55,"rgba(15,10,8,"+(darkness*0.86)+")"],
      [0.80,"rgba(18,13,11,"+(darkness*0.42)+")"], [1,"rgba(18,13,11,0)"],
    ]);
    const contact = 0.83*Math.exp(-4.5*lift);
    patch(ctx, ball.x, ball.y, r*ball.scaleY*1.11,r*ball.scaleY*1.04,[
      [0,"rgba(8,7,7,"+contact+")"], [0.32,"rgba(10,9,8,"+(contact*0.91)+")"],
      [0.66,"rgba(13,10,9,"+(contact*0.36)+")"], [1,"rgba(17,12,11,0)"],
    ]);
    const id = ball.material.id;
    if (id === "jelly" || id === "marble") {
      const hue = id === "marble" ? "146,222,208" : "255,137,52";
      const intensity = (id === "marble" ? 0.45 : 0.28)/(1+lift*2.2);
      ctx.globalCompositeOperation = "screen";
      patch(ctx,ball.x+0.66*h,ball.y-0.51*h,r*(0.63+lift*0.14),r*(0.38+lift*0.27),[
        [0,"rgba("+hue+","+intensity+")"],[0.47,"rgba("+hue+","+(intensity*0.52)+")"],[1,"rgba("+hue+",0)"],
      ]);
    }
    ctx.restore();
  }

  draw(ball, kind, board) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    const pixels = width/(2*this.viewX);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width/2, height/2+CAMERA_CENTER*pixels);
    board?.drawBase(ctx, pixels, CAMERA_COS, CAMERA_SIN);
    if (board?.hideBall) {
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.globalAlpha = board?.ballOpacity ?? 1;
    this.shadow(ball, pixels);
    const cx = ball.x*pixels, cy = -(ball.y*CAMERA_COS+ball.height*CAMERA_SIN)*pixels;
    const span = Math.max(ball.scaleX,ball.scaleY,ball.scaleZ)*1.028;
    const radius = span*ball.material.radius*pixels;
    if (this.captures) {
      const limit = ball.active ? this.pixelBudget : 204;
      const size = 4*Math.ceil(clamp(2*radius, 56, limit)/4);
      const begin = performance.now();
      const data = this.surface.paint(ball, this.captures[kind], size, span);
      if (this.stamp.width !== size || this.stamp.height !== size) {
        this.stamp.width = this.stamp.height = size;
        this.stampPixels = null;
      }
      if (!this.stampPixels || this.stampPixels.data.buffer !== data.buffer) {
        this.stampPixels = new ImageData(data, size, size);
      }
      this.ink.putImageData(this.stampPixels, 0, 0);
      ctx.drawImage(this.stamp, cx-radius, cy-radius, radius*2, radius*2);
      const cost = performance.now()-begin;
      if (cost > 12) {
        this.pixelBudget = Math.max(92, this.pixelBudget-8);
        this.fastFrames = 0;
      } else if (cost < 4 && ++this.fastFrames > 45) {
        this.pixelBudget = Math.min(176, this.pixelBudget+4);
        this.fastFrames = 0;
      }
    } else if (this.fallback?.naturalHeight) {
      const side = this.fallback.naturalHeight;
      ctx.drawImage(this.fallback, kind*side,0,side,side,cx-radius,cy-radius,radius*2,radius*2);
    }
    ctx.restore();
    ctx.restore();
  }
}
