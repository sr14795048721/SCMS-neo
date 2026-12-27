import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Board, SimPart } from "./types";

export interface Board3DState {
  activePins: Record<string, number>;
  analogPins: Record<string, number>;
  rgb: { r: number; g: number; b: number };
  lessonPins: string[];
  avoidPins: string[];
  serialLines: string[];
  externalParts: SimPart[];
  /** Learner-held inputs (1 = button held down), separate from pin levels. */
  pressedPins: Record<string, number>;
}

export interface Board3DHandle {
  update(state: Board3DState): void;
  dispose(): void;
}

interface PinNode {
  needle: THREE.Mesh;
  cap: THREE.Mesh;
  label: THREE.Sprite;
  ring?: THREE.Mesh;
  /** 3D solder joint (gold pad + tin fillet) under the cap. */
  base?: THREE.Mesh[];
  /** Dark socket mouth — the glow target for socket-style pins (real UNO headers). */
  mouth?: THREE.Mesh;
}

interface BoardModel {
  group: THREE.Group;
  boardKind: "uno" | "kzb";
  pinNodes: Map<string, PinNode>;
  led13?: THREE.Mesh;
  /** Soft halo around the tiny L LED so a lit D13 reads at board scale. */
  led13Glow?: THREE.Sprite;
  onLed?: THREE.Mesh;
  rgbLeds: THREE.Mesh[];
  screen?: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  breadboard?: THREE.Group;
  externalGroup?: THREE.Group;
  externalKey?: string;
  extLeds: { pin: string; mesh: THREE.Mesh; base: number }[];
  extWires: { pin: string; material: THREE.MeshStandardMaterial }[];
  extKnobs: THREE.Mesh[];
  extButtons: { pin: string; cap: THREE.Mesh; restY: number }[];
  /** KZB onboard button A cap (GPIO39). */
  btnA?: THREE.Mesh;
}

const GOLD = 0xd8b34a;
const NEEDLE_RADIUS = 0.07;
const NEEDLE_HEIGHT = 0.34;
/** Wheel zoom-out limit — above the fitted circuit framing on narrow canvases. */
const MAX_RADIUS = 28;

/** Studio look shared by every board, breadboard and loose part in the lab.
 *  One lighting rig, one solder-mask finish, one set of material grades — boards
 *  differ in layout, colour and silkscreen, never in how they are lit or finished.
 *  Change a value here and every board moves together. */
const STUDIO = {
  exposure: 0.88,
  envIntensity: 0.34,
  hemi: { sky: 0xffffff, ground: 0x3a4144, intensity: 1.2 },
  key: { color: 0xffffff, intensity: 1.25, position: [3.5, 9, 4.5] as [number, number, number] },
  fill: { color: 0xdfe8ff, intensity: 0.7, position: [-5, 5, -3] as [number, number, number] },
  groundShadow: 0.18,
  /** Solder-mask top: a wet, slightly oily finish under studio lights. */
  mask: { roughness: 0.52, metalness: 0.02, clearcoat: 0.22, clearcoatRoughness: 0.42 },
  /** Injection-moulded plastic (housings, breadboard body, knobs). */
  plastic: { roughness: 0.55 },
  /** Tin-plated leads, shells and solder fillets. */
  tin: { color: 0xc9ccd0, roughness: 0.42, metalness: 0.85 }
};

/** Board outline helpers: boards are routed, not sawed, so every corner is radiused. */
type Outline = [number, number][];

function makeLabel(text: string, color: string, width = 1.2): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "bold 40px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, width * (72 / 256), 1);
  return sprite;
}

/** Soft additive halo for LEDs that are only a few pixels wide at board scale.
 *  Starts hidden (opacity 0) and never takes part in picking. */
function makeGlowSprite(color: number, size: number): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.22, "rgba(255,255,255,0.6)");
  gradient.addColorStop(0.55, "rgba(255,255,255,0.16)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  sprite.visible = false;
  // A halo must never swallow a click meant for the part underneath.
  sprite.raycast = () => {};
  return sprite;
}

/** Cached procedural grain maps. Moulded plastic, machined metal and rubber
 *  buttons all scatter light unevenly — a flat color under studio lights reads
 *  as CG, so every non-PCB material gets a micro-noise roughness/bump map. */
const GRAIN_GRADES = {
  /** Metals: strong variance so highlights break up like brushed/shiny plating. */
  metal: { spread: 58, mean: 198 },
  /** Plastic housings: gentle grain, surface still reads smooth. */
  plastic: { spread: 26, mean: 220 },
  /** Rubber / soft-touch buttons: coarse matte speckle. */
  rubber: { spread: 70, mean: 185 }
} as const;

let grainCache: Map<keyof typeof GRAIN_GRADES, THREE.Texture> | null = null;

function grainTexture(kind: keyof typeof GRAIN_GRADES): THREE.Texture {
  if (!grainCache) grainCache = new Map();
  const hit = grainCache.get(kind);
  if (hit) return hit;
  const { spread, mean } = GRAIN_GRADES[kind];
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    // One luminance step per pixel; random tiling hides the repeat.
    const v = Math.max(0, Math.min(255, mean + (Math.random() - 0.5) * spread));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  grainCache.set(kind, texture);
  return texture;
}

/** Mean grey of a grain grade — roughnessMap multiplies the scalar roughness,
 *  so we pre-boost the scalar to keep the authored roughness value. */
function grainMean(kind: keyof typeof GRAIN_GRADES): number {
  return GRAIN_GRADES[kind].mean / 255;
}

/** Shared material grades — every board and loose part pulls from the same palette
 *  so a resistor on the UNO and one on the mPython board read as the same object. */
function metal(color: number, roughness = 0.35, metalness = 0.75, grain = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: Math.min(1, roughness / grainMean("metal")),
    metalness,
    roughnessMap: grainTexture("metal"),
    bumpMap: grainTexture("metal"),
    bumpScale: 0.006 * grain
  });
}

function plastic(color: number, roughness = STUDIO.plastic.roughness, grain = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: Math.min(1, roughness / grainMean("plastic")),
    metalness: 0.05,
    roughnessMap: grainTexture("plastic"),
    bumpMap: grainTexture("plastic"),
    bumpScale: 0.004 * grain
  });
}

/** Soft-touch rubber button caps: coarse speckle, no specular streaking. */
function rubber(color: number, roughness = 0.72): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: Math.min(1, roughness / grainMean("rubber")),
    metalness: 0.0,
    roughnessMap: grainTexture("rubber"),
    bumpMap: grainTexture("rubber"),
    bumpScale: 0.012
  });
}

/** Tin-plated lead / solder fillet — the single most repeated material on a board. */
function tin(): THREE.MeshStandardMaterial {
  return metal(STUDIO.tin.color, STUDIO.tin.roughness, STUDIO.tin.metalness);
}

/* ------------------------------------------------------------------ */
/* Procedural PCB texture painting (solder mask + traces + silkscreen) */
/* ------------------------------------------------------------------ */

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface PcbCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Silkscreen ink is printed on its own layer (same size and mapping as the
   *  board canvas) so handling wear can eat into the ink without touching the
   *  solder mask or the copper underneath. */
  ink: CanvasRenderingContext2D;
  unit: number;
  px(x: number): number;
  pz(z: number): number;
}

function makePcbCanvas(boardW: number, boardH: number): PcbCanvas {
  const w = Math.round(boardW * 170);
  const h = Math.round(boardH * 170);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const inkCanvas = document.createElement("canvas");
  inkCanvas.width = w;
  inkCanvas.height = h;
  return {
    canvas,
    ctx,
    ink: inkCanvas.getContext("2d")!,
    unit: w / boardW,
    px: (x) => (x + boardW / 2) * (w / boardW),
    pz: (z) => (z + boardH / 2) * (h / boardH)
  };
}

/** Mottled solder-mask base coat. */
function pcbBase(pcb: PcbCanvas, base: string, light: string, dark: string, seed: number): void {
  const { ctx } = pcb;
  const rng = makeRng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, pcb.canvas.width, pcb.canvas.height);
  for (let i = 0; i < 240; i += 1) {
    const x = rng() * pcb.canvas.width;
    const y = rng() * pcb.canvas.height;
    const r = 14 + rng() * 70;
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.globalAlpha = 0.04 + rng() * 0.05;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Manhattan copper traces under the mask + rounded end pads. */
function pcbTraces(pcb: PcbCanvas, trace: string, core: string, seed: number, count: number): void {
  const { ctx } = pcb;
  const rng = makeRng(seed);
  const w = pcb.canvas.width;
  const h = pcb.canvas.height;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let n = 0; n < count; n += 1) {
    let x = rng() * w;
    let y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let horizontal = rng() > 0.5;
    const segs = 2 + Math.floor(rng() * 3);
    for (let s = 0; s < segs; s += 1) {
      const len = 30 + rng() * 120;
      const dir = rng() > 0.5 ? 1 : -1;
      if (horizontal) {
        x = Math.max(0, Math.min(w, x + dir * len));
      } else {
        y = Math.max(0, Math.min(h, y + dir * len));
      }
      ctx.lineTo(x, y);
      horizontal = !horizontal;
    }
    ctx.strokeStyle = trace;
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.5;
    ctx.stroke();
    ctx.strokeStyle = core;
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = trace;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pcbVias(pcb: PcbCanvas, seed: number, count: number, ring = "#a8802c"): void {
  const { ctx } = pcb;
  const rng = makeRng(seed);
  for (let i = 0; i < count; i += 1) {
    const x = rng() * pcb.canvas.width;
    const y = rng() * pcb.canvas.height;
    const r = 3 + rng() * 2;
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(x, y, r + 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#141210";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One routed copper run: leaves the source at a right angle, turns once, lands on the pad. */
function pcbRoute(
  pcb: PcbCanvas,
  from: { x: number; z: number },
  to: { x: number; z: number },
  trace: string,
  core: string,
  elbow: "x-first" | "z-first" = "x-first"
): void {
  const { ctx } = pcb;
  const x1 = pcb.px(from.x);
  const y1 = pcb.pz(from.z);
  const x2 = pcb.px(to.x);
  const y2 = pcb.pz(to.z);
  const bend = elbow === "x-first" ? { x: x2, y: y1 } : { x: x1, y: y2 };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [style, width, alpha] of [
    [trace, 7, 0.55],
    [core, 3.5, 0.85]
  ] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(bend.x, bend.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = trace;
  ctx.beginPath();
  ctx.arc(bend.x, bend.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function pcbPad(pcb: PcbCanvas, x: number, z: number, sizePx: number, color = "#c9a237"): void {
  const { ctx } = pcb;
  const cx = pcb.px(x);
  const cz = pcb.pz(z);
  ctx.fillStyle = color;
  ctx.fillRect(cx - sizePx / 2, cz - sizePx / 2, sizePx, sizePx);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - sizePx / 2, cz - sizePx / 2, sizePx, sizePx);
}

function pcbHole(pcb: PcbCanvas, x: number, z: number, rPx: number, ring = "#c9a237"): void {
  const { ctx } = pcb;
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(pcb.px(x), pcb.pz(z), rPx + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f0f0f";
  ctx.beginPath();
  ctx.arc(pcb.px(x), pcb.pz(z), rPx, 0, Math.PI * 2);
  ctx.fill();
}

/** Mounting hole that reads as drilled through: tin ring plus the lit backdrop
 *  showing inside, with a shadowed crescent on the light-facing wall. */
function pcbMountHole(pcb: PcbCanvas, x: number, z: number, rPx: number, ring = "#b6bdc3"): void {
  const { ctx } = pcb;
  const cx = pcb.px(x);
  const cz = pcb.pz(z);
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cz, rPx + 6, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(cx + rPx * 0.25, cz + rPx * 0.3, rPx * 0.2, cx, cz, rPx);
  g.addColorStop(0, "#eef1f2");
  g.addColorStop(0.7, "#c3cacc");
  g.addColorStop(1, "#6f7a7d");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cz, rPx, 0, Math.PI * 2);
  ctx.fill();
  // Inner wall shadow on the side facing the key light.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cz, rPx, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "rgba(20,28,30,0.42)";
  ctx.beginPath();
  ctx.arc(cx - rPx * 0.28, cz - rPx * 0.3, rPx * 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Copper pour: mask over bare copper reads a shade lighter than over bare FR4. */
function pcbPour(pcb: PcbCanvas, points: [number, number][], color: string, alpha = 0.5): void {
  const { ctx } = pcb;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, z], index) => {
    if (index) {
      ctx.lineTo(pcb.px(x), pcb.pz(z));
    } else {
      ctx.moveTo(pcb.px(x), pcb.pz(z));
    }
  });
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** One routed copper run with a single 45-degree jog — the signature of real routing. */
function pcbRun(
  pcb: PcbCanvas,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  color: string,
  widthPx = 3.2,
  alpha = 0.55
): void {
  const { ctx } = pcb;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  const m = Math.min(ax, az);
  const sx = Math.sign(dx);
  const sz = Math.sign(dz);
  const bx = ax >= az ? x1 + sx * (ax - m) : x1;
  const bz = ax >= az ? z1 : z1 + sz * (az - m);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = widthPx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pcb.px(x1), pcb.pz(z1));
  ctx.lineTo(pcb.px(bx), pcb.pz(bz));
  ctx.lineTo(pcb.px(x2), pcb.pz(z2));
  ctx.stroke();
  ctx.restore();
}

/** Parallel bus: `count` runs side by side, each shifted by `pitch` along `axis`. */
function pcbBus(
  pcb: PcbCanvas,
  from: [number, number],
  to: [number, number],
  count: number,
  pitch: number,
  axis: "x" | "z",
  color: string,
  widthPx = 3.2,
  alpha = 0.55
): void {
  for (let i = 0; i < count; i += 1) {
    const o = i * pitch;
    const fx = axis === "x" ? from[0] + o : from[0];
    const fz = axis === "z" ? from[1] + o : from[1];
    const tx = axis === "x" ? to[0] + o : to[0];
    const tz = axis === "z" ? to[1] + o : to[1];
    pcbRun(pcb, fx, fz, tx, tz, color, widthPx, alpha);
  }
}

/** Plated via at a world position: tin ring with a dark drill hole. */
function pcbVia(pcb: PcbCanvas, x: number, z: number, rPx = 3, ring = "#98a1a7"): void {
  const { ctx } = pcb;
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(pcb.px(x), pcb.pz(z), rPx + 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0b0f10";
  ctx.beginPath();
  ctx.arc(pcb.px(x), pcb.pz(z), rPx * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

/** Solder fillet: bright tin blob where a lead or terminal meets its pad. */
function pcbSolder(pcb: PcbCanvas, x: number, z: number, rPx: number, tone = "#d3d9de"): void {
  const { ctx } = pcb;
  const cx = pcb.px(x);
  const cz = pcb.pz(z);
  const g = ctx.createRadialGradient(cx - rPx * 0.25, cz - rPx * 0.3, rPx * 0.1, cx, cz, rPx);
  g.addColorStop(0, tone);
  g.addColorStop(0.55, "#aeb6bc");
  g.addColorStop(1, "rgba(120,130,136,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cz, rPx, 0, Math.PI * 2);
  ctx.fill();
}

/** Soft contact shadow painted under a component footprint. The shape itself is
 *  drawn far off-canvas and only its blurred shadow lands on the board, so the
 *  footprint never shows a hard edge — cheap ambient occlusion for a top-down shot. */
function pcbShadow(
  pcb: PcbCanvas,
  x: number,
  z: number,
  wUnits: number,
  hUnits: number,
  alpha = 0.3,
  blurPx = 14,
  dxPx = -5,
  dzPx = -4
): void {
  const { ctx } = pcb;
  const w = wUnits * pcb.unit;
  const h = hUnits * pcb.unit;
  const OFF = 5000;
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${alpha})`;
  ctx.shadowBlur = blurPx;
  ctx.shadowOffsetX = OFF + dxPx;
  ctx.shadowOffsetY = dzPx;
  ctx.fillStyle = "#000";
  ctx.fillRect(pcb.px(x) - w / 2 - OFF, pcb.pz(z) - h / 2, w, h);
  ctx.restore();
}

/** Usage wear overlaid on the finished PCB: flux residue, mottling, scratches,
 *  grain and edge darkening — a real board is never perfectly clean. */
function pcbWear(pcb: PcbCanvas, seed: number): void {
  const { ctx, canvas } = pcb;
  const rng = makeRng(seed);
  const w = canvas.width;
  const h = canvas.height;

  // Amber flux residue blotches (elongated, translucent).
  for (let i = 0; i < 16; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 40 + rng() * 90;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * Math.PI);
    ctx.scale(1, 0.35 + rng() * 0.4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(128,98,50,${0.06 + rng() * 0.09})`);
    g.addColorStop(1, "rgba(128,98,50,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Broad mottling: bright / dark patches breaking up the flat mask colour.
  for (let i = 0; i < 10; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 90 + rng() * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() > 0.5 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.06)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine bright scratches.
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 50 + rng() * 180;
    const ang = rng() * Math.PI * 2;
    ctx.strokeStyle = `rgba(214,228,220,${0.05 + rng() * 0.06})`;
    ctx.lineWidth = 1 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Grain speckles.
  for (let i = 0; i < 2200; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.028)" : "rgba(0,0,0,0.032)";
    ctx.fillRect(rng() * w, rng() * h, 1.6, 1.6);
  }

  // Edge darkening: solder mask pools slightly thicker near the routed outline.
  for (const [band, alpha] of [[16, 0.08], [7, 0.06]] as const) {
    ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
    ctx.lineWidth = band * 2;
    ctx.strokeRect(band, band, w - band * 2, h - band * 2);
  }
}

/** Solder mask pools along the routed edge of a board with a custom outline:
 *  a soft dark band that follows the outline instead of the canvas rectangle. */
function pcbEdgeShade(pcb: PcbCanvas, outline: Outline): void {
  const { ctx } = pcb;
  ctx.save();
  ctx.lineJoin = "round";
  for (const [band, alpha] of [[15, 0.09], [6, 0.07]] as const) {
    ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
    ctx.lineWidth = band * 2;
    ctx.beginPath();
    outline.forEach(([x, z], index) => {
      if (index) {
        ctx.lineTo(pcb.px(x), pcb.pz(z));
      } else {
        ctx.moveTo(pcb.px(x), pcb.pz(z));
      }
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

/** Shared finishing pass for every PCB canvas: usage wear plus edge pooling.
 *  Boards keep their own colour and layout; the "used but cared for" look is common. */
function finishPcb(pcb: PcbCanvas, seed: number, outline?: Outline): void {
  pcbWear(pcb, seed);
  if (outline) {
    pcbEdgeShade(pcb, outline);
  }
}

function silkText(pcb: PcbCanvas, text: string, x: number, z: number, sizePx: number, align: CanvasTextAlign = "left", color = "#e6ebee"): void {
  const ctx = pcb.ink;
  ctx.font = `bold ${sizePx}px 'Consolas', monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  // Silkscreen reads correctly in the photo orientation (DIGITAL header at top),
  // which flips the canvas vertical axis — rotate glyphs 180° in place.
  ctx.save();
  ctx.translate(pcb.px(x), pcb.pz(z));
  ctx.rotate(Math.PI);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function silkRect(pcb: PcbCanvas, x: number, z: number, wUnits: number, hUnits: number, color = "#e6ebee", lineWidth = 2.5): void {
  const ctx = pcb.ink;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(pcb.px(x), pcb.pz(z), wUnits * pcb.unit, hUnits * pcb.unit);
}

function silkCircle(pcb: PcbCanvas, x: number, z: number, rPx: number, color = "#e6ebee"): void {
  const ctx = pcb.ink;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(pcb.px(x), pcb.pz(z), rPx, 0, Math.PI * 2);
  ctx.stroke();
}

/** Lay the worn silkscreen ink over the finished board. Ink lives on its own
 *  layer so handling wear can eat into it — rubbed patches, hairline scratches
 *  and chipped flecks — while the mask and copper underneath stay untouched.
 *  The wear is deliberately moderate: pin labels have to stay readable. */
function compositeInk(pcb: PcbCanvas, seed: number): void {
  const ink = pcb.ink;
  const w = pcb.canvas.width;
  const h = pcb.canvas.height;
  const rng = makeRng(seed);
  ink.save();
  ink.globalCompositeOperation = "destination-out";
  ink.lineCap = "round";
  // Rubbed patches: ink thins out where the board was handled most.
  for (let i = 0; i < 22; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 26 + rng() * 64;
    const g = ink.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.2 + rng() * 0.28})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ink.fillStyle = g;
    ink.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Hairline scratches cutting through the ink.
  for (let i = 0; i < 40; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 24 + rng() * 130;
    const ang = rng() * Math.PI * 2;
    ink.strokeStyle = `rgba(0,0,0,${0.3 + rng() * 0.4})`;
    ink.lineWidth = 0.7 + rng() * 1.1;
    ink.beginPath();
    ink.moveTo(x, y);
    ink.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ink.stroke();
  }
  // Chipped flecks: tiny specks of missing ink.
  for (let i = 0; i < 3200; i += 1) {
    const size = 0.8 + rng() * 1.9;
    ink.fillStyle = `rgba(0,0,0,${0.45 + rng() * 0.5})`;
    ink.fillRect(rng() * w, rng() * h, size, size);
  }
  ink.restore();
  pcb.ctx.drawImage(ink.canvas, 0, 0);
}

/** Glossy solder-mask top surface — real R3 masks read as a wet oily finish
 *  under studio lights, so roughness stays low and the clearcoat carries it.
 *  Every board shares the same finish (see STUDIO.mask). */
function pcbTopMaterial(canvas: HTMLCanvasElement): THREE.MeshPhysicalMaterial {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({
    map: texture,
    roughness: STUDIO.mask.roughness,
    metalness: STUDIO.mask.metalness,
    clearcoat: STUDIO.mask.clearcoat,
    clearcoatRoughness: STUDIO.mask.clearcoatRoughness
  });
}

/** Box face order: +x, -x, +y(top), -y, +z, -z — only the top face is textured. */
function pcbBoxMaterials(top: THREE.Material, edgeColor: number): THREE.MeshStandardMaterial[] {
  const side = plastic(edgeColor, 0.7);
  return [side, side, top as THREE.MeshStandardMaterial, side, side, side];
}

/** Real boards are routed, not sawn: an extruded outline with radiused corners.
 *  Pass `outline` (world x/z points) for boards with notches or chamfers —
 *  the top texture still maps over the full w x h canvas box. */
function makePcbMesh(
  topMaterial: THREE.Material,
  edgeColor: number,
  w: number,
  h: number,
  thickness: number,
  cornerR: number,
  outline?: Outline
): THREE.Mesh {
  const shape = new THREE.Shape();
  if (outline) {
    const n = outline.length;
    outline.forEach(([cx, cz], i) => {
      const [px, pz] = outline[(i - 1 + n) % n];
      const [nx, nz] = outline[(i + 1) % n];
      const d1 = Math.hypot(cx - px, cz - pz) || 1;
      const d2 = Math.hypot(nx - cx, nz - cz) || 1;
      const r1 = Math.min(cornerR, d1 / 2);
      const r2 = Math.min(cornerR, d2 / 2);
      // Shape space: (x, -z) — the mesh is rotated flat afterwards.
      const ax = cx + ((px - cx) / d1) * r1;
      const az = cz + ((pz - cz) / d1) * r1;
      const bx = cx + ((nx - cx) / d2) * r2;
      const bz = cz + ((nz - cz) / d2) * r2;
      if (i === 0) {
        shape.moveTo(ax, -az);
      } else {
        shape.lineTo(ax, -az);
      }
      shape.quadraticCurveTo(cx, -cz, bx, -bz);
    });
    shape.closePath();
  } else {
    const x0 = -w / 2;
    const y0 = -h / 2;
    shape.moveTo(x0 + cornerR, y0);
    shape.lineTo(x0 + w - cornerR, y0);
    shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + cornerR);
    shape.lineTo(x0 + w, y0 + h - cornerR);
    shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - cornerR, y0 + h);
    shape.lineTo(x0 + cornerR, y0 + h);
    shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - cornerR);
    shape.lineTo(x0, y0 + cornerR);
    shape.quadraticCurveTo(x0, y0, x0 + cornerR, y0);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 14
  });
  // Shape (x, y) UVs must become the texture's 0..1 space; after the -90°
  // rotation shape +y maps to world -z and canvas rows run opposite to v.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = (uv.getX(i) + w / 2) / w;
    const v = (uv.getY(i) + h / 2) / h;
    uv.setXY(i, u, v);
  }
  geometry.rotateX(-Math.PI / 2);
  const side = plastic(edgeColor, 0.7);
  const mesh = new THREE.Mesh(geometry, [topMaterial, side, side]);
  return mesh;
}

/** Dark epoxy chip top with laser-printed part numbers. */
function makeChipTexture(lines: string[]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 240;
  const ctx = canvas.getContext("2d")!;
  const rng = makeRng(777);
  ctx.fillStyle = "#191b1f";
  ctx.fillRect(0, 0, 1024, 240);
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? "#22252a" : "#121418";
    ctx.globalAlpha = 0.12;
    ctx.fillRect(rng() * 1024, rng() * 240, 2 + rng() * 4, 1);
  }
  ctx.globalAlpha = 1;
  // Ejector-pin dimples moulded into the package top (two, at 1/4 and 3/4).
  for (const cx of [256, 768]) {
    const g = ctx.createRadialGradient(cx - 8, 112, 4, cx, 120, 48);
    g.addColorStop(0, "#08090b");
    g.addColorStop(0.78, "#101215");
    g.addColorStop(1, "#2c3036");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 120, 48, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pin-1 notch on the short end (renders image-right at the photo camera).
  ctx.fillStyle = "#08090b";
  ctx.beginPath();
  ctx.arc(0, 120, 36, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  // Laser-etched marking: grey, not printed white. The chip top face maps the
  // canvas opposite to the photo camera (same flip as the OLED decal), so the
  // glyphs rotate 180° in place to read correctly on screen.
  ctx.save();
  ctx.translate(512, 120);
  ctx.rotate(Math.PI);
  ctx.translate(-512, -120);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#8d949b";
  ctx.font = "bold 46px 'Consolas', monospace";
  ctx.fillText(lines[0], 512, 62);
  ctx.font = "32px 'Consolas', monospace";
  ctx.fillStyle = "#7d848b";
  for (let i = 1; i < lines.length; i += 1) {
    ctx.fillText(lines[i], 512, 62 + i * 40);
  }
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Brushed aluminium for metal cans (ESP32 shield, crystal). */
function makeBrushedCanvas(text?: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const rng = makeRng(4242);
  ctx.fillStyle = "#b0b4b9";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1100; i += 1) {
    const y = rng() * 512;
    ctx.fillStyle = rng() > 0.5 ? "#c4c8cd" : "#989ca1";
    ctx.globalAlpha = 0.05 + rng() * 0.09;
    ctx.fillRect(0, y, 512, 1 + rng() * 1.5);
  }
  ctx.globalAlpha = 1;
  if (text) {
    ctx.font = "bold 54px 'Consolas', monospace";
    ctx.fillStyle = "#3a4046";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 256);
  }
  return canvas;
}

/** Worn brushed metal for connector shells: streaks, scratches, grime along edges. */
function makeWornMetalCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const rng = makeRng(424242);
  ctx.fillStyle = "#b2b6ba";
  ctx.fillRect(0, 0, 256, 128);
  // Vertical brushing streaks.
  for (let i = 0; i < 260; i += 1) {
    const x = rng() * 256;
    const shade = rng() > 0.5 ? 255 : 30;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.05 + rng() * 0.07})`;
    ctx.lineWidth = 0.8 + rng() * 1.4;
    const y0 = rng() * 128;
    const len = 20 + rng() * 100;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + (rng() - 0.5) * 6, y0 + len);
    ctx.stroke();
  }
  // Scratches: dark slivers at odd angles.
  for (let i = 0; i < 12; i += 1) {
    ctx.strokeStyle = `rgba(70,72,76,${0.1 + rng() * 0.12})`;
    ctx.lineWidth = 1;
    const x0 = rng() * 256;
    const y0 = rng() * 128;
    const len = 16 + rng() * 60;
    const a = rng() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
    ctx.stroke();
  }
  // Bright scuff marks.
  for (let i = 0; i < 7; i += 1) {
    ctx.strokeStyle = `rgba(240,244,248,${0.08 + rng() * 0.1})`;
    ctx.lineWidth = 1.2;
    const x0 = rng() * 256;
    const y0 = rng() * 128;
    const len = 10 + rng() * 40;
    const a = rng() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
    ctx.stroke();
  }
  // Grime settling along the top/bottom edges of the shell.
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(40,42,46,0.2)");
  g.addColorStop(0.3, "rgba(0,0,0,0)");
  g.addColorStop(0.75, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(40,42,46,0.16)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  return canvas;
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** UNO R3 top surface: traces, vias, pads, mounting holes, full silkscreen. */
/* UNO R3 header layout, measured from the reference product photo (2.54 mm pitch
   = 0.2615 world units). World x grows toward image-left, so index 0 of each
   strip is its image-left end. */
const UNO_TOP_Z = 2.47;
const UNO_BOTTOM_Z = -2.44;
const UNO_DIGITAL = ["D13", "D12", "D11", "D10", "D9", "D8", "D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"];
const UNO_DIGITAL_X = [0.57, 0.31, 0.05, -0.22, -0.48, -0.74, -1.17, -1.42, -1.69, -1.95, -2.21, -2.48, -2.74, -3.01];
/** SCL / SDA / AREF / GND sit left of D13 on the real R3 — drawn, never wired. */
const UNO_TOP_EXTRA: [string, number][] = [["SCL", 1.62], ["SDA", 1.36], ["AREF", 1.09], ["GND", 0.83]];
const UNO_POWER = ["NC", "IOREF", "RST", "3V3", "5V", "GND", "GND", "VIN"];
const UNO_POWER_X = [0.65, 0.39, 0.13, -0.14, -0.39, -0.66, -0.92, -1.18];
const UNO_ANALOG = ["A0", "A1", "A2", "A3", "A4", "A5"];
const UNO_ANALOG_X = [-1.71, -1.97, -2.23, -2.5, -2.75, -3.02];

/** Routed board outline from the reference photo: the R3's right edge steps
 *  inward above z=+1.15 and tapers below z=-1.95, so the silhouette is
 *  asymmetric. USB (x>3.45) sticks past the board edge as its own mesh. */
const UNO_OUTLINE: Outline = [
  [3.45, 2.62],
  [-3.15, 2.62],
  [-3.15, 1.15],
  [-3.46, 1.15],
  [-3.46, -1.95],
  [-3.2, -2.62],
  [3.45, -2.62]
];

type SmdKind = "cap" | "res" | "ic" | "led" | "tant";
interface SmdPart { x: number; z: number; kind: SmdKind; w: number; d: number; vertical?: boolean }

/** Surface-mount parts on the UNO, placed from the reference product photo. */
const UNO_SMD_PARTS: SmdPart[] = [
  { x: 2.42, z: 2.19, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: 2.32, z: 1.68, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.33, z: 1.45, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.33, z: 1.25, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.33, z: 0.95, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.38, z: 0.57, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.05, z: 0.55, kind: "res", w: 0.17, d: 0.09 },
  { x: 1.9, z: 0.55, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.75, z: 0.55, kind: "res", w: 0.17, d: 0.09 },
  { x: 1.78, z: -0.28, kind: "ic", w: 0.34, d: 0.26 },
  { x: 1.73, z: -0.66, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: 1.36, z: -0.57, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.4, z: 0.55, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.92, z: 0.76, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.98, z: 0.29, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: 0.92, z: 0.11, kind: "cap", w: 0.17, d: 0.09 },
  { x: -2.15, z: 0.96, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: -0.58, z: 0.15, kind: "ic", w: 0.32, d: 0.18 },
  { x: -0.45, z: -0.07, kind: "cap", w: 0.14, d: 0.08 },
  { x: -0.62, z: -0.07, kind: "cap", w: 0.14, d: 0.08 },
  { x: -0.98, z: -0.06, kind: "res", w: 0.17, d: 0.09 },
  { x: -0.85, z: -1.3, kind: "cap", w: 0.17, d: 0.09 },
  { x: -0.25, z: -1.32, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.65, z: 0.29, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: 2.44, z: -0.3, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.44, z: -0.55, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.44, z: -0.75, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.97, z: -1.87, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.02, z: 1.47, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.02, z: 1.25, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.72, z: 0.27, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.5, z: 0.56, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.6, z: -0.28, kind: "cap", w: 0.17, d: 0.09 },
  { x: -1.35, z: 0.19, kind: "res", w: 0.17, d: 0.09 },
  { x: -2.13, z: 0.31, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.45, z: -0.12, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.22, z: 0.06, kind: "cap", w: 0.17, d: 0.09 },
  { x: -1.6, z: 0.42, kind: "res", w: 0.17, d: 0.09 },
  { x: -1.85, z: -0.12, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.15, z: -1.2, kind: "res", w: 0.17, d: 0.09 },
  // Second density pass from the reference photo — the real board carries ~70
  // passives; these fill the empty cells between the big 3D components.
  { x: 0.55, z: 0.85, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.28, z: 0.85, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.12, z: 0.62, kind: "res", w: 0.17, d: 0.09 },
  { x: 1.12, z: 0.82, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.78, z: 1.1, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: 2.85, z: 0.42, kind: "cap", w: 0.17, d: 0.09 },
  { x: 3.05, z: 0.62, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.2, z: 0.15, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.25, z: -0.15, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.05, z: -0.55, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.5, z: -0.72, kind: "cap", w: 0.17, d: 0.09 },
  { x: 1.28, z: -0.85, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.9, z: -0.75, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.95, z: -1.45, kind: "res", w: 0.17, d: 0.09 },
  { x: 0.62, z: -1.6, kind: "cap", w: 0.17, d: 0.09 },
  { x: 0.3, z: -1.5, kind: "res", w: 0.17, d: 0.09 },
  { x: -0.5, z: -1.62, kind: "cap", w: 0.17, d: 0.09 },
  { x: -1.2, z: -1.55, kind: "res", w: 0.17, d: 0.09 },
  { x: -1.9, z: -1.35, kind: "cap", w: 0.17, d: 0.09 },
  { x: -2.4, z: -1.5, kind: "res", w: 0.17, d: 0.09 },
  { x: -2.6, z: 1.4, kind: "cap", w: 0.17, d: 0.09 },
  { x: -2.9, z: 1.15, kind: "res", w: 0.17, d: 0.09, vertical: true },
  { x: -1.15, z: 0.75, kind: "cap", w: 0.17, d: 0.09 },
  { x: -1.75, z: 0.95, kind: "res", w: 0.17, d: 0.09 },
  { x: -0.2, z: 0.55, kind: "cap", w: 0.17, d: 0.09 },
  { x: -0.35, z: 0.85, kind: "res", w: 0.17, d: 0.09, vertical: true },
  // Third density pass: the reference photo carries ~70 passives, and the
  // image-left (USB) half is still the emptiest — these fill the cells between
  // the USB bridge, the crystal, the regulator and the power jack.
  { x: 2.18, z: 1.1, kind: "cap", w: 0.17, d: 0.09 },
  { x: 2.15, z: 0.78, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.2, z: -0.95, kind: "res", w: 0.17, d: 0.09 },
  { x: 2.8, z: -0.13, kind: "cap", w: 0.17, d: 0.09 }
];

function makeUnoPcbCanvas(): HTMLCanvasElement {
  const pcb = makePcbCanvas(6.9, 5.3);
  const trace = "#36ab9b";
  pcbBase(pcb, "#075e57", "#0a756b", "#054540", 987654);

  // The R3 top layer is mostly a ground pour: mask over copper reads a shade lighter.
  pcbPour(pcb, [[-3.42, -2.62], [3.42, -2.62], [3.42, 2.62], [-3.42, 2.62]], "#0b6f66", 0.45);
  // Pour pull-backs: darker windows where the plane is cleared.
  pcbPour(pcb, [[-1.1, 0.18], [0.34, 0.18], [0.34, 1.74], [-1.1, 1.74]], "#07564f", 0.42);
  pcbPour(pcb, [[1.28, 0.52], [2.62, 0.52], [2.62, 1.78], [1.28, 1.78]], "#07564f", 0.36);
  pcbPour(pcb, [[-3.42, -0.2], [-2.2, -0.2], [-2.2, 0.75], [-3.42, 0.75]], "#07564f", 0.3);

  // Routed copper under the mask: thin light runs with 45-degree jogs.
  const chipLeft = -2.695;
  const legPitch = 3.15 / 13;
  const bottomX = [...UNO_POWER_X, ...UNO_ANALOG_X];
  const topX = [1.62, 1.36, 1.09, 0.83, ...UNO_DIGITAL_X];

  // Dense comb from the chip down to the power / analog headers (photo signature).
  for (let j = 0; j < 14; j += 1) {
    const lx = chipLeft + j * legPitch;
    pcbRun(pcb, lx, -1.2, bottomX[13 - j], UNO_BOTTOM_Z + 0.2, trace, 3.6, 0.68);
  }
  // Comb from the chip up to the digital header, routed around the logo block.
  for (let j = 0; j < 14; j += 1) {
    const lx = chipLeft + j * legPitch;
    if (lx > 0.2 || lx < -1.1) {
      const target = topX.reduce((best, x) => (Math.abs(x - lx) < Math.abs(best - lx) ? x : best), topX[0]);
      pcbRun(pcb, lx, -0.3, target, UNO_TOP_Z - 0.2, trace, 3.6, 0.68);
    } else {
      pcbRun(pcb, lx, -0.3, lx + 0.14, 0.06, trace, 3.4, 0.62);
      pcbVia(pcb, lx + 0.14, 0.06);
    }
  }
  // Horizontal bus under the LED column toward the USB bridge.
  for (let i = 0; i < 4; i += 1) {
    const z = 0.02 + i * 0.07;
    pcbRun(pcb, 0.36, z, 2.45 - i * 0.12, z + 0.06, trace, 3.2, 0.58);
  }
  // 16U2 to the USB shell and down to the crystal.
  for (let i = 0; i < 5; i += 1) {
    pcbRun(pcb, 1.78 + i * 0.11, 1.12, 2.62, 1.1 - i * 0.22, trace, 3, 0.42);
    pcbRun(pcb, 1.44, 0.94 - i * 0.09, 1.9 + i * 0.1, 0.38, trace, 3, 0.38);
  }
  // ICSP / ON corner.
  for (let i = 0; i < 4; i += 1) {
    pcbRun(pcb, -2.3 - i * 0.1, 0.12 + i * 0.06, -2.62, 0.66 - i * 0.13, trace, 3, 0.42);
    pcbRun(pcb, -1.6 - i * 0.1, 1.72, -2.3, 1.0 + i * 0.16, trace, 3, 0.38);
  }
  // Extra routing around the USB bridge, the LED column and the power section.
  for (let i = 0; i < 5; i += 1) {
    pcbRun(pcb, 1.15 + i * 0.07, 0.42, 1.5, 0.72 - i * 0.07, trace, 2.8, 0.4);
    pcbRun(pcb, 2.2, -1.0 - i * 0.06, 1.55, -1.3 - i * 0.09, trace, 2.8, 0.4);
    pcbRun(pcb, 0.45, -0.45 - i * 0.06, 1.2, -0.9 - i * 0.08, trace, 2.8, 0.38);
    pcbRun(pcb, 0.55 + i * 0.08, 1.95, 1.25 + i * 0.1, 1.42, trace, 2.8, 0.38);
  }

  // Dense left-side bundles (image-left = USB half of the board): the photo
  // shows tight parallel runs fanning out of the USB bridge and hugging the
  // power section. Traces running under parts is normal on a real board.
  pcbBus(pcb, [2.85, 0.48], [2.2, 0.85], 4, 0.07, "z", trace, 3, 0.45);
  pcbBus(pcb, [2.7, -0.25], [1.9, -0.75], 5, 0.075, "z", trace, 3, 0.4);
  pcbBus(pcb, [3.05, -0.85], [2.5, -1.35], 4, 0.07, "z", trace, 2.8, 0.38);
  pcbBus(pcb, [3.3, 0.55], [3.05, 0.05], 3, 0.07, "z", trace, 2.8, 0.36);

  // Short stubs feeding the SMD parts.
  for (const part of UNO_SMD_PARTS) {
    const horizontal = !part.vertical;
    const half = (horizontal ? part.w : part.d) / 2 + 0.07;
    if (horizontal) {
      pcbRun(pcb, part.x - half, part.z, part.x + half, part.z, trace, 2.6, 0.4);
    } else {
      pcbRun(pcb, part.x, part.z - half, part.x, part.z + half, trace, 2.6, 0.4);
    }
  }

  // Vias: tin ring with a dark drill, scattered like the real board.
  pcbVias(pcb, 24680, 18, "#98a1a7");
  for (const [vx, vz] of [[2.42, 2.0], [2.1, 1.85], [1.9, 1.45], [0.62, 1.9], [-1.25, 1.9], [-2.5, 1.75], [-2.05, 0.7], [0.45, 0.4], [2.15, -0.2], [2.05, -1.05], [0.2, -1.55], [-0.6, -1.6], [-2.2, -1.65], [-2.9, -1.85], [1.2, 0.95], [-1.45, 0.55]] as const) {
    pcbVia(pcb, vx, vz);
  }

  // Pads under the three headers (hidden by the sockets, kept for the edges).
  for (const x of topX) {
    pcbPad(pcb, x, UNO_TOP_Z, 12, "#b6bdc3");
  }
  for (const x of bottomX) {
    pcbPad(pcb, x, UNO_BOTTOM_Z, 12, "#b6bdc3");
  }

  // SMD land patterns: tin pads plus a bright solder fillet on each terminal.
  for (const part of UNO_SMD_PARTS) {
    const horizontal = !part.vertical;
    const half = (horizontal ? part.w : part.d) / 2;
    const ends: [number, number][] = horizontal
      ? [[part.x - half, part.z], [part.x + half, part.z]]
      : [[part.x, part.z - half], [part.x, part.z + half]];
    for (const [ex, ez] of ends) {
      pcbPad(pcb, ex, ez, 8, "#9ea7ad");
      pcbSolder(pcb, ex, ez, 5);
    }
  }

  // Mounting holes drilled through the board (photo positions).
  pcbMountHole(pcb, 1.95, 2.47, 21);
  pcbMountHole(pcb, 2.18, -2.08, 21);
  pcbMountHole(pcb, -2.93, 1.09, 21);
  pcbMountHole(pcb, -2.93, -1.37, 21);

  // Component outlines.
  silkRect(pcb, -2.86, -1.2, 3.48, 0.9);            // ATmega328P DIP outline
  silkRect(pcb, 1.36, 0.75, 0.5, 0.55);             // 16U2 USB bridge
  silkRect(pcb, 1.34, 1.7, 0.62, 0.56);             // JP2 header
  silkRect(pcb, -3.2, -0.17, 0.72, 1.12);           // ICSP header
  silkCircle(pcb, 0.98, 1.71, 8);                   // L LED
  silkCircle(pcb, 0.98, 1.19, 8);                   // TX LED
  silkCircle(pcb, 0.98, 0.98, 8);                   // RX LED
  silkCircle(pcb, -2.13, 1.18, 8);                  // ON LED

  // Official Arduino infinity logo: thick white band on the teal mask.
  {
    const ctx = pcb.ink;
    const cx = pcb.px(-0.44);
    const cy = pcb.pz(1.31);
    ctx.strokeStyle = "#eef2f3";
    ctx.lineWidth = 19;
    const loop = (ox: number) => {
      ctx.beginPath();
      ctx.arc(cx + ox, cy, 44, 0, Math.PI * 2);
      ctx.stroke();
    };
    loop(-44);
    loop(44);
    // White glyphs inside the loops (canvas +x renders image-left).
    ctx.fillStyle = "#eef2f3";
    ctx.fillRect(cx + 25, cy - 4, 37, 8);            // minus (image left)
    ctx.fillRect(cx - 62, cy - 4, 37, 8);            // plus bar (image right)
    ctx.fillRect(cx - 47.5, cy - 18.5, 8, 37);       // plus stem
    ctx.font = "bold 20px 'Consolas', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("®", cx - 103, cy + 34);
  }
  silkText(pcb, "ARDUINO", -0.36, 0.9, 40, "center");
  silkRect(pcb, -0.95, 0.27, 1.11, 0.36, "#eef2f3", 3);
  silkRect(pcb, -0.58, 0.27, 0.02, 0.36, "#eef2f3", 2);   // UNO | R3 divider
  {
    // R3 compartment: white fill with teal letters, like the photo.
    const ctx = pcb.ink;
    ctx.fillStyle = "#eef2f3";
    ctx.fillRect(pcb.px(-0.95), pcb.pz(0.27), 0.37 * pcb.unit, 0.36 * pcb.unit);
  }
  silkText(pcb, "UNO", -0.2, 0.45, 44, "center");
  silkText(pcb, "R3", -0.765, 0.45, 40, "center", "#0d6e7e");
  silkText(pcb, "ARDUINO.CC", -1.7, 0.05, 13, "center", "#cfe0e2");
  silkText(pcb, "JP2", 1.95, 1.5, 13, "center", "#cfe0e2");

  // Header labels: pin numbers with ~ on the PWM pins.
  const pwm = new Set(["D11", "D10", "D9", "D6", "D5", "D3"]);
  UNO_DIGITAL.forEach((pinId, index) => {
    const x = UNO_DIGITAL_X[index];
    silkText(pcb, pinId.slice(1), x, 2.2, 33, "center", "#eef2f3");
    if (pwm.has(pinId)) {
      silkText(pcb, "~", x, 1.99, 33, "center", "#eef2f3");
    }
  });
  // Boxed DIGITAL label plus the long rule that runs under the whole header.
  silkRect(pcb, -1.02, 1.72, 1.56, 0.24, "#eef2f3", 2.5);
  silkText(pcb, "DIGITAL - PWM~", -0.24, 1.84, 20, "center", "#eef2f3");
  {
    const ctx = pcb.ink;
    ctx.strokeStyle = "#eef2f3";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pcb.px(0.49), pcb.pz(1.74));
    ctx.lineTo(pcb.px(-2.68), pcb.pz(1.74));
    ctx.stroke();
  }
  // AREF / GND tags at the image-left end of the top header.
  silkText(pcb, "AREF", 1.02, 2.1, 12, "center", "#cfe0e2");
  {
    const ctx = pcb.ink;
    ctx.fillStyle = "#eef2f3";
    ctx.fillRect(pcb.px(0.72), pcb.pz(1.98), 0.22 * pcb.unit, 0.16 * pcb.unit);
  }
  silkText(pcb, "GND", 0.83, 2.06, 12, "center", "#0d6e7e");
  silkText(pcb, "TX>", -2.55, 1.93, 17, "center", "#eef2f3");
  silkText(pcb, "RX<", -2.88, 1.93, 17, "center", "#eef2f3");

  // Bottom row: boxed POWER / ANALOG IN, vertical power tags, A0-A5.
  silkRect(pcb, -0.97, -1.48, 0.86, 0.24, "#eef2f3", 2.5);
  silkText(pcb, "POWER", -0.54, -1.36, 20, "center", "#eef2f3");
  silkRect(pcb, -2.26, -1.48, 1.02, 0.24, "#eef2f3", 2.5);
  silkText(pcb, "ANALOG IN", -1.75, -1.36, 20, "center", "#eef2f3");
  {
    const ctx = pcb.ink;
    ctx.strokeStyle = "#eef2f3";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pcb.px(0.05), pcb.pz(-1.2));
    ctx.lineTo(pcb.px(-2.5), pcb.pz(-1.2));
    ctx.stroke();
    // Vertical power tags read upward beside their pins.
    const tags: [string, number][] = [["IOREF", 0.39], ["RESET", 0.13], ["3.3V", -0.14], ["5V", -0.39], ["Vin", -1.18]];
    for (const [text, x] of tags) {
      ctx.save();
      ctx.translate(pcb.px(x), pcb.pz(-1.66));
      ctx.rotate(Math.PI / 2);
      ctx.font = "bold 13px 'Consolas', monospace";
      ctx.fillStyle = "#eef2f3";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    // GND tag sits in a white box, like the photo.
    ctx.fillStyle = "#eef2f3";
    ctx.fillRect(pcb.px(-0.79), pcb.pz(-1.82), 0.26 * pcb.unit, 0.34 * pcb.unit);
  }
  silkText(pcb, "GND", -0.66, -1.65, 13, "center", "#0d6e7e");
  UNO_ANALOG.forEach((text, index) => {
    silkText(pcb, text, UNO_ANALOG_X[index], -1.69, 31, "center", "#eef2f3");
  });

  // Small legend text.
  silkText(pcb, "L", 1.17, 1.68, 14, "center");
  silkText(pcb, "TX", 1.22, 1.19, 13, "center");
  silkText(pcb, "RX", 1.22, 0.98, 13, "center");
  silkText(pcb, "ON", -2.45, 1.18, 13, "center");
  silkText(pcb, "ICSP", -2.79, 0.81, 12, "center");
  {
    const ctx = pcb.ink;
    ctx.save();
    ctx.translate(pcb.px(3.38), pcb.pz(2.22));
    ctx.rotate(Math.PI / 2);
    ctx.font = "bold 13px 'Consolas', monospace";
    ctx.fillStyle = "#eef2f3";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RESET", 0, 0);
    ctx.restore();
  }

  // Worn silkscreen ink goes down before the contact shadows so the shadows
  // still fall across the print.
  compositeInk(pcb, 20260);

  // Contact shadows under the components (soft ambient occlusion for the top-down shot).
  pcbShadow(pcb, -1.12, -0.75, 3.5, 0.86, 0.34, 16);
  pcbShadow(pcb, 3.08, 1.27, 0.95, 1.2, 0.36, 16);
  pcbShadow(pcb, 3.0, -1.55, 1.15, 1.1, 0.34, 16);
  pcbShadow(pcb, 1.82, -1.45, 0.68, 0.68, 0.32, 12);
  pcbShadow(pcb, 1.17, -1.45, 0.68, 0.68, 0.32, 12);
  pcbShadow(pcb, 1.75, 0.2, 1.0, 0.42, 0.28, 12);
  pcbShadow(pcb, 1.65, 1.98, 0.85, 0.56, 0.26, 12);
  pcbShadow(pcb, -2.84, 0.39, 0.8, 1.1, 0.26, 12);
  pcbShadow(pcb, -0.7, UNO_TOP_Z, 4.9, 0.34, 0.3, 12);
  pcbShadow(pcb, -0.26, UNO_BOTTOM_Z, 2.0, 0.34, 0.3, 12);
  pcbShadow(pcb, -2.36, UNO_BOTTOM_Z, 1.5, 0.34, 0.3, 12);
  pcbShadow(pcb, 2.96, 2.29, 0.66, 0.52, 0.28, 12);
  pcbShadow(pcb, 1.61, 1.0, 0.55, 0.6, 0.24, 10);
  pcbShadow(pcb, 3.1, 0.25, 0.36, 0.52, 0.24, 10);
  pcbShadow(pcb, 2.7, -0.6, 0.46, 0.76, 0.24, 10);
  for (const part of UNO_SMD_PARTS) {
    pcbShadow(pcb, part.x, part.z, part.w + 0.04, part.d + 0.04, 0.22, 7, -2, -2);
  }

  // Usage wear + routed-edge mask pooling, shared finishing pass.
  finishPcb(pcb, 90210, UNO_OUTLINE);

  return pcb.canvas;
}

/** mPython-style board top surface: dark mask, gold edge pads, silkscreen. */

/** SMD passive positions, shared by the land-pattern pass and the
 *  contact-shadow pass so the two can never drift apart. */
const KZB_PASSIVES: [number, number][] = [
  [0.6, -1.35], [-0.5, 0.8], [-2.4, 0.1], [2.35, -1.7], [-2.35, -1.9], [0.65, 1.95],
  // Second density pass: fills the visible strips around the big modules.
  [1.5, -1.15], [2.1, -1.15], [2.7, -1.1], [3.0, -1.55], [2.3, -1.85],
  [1.6, -2.05], [0.9, -2.15], [2.9, -2.3], [-1.2, -2.1], [-2.2, -2.0],
  [-3.3, -1.45], [3.55, -0.9], [3.55, -1.9], [-3.3, 1.95]
];

function makeKzbPcbCanvas(): HTMLCanvasElement {
  const pcb = makePcbCanvas(8.0, 5.6);
  // Deep navy-black solder mask, like the real mPython board (blue-leaning, not grey).
  pcbBase(pcb, "#0e1520", "#182636", "#080c12", 567890);
  // Ground pour under the mask reads a shade lighter than the cleared areas.
  pcbPour(pcb, [[-3.9, -2.7], [3.9, -2.7], [3.9, 2.7], [-3.9, 2.7]], "#162231", 0.5);
  pcbPour(pcb, [[-0.2, -0.9], [3.3, -0.9], [3.3, 1.95], [-0.2, 1.95]], "#0a1018", 0.4);
  pcbTraces(pcb, "#1c2a3a", "#2a3c50", 86420, 28);
  pcbVias(pcb, 135711, 45, "#b8932f");

  // Routed runs from the ESP32 shield down to the edge connector.
  const trace = "#1d2c3c";
  const core = "#2b3f54";
  for (let i = 0; i < 20; i += 1) {
    const x = -3.3 + i * 0.35;
    pcbRoute(pcb, { x: -1.3 + (i - 10) * 0.12, z: -1.5 }, { x, z: -2.5 }, trace, core, i % 2 ? "x-first" : "z-first");
  }

  // 45-degree bundles across the board — same routing grade as the UNO.
  // Runs under the OLED module and the ESP32 shield are hidden by those parts.
  pcbBus(pcb, [-0.1, 0.4], [0.9, 1.4], 4, 0.08, "z", trace, 3, 0.45);
  pcbBus(pcb, [2.6, 1.0], [1.8, 1.7], 4, 0.07, "z", trace, 3, 0.4);
  pcbBus(pcb, [-3.0, -0.6], [-2.2, 0.2], 4, 0.075, "z", trace, 3, 0.4);
  pcbBus(pcb, [0.9, -1.1], [1.9, -0.4], 3, 0.08, "z", trace, 2.8, 0.38);

  // Gold-finger pads along the bottom edge (ENIG gold under the 3D edge connector).
  for (let i = 0; i < 20; i += 1) {
    pcbPad(pcb, -3.3 + i * 0.35, -2.7, 13, "#d0a83f");
  }

  // Mounting holes drilled through the board (translucent, like the UNO's).
  pcbMountHole(pcb, -3.55, 2.3, 11, "#8f9aa3");
  pcbMountHole(pcb, 3.55, 2.3, 11, "#8f9aa3");
  pcbMountHole(pcb, 3.55, -2.3, 11, "#8f9aa3");

  // Official layout: P-Y-T-H-O-N capacitive touch pads along the top edge.
  const touchLetters = ["P", "Y", "T", "H", "O", "N"];
  touchLetters.forEach((letter, index) => {
    const x = -2.9 + index * 1.1;
    const { ctx } = pcb;
    ctx.fillStyle = "#d4ac44";
    ctx.beginPath();
    ctx.arc(pcb.px(x), pcb.pz(2.42), 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    silkCircle(pcb, x, 2.42, 19);
    silkText(pcb, letter, x, 2.02, 22, "center");
  });

  // Component outlines.
  silkRect(pcb, -0.1, -0.75, 3.2, 2.6); // OLED window
  silkRect(pcb, -2.1, -1.7, 1.6, 1.6); // ESP32-WROOM shield
  silkCircle(pcb, -3.05, 1.45, 16);
  silkCircle(pcb, -3.05, 0.45, 16);
  silkCircle(pcb, 3.45, 0.45, 10);
  silkCircle(pcb, 3.45, 1.15, 10);
  silkCircle(pcb, 3.45, 1.85, 10);
  silkRect(pcb, 2.88, 2.2, 0.55, 0.45); // USB-C
  silkRect(pcb, -3.42, -2.35, 0.5, 0.42); // power switch

  silkText(pcb, "mPython", 0.3, -1.85, 40, "center");
  silkText(pcb, "HANDPY  V2.2", 0.3, -1.42, 16, "center", "#8a939c");
  silkText(pcb, "ESP32-WROOM", -1.3, -0.6, 18, "center", "#8a939c");
  silkText(pcb, "OLED", 1.5, 1.72, 18, "center", "#7f8b96");
  silkText(pcb, "USB", 3.15, 1.95, 13, "center", "#8a939c");
  silkText(pcb, "A", -3.42, 1.45, 20, "center");
  silkText(pcb, "B", -3.42, 0.45, 20, "center");
  silkText(pcb, "RGB", 3.45, 2.42, 18, "center");
  silkText(pcb, "P0", -3.55, -1.6, 14, "center", "#8a939c");
  silkText(pcb, "3V3", -3.55, -0.9, 14, "center", "#8a939c");
  silkText(pcb, "GND", -3.55, -0.2, 14, "center", "#8a939c");
  silkText(pcb, "GPIO39", -2.55, 1.95, 13, "center", "#c9a237");
  silkText(pcb, "P7", 3.45, 2.72, 13, "center", "#c9a237");

  // Worn silkscreen ink goes down before the land patterns and shadows.
  compositeInk(pcb, 20261);

  // Land patterns for the SMD passives plus bright solder fillets on each terminal.
  for (const [sx, sz] of KZB_PASSIVES) {
    for (const dx of [-0.085, 0.085]) {
      pcbPad(pcb, sx + dx, sz, 8, "#aeb6bc");
      pcbSolder(pcb, sx + dx, sz, 6);
    }
  }
  for (const [ix, iz, iw, id] of [[-2.6, -1.2, 0.5, 0.4], [2.4, -1.35, 0.42, 0.32], [1.05, 2.26, 0.4, 0.3]] as const) {
    for (const dx of [-iw / 2, iw / 2]) {
      pcbPad(pcb, ix + dx, iz, 9, "#aeb6bc");
      pcbSolder(pcb, ix + dx, iz, 6);
    }
    pcbShadow(pcb, ix, iz, iw + 0.04, id + 0.04, 0.24, 8, -2, -2);
  }

  // Contact shadows under the components (soft ambient occlusion for the top-down shot).
  pcbShadow(pcb, 1.5, 0.55, 3.25, 2.65, 0.36, 18);      // OLED module
  pcbShadow(pcb, -1.3, -0.9, 1.55, 1.55, 0.34, 14);     // ESP32 shield
  pcbShadow(pcb, 3.15, 2.42, 0.55, 0.5, 0.3, 10);       // USB-C
  pcbShadow(pcb, -3.62, -2.32, 0.3, 0.42, 0.26, 8);     // power switch
  pcbShadow(pcb, -3.05, 1.45, 0.66, 0.66, 0.28, 10);    // button A
  pcbShadow(pcb, -3.05, 0.45, 0.66, 0.66, 0.28, 10);    // button B
  for (const z of [1.85, 1.15, 0.45]) {
    pcbShadow(pcb, 3.45, z, 0.38, 0.38, 0.24, 8, -2, -2);  // RGB LEDs
  }
  for (const [sx, sz] of KZB_PASSIVES) {
    pcbShadow(pcb, sx, sz, 0.21, 0.13, 0.22, 7, -2, -2);
  }

  // Usage wear + routed-edge mask pooling, shared finishing pass.
  finishPcb(pcb, 314159);

  return pcb.canvas;
}


function addBox(
  parent: THREE.Group,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  selectId?: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  if (selectId) {
    mesh.userData.selectId = selectId;
  }
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Group,
  radius: number,
  height: number,
  position: [number, number, number],
  material: THREE.Material,
  selectId?: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 24), material);
  mesh.position.set(...position);
  if (selectId) {
    mesh.userData.selectId = selectId;
  }
  parent.add(mesh);
  return mesh;
}

/** 3D solder joint under a header pin: gold pad on the PCB + shiny tin fillet
 *  that wraps the pin base where it enters the board. */
function addSolderJoint(parent: THREE.Group, x: number, z: number): THREE.Mesh[] {
  const pad = addCylinder(parent, 0.175, 0.022, [x, 0.094, z], metal(GOLD, 0.5, 0.65));
  pad.userData.selectId = "board";
  // Slightly irregular pad outline: a second, smaller offset disc reads as wet solder.
  const wet = addCylinder(parent, 0.13, 0.03, [x + 0.02, 0.097, z - 0.015], metal(0xd8b74a, 0.42, 0.7));
  wet.userData.selectId = "board";
  const fillet = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), metal(0xc4cacf, 0.3, 0.85));
  fillet.scale.set(1, 0.5, 1);
  fillet.position.set(x, 0.128, z);
  fillet.userData.selectId = "board";
  parent.add(fillet);
  return [pad, wet, fillet];
}

/** Places a header pin and returns the pin node.
 *  - "needle": male pin sticking up (breadboard-style, used on the handpy clones).
 *  - "socket": black female socket with a square hole — the real UNO R3 headers.
 *  Labels alternate between two heights so dense headers stay readable. */
/** One surface-mount part: body plus tin end terminals (or a bare IC body). */
function addSmdPart(group: THREE.Group, part: SmdPart): void {
  const tin = metal(0xc9ccd0, 0.42, 0.85);
  const bx = part.vertical ? part.d : part.w;
  const bz = part.vertical ? part.w : part.d;
  const h = part.kind === "ic" ? 0.07 : 0.06;
  const bodyColor =
    part.kind === "cap" ? 0xcdbf9a
      : part.kind === "res" ? 0x1a1c20
        : part.kind === "tant" ? 0xd8b84a
          : part.kind === "led" ? 0xf0f2f4
            : 0x14161a;
  addBox(group, [bx, h, bz], [part.x, 0.09 + h / 2, part.z], plastic(bodyColor, 0.55), part.kind === "ic" ? "chip" : "board");
  if (part.kind === "ic") {
    return;
  }
  const ex = part.vertical ? 0 : bx / 2;
  const ez = part.vertical ? bz / 2 : 0;
  for (const side of [-1, 1]) {
    addBox(
      group,
      [part.vertical ? bx * 1.04 : 0.05, h * 1.06, part.vertical ? 0.05 : bz * 1.04],
      [part.x + side * ex, 0.09 + h / 2, part.z + side * ez],
      tin,
      "board"
    );
  }
}

function placePin(
  model: BoardModel,
  pinId: string,
  labelText: string,
  x: number,
  z: number,
  labelColor = "#9aa4ad",
  index = 0,
  style: "needle" | "socket" = "needle"
): PinNode {
  const capMaterial = plastic(0x15181c, 0.62);
  // Socket style: blocks touch at the real 2.54 mm pitch, so a strip reads as one body.
  const capSize: [number, number, number] = style === "socket" ? [0.262, 0.26, 0.3] : [0.22, 0.28, 0.22];
  const capY = style === "socket" ? 0.25 : 0.27;
  const cap = addBox(model.group, capSize, [x, capY, z], capMaterial);
  cap.userData.selectId = `pin:${pinId}`;
  const base = addSolderJoint(model.group, x, z);
  // Dark square socket mouth on top — where a jumper would plug in.
  const mouthSize: [number, number, number] = style === "socket" ? [0.13, 0.05, 0.13] : [0.12, 0.04, 0.12];
  const mouthY = style === "socket" ? 0.395 : 0.415;
  const mouth = addBox(model.group, mouthSize, [x, mouthY, z], plastic(0x05070a, 0.85));
  mouth.userData.selectId = `pin:${pinId}`;
  if (style === "socket") {
    // Tin contact visible down inside the square mouth.
    const contact = addBox(model.group, [0.06, 0.03, 0.06], [x, mouthY + 0.012, z], metal(0xc9ccd0, 0.42, 0.85));
    contact.userData.selectId = `pin:${pinId}`;
  }
  const needleMaterial = metal(GOLD, 0.42, 0.8);
  const needle = addCylinder(model.group, NEEDLE_RADIUS, NEEDLE_HEIGHT, [x, 0.5, z], needleMaterial);
  needle.userData.selectId = `pin:${pinId}`;
  if (style === "socket") {
    // The photo-accurate UNO has no male pins sticking out of the sockets.
    needle.visible = false;
  }
  const label = makeLabel(labelText, labelColor, 0.74);
  label.position.set(x, index % 2 === 0 ? 0.9 : 1.32, z + 0.001);
  model.group.add(label);
  if (style === "socket") {
    // The photo-accurate UNO prints pin numbers in silkscreen on the board,
    // so the floating tag would only add clutter above the socket strip.
    label.visible = false;
  }
  const node: PinNode = { needle, cap, label, mouth };
  model.pinNodes.set(pinId, node);
  return node;
}

/** Sleeve wrap for an aluminium electrolytic can: brushed silver with the value
 *  etched along the can axis, like the parts in the reference photo. */
function makeCapSleeveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "#99a1a8");
  grad.addColorStop(0.5, "#b7bdc2");
  grad.addColorStop(1, "#8d949a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const rng = makeRng(4242);
  for (let i = 0; i < 220; i += 1) {
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = rng() > 0.5 ? "#c6ccd1" : "#7d848a";
    ctx.fillRect(0, rng() * 256, 128, 1);
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(30, 236);
  ctx.rotate(-Math.PI / 2);
  ctx.font = "bold 26px 'Consolas', monospace";
  ctx.fillStyle = "#3a4046";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("471-47  25V", 0, 0);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Top face of an aluminium electrolytic can: brushed disc with the black value
 *  print the reference photo shows, plus the moulded score cross. */
function makeCapTopTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  g.addColorStop(0, "#d3d8dc");
  g.addColorStop(0.72, "#b6bcc1");
  g.addColorStop(1, "#8b9298");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Darker half: the negative band printed on the can top.
  ctx.fillStyle = "rgba(52,58,64,0.32)";
  ctx.beginPath();
  ctx.arc(128, 128, 128, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.strokeStyle = "rgba(72,78,84,0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 128);
  ctx.lineTo(238, 128);
  ctx.moveTo(128, 18);
  ctx.lineTo(128, 238);
  ctx.stroke();
  ctx.fillStyle = "#16181c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 38px 'Consolas', monospace";
  ctx.fillText("71134", 128, 76);
  ctx.font = "bold 44px 'Consolas', monospace";
  ctx.fillText("47", 128, 128);
  ctx.font = "bold 36px 'Consolas', monospace";
  ctx.fillText("25V", 128, 182);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Electrolytic capacitor: aluminium can on a black plastic base, value printed on top. */
function buildElectrolyticCap(group: THREE.Group, x: number, z: number, r = 0.2, h = 0.42): void {
  const side = new THREE.MeshStandardMaterial({
    map: makeCapSleeveTexture(),
    roughness: Math.min(1, 0.42 / grainMean("metal")),
    metalness: 0.55,
    roughnessMap: grainTexture("metal"),
    bumpMap: grainTexture("metal"),
    bumpScale: 0.004
  });
  const bottom = plastic(0x33383e, 0.5, 1.3);
  const top = new THREE.MeshStandardMaterial({
    map: makeCapTopTexture(),
    roughness: Math.min(1, 0.38 / grainMean("metal")),
    metalness: 0.6,
    roughnessMap: grainTexture("metal"),
    bumpMap: grainTexture("metal"),
    bumpScale: 0.004
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), [side, top, bottom]);
  body.position.set(x, 0.1 + h / 2, z);
  body.castShadow = true;
  body.userData.selectId = "board";
  group.add(body);
  // Black plastic base plate under the can, visible around the rim.
  addBox(group, [r * 2.25, 0.07, r * 2.25], [x, 0.115, z], plastic(0x15181c, 0.6), "board");
}


/** Small LED with a translucent dome cap on top of its base cylinder. */
function addLedDome(group: THREE.Group, x: number, y: number, z: number, radius: number, material: THREE.MeshStandardMaterial): void {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    material
  );
  dome.position.set(x, y, z);
  group.add(dome);
  return;
}

function buildUno(): BoardModel {
  const model: BoardModel = {
    group: new THREE.Group(),
    boardKind: "uno",
    pinNodes: new Map(),
    rgbLeds: [],
    extLeds: [],
    extWires: [],
    extKnobs: [],
    extButtons: []
  };
  const group = model.group;

  // Green PCB with realistic UNO proportions (68.6 x 53.4 mm) and the real
  // R3 routed silhouette (stepped right edge) from the reference photo.
  const unoPcbCanvas = makeUnoPcbCanvas();
  const pcb = makePcbMesh(pcbTopMaterial(unoPcbCanvas), 0x08515f, 6.9, 5.3, 0.16, 0.38, UNO_OUTLINE);
  pcb.userData.selectId = "board";
  pcb.receiveShadow = true;
  group.add(pcb);

  // USB-B port: worn metal shell with rolled rim, dark cavity, cream
  // insulator block and 4 gold contacts — reads as a real B jack from above.
  const usbShellTexture = new THREE.CanvasTexture(makeWornMetalCanvas());
  usbShellTexture.colorSpace = THREE.SRGBColorSpace;
  const usbShell = new THREE.MeshStandardMaterial({
    map: usbShellTexture,
    metalness: 0.55,
    roughness: 0.58
  });
  const usbX = 3.08;
  const usbZ = 1.27;
  addBox(group, [0.9, 0.48, 1.15], [usbX, 0.32, usbZ], usbShell, "usb");
  // The plug opening faces outward (off the board edge), so from above the shell
  // is a plain metal top — only a dark lip shows at the outer edge.
  addBox(group, [0.08, 0.34, 0.86], [usbX + 0.44, 0.3, usbZ], plastic(0x060708, 0.92), "usb");
  const rim = metal(0xd6dadd, 0.42, 0.85);
  addBox(group, [0.05, 0.05, 0.94], [usbX + 0.46, 0.555, usbZ], rim, "usb");
  addBox(group, [0.05, 0.05, 0.94], [usbX + 0.46, 0.11, usbZ], rim, "usb");
  // Stamped seam and two rectangular latch windows on the shell top.
  addBox(group, [0.88, 0.012, 0.03], [usbX, 0.562, usbZ - 0.34], metal(0x8f959b, 0.5, 0.7), "usb");
  addBox(group, [0.88, 0.012, 0.03], [usbX, 0.562, usbZ + 0.34], metal(0x8f959b, 0.5, 0.7), "usb");
  for (const dz of [-0.14, 0.14]) {
    // Shallow stamped indents, not holes: slightly darker metal.
    addBox(group, [0.18, 0.012, 0.08], [usbX - 0.24, 0.561, usbZ + dz], metal(0x7f858b, 0.55, 0.7), "usb");
  }
  // Mounting flanges + through-hole legs where the shell meets the PCB.
  addBox(group, [1.08, 0.06, 0.24], [usbX, 0.13, usbZ - 0.68], metal(0xaab0b5, 0.55, 0.75), "usb");
  addBox(group, [1.08, 0.06, 0.24], [usbX, 0.13, usbZ + 0.68], metal(0xaab0b5, 0.55, 0.75), "usb");
  for (const lx of [-0.28, 0.28]) {
    for (const lz of [-0.68, 0.68]) {
      addCylinder(group, 0.045, 0.12, [usbX + lx, 0.08, usbZ + lz], metal(0xc9ccd0, 0.48, 0.85), "usb");
    }
  }

  // Barrel power jack (black cylinder + silver ring, bottom-left).
  const jack = addCylinder(group, 0.55, 0.5, [3.0, 0.28, -1.55], plastic(0x17191d, 0.55), "usb");
  jack.rotation.x = Math.PI / 2;
  const jackRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 10, 24), metal(0xc0c4c8, 0.52, 0.8));
  jackRing.position.set(3.0, 0.28, -1.31);
  group.add(jackRing);
  // Solder tab beside the jack.
  addBox(group, [0.24, 0.05, 0.18], [2.42, 0.11, -1.72], metal(0xc4cacf, 0.4, 0.85), "board");

  // Digital header: 18 sockets (SCL, SDA, AREF, GND, D13..D0) at the real 2.54 mm pitch.
  UNO_TOP_EXTRA.forEach(([pinId, x], index) => {
    placePin(model, pinId === "GND" ? "GND_TOP" : pinId, pinId, x, UNO_TOP_Z, "#4e5d6b", index, "socket");
  });
  UNO_DIGITAL.forEach((pinId, index) => {
    placePin(model, pinId, pinId, UNO_DIGITAL_X[index], UNO_TOP_Z, "#4e5d6b", index, "socket");
  });

  // Power header (bottom-left) — one continuous female strip like the real board.
  UNO_POWER.forEach((pinId, index) => {
    placePin(model, pinId, pinId, UNO_POWER_X[index], UNO_BOTTOM_Z, "#4e5d6b", index, "socket");
  });

  // Analog header (bottom-right).
  UNO_ANALOG.forEach((pinId, index) => {
    placePin(model, pinId, pinId, UNO_ANALOG_X[index], UNO_BOTTOM_Z, "#3f5568", index, "socket");
  });

  // ATmega328P DIP-28 — lower centre of the board, like the reference photo.
  const chipSide = plastic(0x1a1c20, 0.45);
  const chip = new THREE.Mesh(
    new THREE.BoxGeometry(3.45, 0.2, 0.78),
    [chipSide, chipSide, new THREE.MeshStandardMaterial({ map: makeChipTexture(["ATMEL", "ATMEGA328P U", "35473D", "2039X58"]), roughness: 0.5 }), chipSide, chipSide, chipSide]
  );
  chip.position.set(-1.12, 0.2, -0.75);
  chip.userData.selectId = "chip";
  group.add(chip);
  // DIP-28 legs: 14 metal pins down each side of the package.
  const legMaterial = metal(0xc7cbd0, 0.48, 0.8);
  for (let i = 0; i < 14; i += 1) {
    const lx = -1.12 - 1.575 + i * (3.15 / 13);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), legMaterial);
      leg.position.set(lx, 0.09, -0.75 + side * 0.45);
      group.add(leg);
    }
  }

  // 16 MHz crystal — HC-49S silver capsule with rounded ends and a base flange.
  const crystalMetal = metal(0xb4b8bc, 0.45, 0.8);
  const crystal = addCylinder(group, 0.2, 0.72, [1.75, 0.27, 0.2], crystalMetal, "chip");
  crystal.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const end = addCylinder(group, 0.2, 0.16, [1.75 + sx * 0.44, 0.27, 0.2], crystalMetal, "chip");
    end.rotation.z = Math.PI / 2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), crystalMetal);
    dome.position.set(1.75 + sx * 0.52, 0.27, 0.2);
    dome.scale.set(0.45, 1, 1);
    dome.userData.selectId = "chip";
    group.add(dome);
  }
  addBox(group, [1.16, 0.05, 0.52], [1.75, 0.105, 0.2], metal(0x9aa0a6, 0.55, 0.7), "chip");

  // On-board L LED (D13) — tiny SMD package, like the reference photo.
  const led13Material = new THREE.MeshStandardMaterial({
    color: 0xffcf4d,
    emissive: 0xffb300,
    emissiveIntensity: 0.15,
    roughness: 0.5
  });
  const led13 = addBox(group, [0.2, 0.09, 0.15], [0.98, 0.14, 1.71], led13Material, "led13");
  model.led13 = led13;
  // Invisible hit proxy: the real SMD package is only a few pixels wide, which
  // is a frustrating click target on a touch screen. The proxy never renders.
  const led13Hit = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.2, 0.36),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  led13Hit.position.copy(led13.position);
  led13Hit.userData.selectId = "led13";
  group.add(led13Hit);
  // Halo: a lit D13 has to read from across the room, and the package itself
  // covers only a handful of pixels at board scale.
  const led13Glow = makeGlowSprite(0xffb300, 0.95);
  led13Glow.position.set(led13.position.x, led13.position.y + 0.16, led13.position.z);
  group.add(led13Glow);
  model.led13Glow = led13Glow;

  // ON (green, always lit) and TX/RX (red) indicator LEDs — SMD packages.
  const onLedMaterial = new THREE.MeshStandardMaterial({
    color: 0x67ff8a,
    emissive: 0x22c55e,
    emissiveIntensity: 0.9,
    roughness: 0.5
  });
  const onLed = addBox(group, [0.17, 0.08, 0.13], [-2.13, 0.13, 1.18], onLedMaterial);
  model.onLed = onLed;
  ["TX", "RX"].forEach((text, index) => {
    const z = 1.19 - index * 0.21;
    const material = new THREE.MeshStandardMaterial({
      color: 0xff8a7a,
      emissive: 0xc2410c,
      emissiveIntensity: 0.25,
      roughness: 0.4
    });
    addBox(group, [0.15, 0.08, 0.12], [0.98, 0.13, z], material);
  });

  // Reset button — silver base with an orange soft-touch cap (top-left, like the photo).
  addBox(group, [0.64, 0.26, 0.5], [2.96, 0.23, 2.29], plastic(0xb8bcc0, 0.5, 1.4), "usb");
  addCylinder(group, 0.15, 0.1, [2.96, 0.41, 2.29], rubber(0xd97a2b, 0.58), "usb");

  // Aluminium electrolytic caps beside the power jack, printed on the top face.
  buildElectrolyticCap(group, 1.82, -1.45, 0.3, 0.5);
  buildElectrolyticCap(group, 1.17, -1.45, 0.3, 0.5);

  // ATmega16U2 USB bridge (QFN) with its tiny legs.
  const tin = metal(0xc9ccd0, 0.42, 0.85);
  addBox(group, [0.5, 0.07, 0.55], [1.61, 0.125, 1.0], plastic(0x14161a, 0.5), "chip");
  for (const dx of [-0.27, 0.27]) {
    for (let i = 0; i < 5; i += 1) {
      addBox(group, [0.05, 0.03, 0.05], [1.61 + dx, 0.1, 0.8 + i * 0.1], tin, "chip");
    }
  }

  // JP2 — 3x2 male header with a jumper shunt, next to the reset button.
  addBox(group, [0.82, 0.2, 0.5], [1.65, 0.2, 1.98], plastic(0x15181c, 0.62), "board");
  for (const dx of [-0.26, 0, 0.26]) {
    for (const dz of [-0.13, 0.13]) {
      addCylinder(group, 0.04, 0.36, [1.65 + dx, 0.36, 1.98 + dz], tin, "board");
      addSolderJoint(group, 1.65 + dx, 1.98 + dz);
    }
  }
  addBox(group, [0.3, 0.16, 0.34], [1.39, 0.46, 1.98], plastic(0x1a1d22, 0.55), "board");

  // Tantalum capacitor (yellow body with a polarity band) near the USB port.
  addBox(group, [0.33, 0.14, 0.5], [3.1, 0.16, 0.25], plastic(0xd8b84a, 0.55), "board");
  addBox(group, [0.34, 0.02, 0.16], [3.1, 0.235, 0.09], plastic(0x1a1c20, 0.6), "board");
  for (const dz of [-0.25, 0.25]) {
    addBox(group, [0.3, 0.1, 0.05], [3.1, 0.14, 0.25 + dz], tin, "board");
  }

  // SOT-223 regulator beside the power jack.
  addBox(group, [0.42, 0.1, 0.72], [2.78, 0.14, -0.6], plastic(0x14161a, 0.5), "chip");
  for (const dz of [-0.24, 0, 0.24]) {
    addBox(group, [0.1, 0.05, 0.08], [2.53, 0.1, -0.6 + dz], tin, "chip");
  }
  addBox(group, [0.12, 0.05, 0.5], [3.02, 0.1, -0.6], tin, "chip");

  // Surface-mount passives placed from the reference photo.
  for (const part of UNO_SMD_PARTS) {
    addSmdPart(group, part);
  }

  // ICSP 2x3 header (right edge, matches the real board): black base + tin pins.
  addBox(group, [0.56, 0.2, 0.82], [-2.84, 0.2, 0.39], plastic(0x15181c, 0.62), "board");
  for (const dx of [-0.13, 0.13]) {
    for (const dz of [-0.26, 0, 0.26]) {
      addCylinder(group, 0.04, 0.36, [-2.84 + dx, 0.36, 0.39 + dz], tin, "board");
    }
  }

  return model;
}

function buildKzb(): BoardModel {
  const model: BoardModel = {
    group: new THREE.Group(),
    boardKind: "kzb",
    pinNodes: new Map(),
    rgbLeds: [],
    extLeds: [],
    extWires: [],
    extKnobs: [],
    extButtons: []
  };
  const group = model.group;

  // Matte black PCB (mPython board proportions), rounded corners.
  const kzbPcbCanvas = makeKzbPcbCanvas();
  const pcb = makePcbMesh(pcbTopMaterial(kzbPcbCanvas), 0x0a0f16, 8.0, 5.6, 0.16, 0.5);
  pcb.userData.selectId = "board";
  pcb.receiveShadow = true;
  group.add(pcb);

  // OLED screen frame + live display surface (top-right, like the real board).
  addBox(group, [3.2, 0.14, 2.6], [1.5, 0.18, 0.55], plastic(0x05070a, 0.4), "screen");
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 512;
  screenCanvas.height = 400;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screenMaterial = new THREE.MeshBasicMaterial({ map: screenTexture });
  const screenSurface = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.2), screenMaterial);
  // Spin the plane 180° in its own plane before tilting it flat: the photo camera
  // looks at the board with +z up, so the raw plane UVs put the canvas top edge
  // at world -z and every glyph reads upside down without this flip.
  screenSurface.rotation.set(-Math.PI / 2, 0, Math.PI);
  screenSurface.position.set(1.5, 0.26, 0.55);
  screenSurface.userData.selectId = "screen";
  group.add(screenSurface);
  model.screen = { canvas: screenCanvas, texture: screenTexture };
  drawScreen(model.screen.canvas, []);

  // Capacitive touch pads P-Y-T-H-O-N along the top edge (gold discs).
  for (let index = 0; index < 6; index += 1) {
    const pad = addCylinder(group, 0.13, 0.045, [-2.9 + index * 1.1, 0.115, 2.42], metal(GOLD, 0.42, 0.8));
    pad.userData.selectId = "board";
  }

  // USB-C receptacle in the top-right corner + power slide switch.
  addBox(group, [0.5, 0.16, 0.44], [3.15, 0.18, 2.42], metal(0xc9ccd0, 0.48, 0.85));
  addBox(group, [0.3, 0.05, 0.22], [3.15, 0.27, 2.42], plastic(0x0a0c0f, 0.8));
  addBox(group, [0.24, 0.12, 0.36], [-3.62, 0.18, -2.32], plastic(0xd9dde1, 0.5));

  // Buttons A/B (silver caps, left column) — button A drives GPIO39.
  const btnMaterial = metal(0xc9ccd0, 0.42, 0.8, 1.8);
  model.btnA = addCylinder(group, 0.3, 0.2, [-3.05, 0.24, 1.45], btnMaterial, "btnA");
  addCylinder(group, 0.3, 0.2, [-3.05, 0.24, 0.45], btnMaterial, "btnB");
  const labelA = makeLabel("A", "#dfe3e6", 0.45);
  labelA.position.set(-3.05, 0.65, 1.45);
  group.add(labelA);
  const labelB = makeLabel("B", "#dfe3e6", 0.45);
  labelB.position.set(-3.05, 0.65, 0.45);
  group.add(labelB);

  // Three onboard WS2812 RGB LEDs (top-right edge) — flat SMD packages on P7.
  [1.85, 1.15, 0.45].forEach((z) => {
    const led = addBox(group, [0.34, 0.1, 0.34], [3.45, 0.15, z], new THREE.MeshStandardMaterial({
      color: 0xf2f6f8,
      emissive: 0x000000,
      emissiveIntensity: 1,
      roughness: 0.35
    }), "rgb");
    model.rgbLeds.push(led);
  });
  const rgbLabel = makeLabel("RGB", "#9aa4ad", 0.6);
  rgbLabel.position.set(3.45, 0.7, 2.15);
  group.add(rgbLabel);

  // ESP32 shield can — brushed aluminium with engraved module name.
  const brushedSide = new THREE.MeshStandardMaterial({
    map: canvasTexture(makeBrushedCanvas()),
    roughness: Math.min(1, 0.28 / grainMean("metal")),
    metalness: 0.85,
    roughnessMap: grainTexture("metal"),
    bumpMap: grainTexture("metal"),
    bumpScale: 0.005
  });
  const brushedTop = new THREE.MeshStandardMaterial({
    map: canvasTexture(makeBrushedCanvas("ESP32-WROOM")),
    roughness: Math.min(1, 0.28 / grainMean("metal")),
    metalness: 0.85,
    roughnessMap: grainTexture("metal"),
    bumpMap: grainTexture("metal"),
    bumpScale: 0.005
  });
  const shield = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.2, 1.5),
    [brushedSide, brushedSide, brushedTop, brushedSide, brushedSide, brushedSide]
  );
  shield.position.set(-1.3, 0.2, -0.9);
  // Half-turn so the engraved ESP32-WROOM reads upright at the photo camera.
  shield.rotation.y = Math.PI;
  shield.userData.selectId = "chip";
  group.add(shield);

  // Gold-finger edge connector (bottom edge) — the real board's "pins".
  for (let index = 0; index < 20; index += 1) {
    addBox(group, [0.16, 0.22, 0.07], [-3.3 + index * 0.35, 0.02, -2.84], metal(GOLD, 0.42, 0.85));
  }

  // SMD passives: tan resistor/cap blocks scattered on the open board areas.
  const kzbSmd = plastic(0xd7cfae, 0.62);
  for (const [sx, sz] of KZB_PASSIVES) {
    addBox(group, [0.16, 0.045, 0.09], [sx, 0.105, sz], kzbSmd, "board");
  }
  // Small SMD ICs beside the ESP32 shield, under the OLED and near the top
  // edge — matching the canvas land patterns.
  addBox(group, [0.5, 0.07, 0.4], [-2.6, 0.125, -1.2], plastic(0x101216, 0.55), "chip");
  addBox(group, [0.42, 0.06, 0.32], [2.4, 0.12, -1.35], plastic(0x12141a, 0.55), "chip");
  addBox(group, [0.4, 0.06, 0.3], [1.05, 0.115, 2.26], plastic(0x12141a, 0.55), "chip");

  // Pin labels mapped onto physical landmarks.
  placePin(model, "GPIO39", "GPIO39", -2.55, 1.45, "#e6c26a").needle.visible = false;
  model.pinNodes.get("GPIO39")!.cap.visible = false;
  (model.pinNodes.get("GPIO39")!.base ?? []).forEach((mesh) => { mesh.visible = false; });
  placePin(model, "P7", "P7", 3.45, 2.5, "#e6c26a").needle.visible = false;
  model.pinNodes.get("P7")!.cap.visible = false;
  (model.pinNodes.get("P7")!.base ?? []).forEach((mesh) => { mesh.visible = false; });
  placePin(model, "P0", "P0", -3.55, -1.6, "#8a939c");
  placePin(model, "3V3", "3V3", -3.55, -0.9, "#8a939c");
  placePin(model, "GND", "GND", -3.55, -0.2, "#8a939c");

  return model;
}

/* ------------------------------------------------------------------ */
/* External circuit: breadboard + jumper wires + through-hole parts    */
/* ------------------------------------------------------------------ */

function unoPinPos(pinId: string): { x: number; z: number } {
  const di = UNO_DIGITAL.indexOf(pinId);
  if (di >= 0) {
    return { x: UNO_DIGITAL_X[di], z: UNO_TOP_Z };
  }
  const ai = UNO_ANALOG.indexOf(pinId);
  if (ai >= 0) {
    return { x: UNO_ANALOG_X[ai], z: UNO_BOTTOM_Z };
  }
  const pi = UNO_POWER.indexOf(pinId);
  if (pi >= 0) {
    return { x: UNO_POWER_X[pi], z: UNO_BOTTOM_Z };
  }
  return { x: 0, z: 2.28 };
}

const WIRE_RED = 0xd23a2a;
const WIRE_BLACK = 0x1e2024;
const WIRE_YELLOW = 0xd9b536;

/** Classic 400-point breadboard: ivory base, hole grid, center channel, power rails. */
function makeBreadboardCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 544;
  const ctx = canvas.getContext("2d")!;
  const rng = makeRng(31415);
  ctx.fillStyle = "#f2efe8";
  ctx.fillRect(0, 0, 1024, 544);
  for (let i = 0; i < 500; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? "#eae6dd" : "#f8f6f0";
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(rng() * 1024, rng() * 544, 8 + rng() * 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Center channel.
  ctx.fillStyle = "#dcd7cb";
  ctx.fillRect(0, 252, 1024, 40);
  ctx.strokeStyle = "#c9c3b5";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 252, 1024, 40);
  // Power rails (red/blue stripes top and bottom).
  ctx.fillStyle = "#c23b2a";
  ctx.fillRect(0, 26, 1024, 7);
  ctx.fillStyle = "#2a55c2";
  ctx.fillRect(0, 46, 1024, 7);
  ctx.fillRect(0, 511, 1024, 7);
  ctx.fillStyle = "#c23b2a";
  ctx.fillRect(0, 491, 1024, 7);
  // Hole grid (two columns per row around the channel + rails).
  const drawHole = (x: number, y: number) => {
    ctx.fillStyle = "#2c2f33";
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0d0e10";
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let x = 30; x < 1024; x += 26) {
    for (let y = 84; y <= 226; y += 24) {
      drawHole(x, y);
    }
    for (let y = 318; y <= 460; y += 24) {
      drawHole(x, y);
    }
    for (const y of [70, 60, 484, 494]) {
      drawHole(x, y);
    }
  }

  // Usage grime: finger smudges, dust shading, hole rims greyed by contacts.
  for (let i = 0; i < 9; i += 1) {
    const x = rng() * 1024;
    const y = rng() * 544;
    const r = 30 + rng() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(120,112,96,${0.05 + rng() * 0.06})`);
    g.addColorStop(1, "rgba(120,112,96,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(150,142,124,0.05)" : "rgba(255,255,255,0.05)";
    ctx.fillRect(rng() * 1024, rng() * 544, 1.4, 1.4);
  }

  return canvas;
}

function buildBreadboard(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, 5.0);
  const canvas = makeBreadboardCanvas();
  const texture = canvasTexture(canvas);
  const top = new THREE.MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    // Dark holes sit below the ivory surface — negative bump carves them in.
    bumpScale: -0.012,
    roughness: Math.min(1, 0.62 / grainMean("plastic")),
    roughnessMap: grainTexture("plastic"),
    metalness: 0.0
  });
  // Rounded routed base, same construction as the PCBs: real breadboards have
  // radiused corners and a bevelled top edge, not saw-cut 90° corners.
  const base = makePcbMesh(top, 0xd9d4c9, 6.4, 3.4, 0.3, 0.12);
  base.position.set(0, 0.02, 0);
  base.receiveShadow = true;
  group.add(base);
  // Raised clip around the base.
  const frame = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 3.5), plastic(0xd0cbbd, 0.6, 1.5));
  frame.position.set(0, 0.06, 0);
  group.add(frame);
  return group;
}

function addWire(
  group: THREE.Group,
  points: [number, number, number][],
  pinId: string,
  color: number,
  store: { pin: string; material: THREE.MeshStandardMaterial }[]
): void {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geometry = new THREE.TubeGeometry(curve, 36, 0.055, 8, false);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: Math.min(1, 0.58 / grainMean("plastic")),
    metalness: 0.05,
    roughnessMap: grainTexture("plastic")
  });
  group.add(new THREE.Mesh(geometry, material));
  // Bare tin stub where the jumper end plugs into its hole — the glinting
  // point of contact a real jumper wire shows below the insulation.
  const end = points[points.length - 1];
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), metal(0xc9ccd0, 0.35, 0.85));
  stub.position.set(end[0], end[1] - 0.06, end[2]);
  group.add(stub);
  store.push({ pin: pinId, material });
}

/** Signal jumper: arcs from a board header pin down into the breadboard. */
function wireSignal(
  group: THREE.Group,
  from: { x: number; z: number },
  to: { x: number; z: number },
  pinId: string,
  color: number,
  store: { pin: string; material: THREE.MeshStandardMaterial }[]
): void {
  addWire(group, [
    [from.x, 0.45, from.z],
    [from.x * 0.55 + to.x * 0.45, 1.55, from.z + 1.3],
    [to.x, 1.05, to.z - 1.1],
    [to.x, 0.38, to.z]
  ], pinId, color, store);
}

/** Ground jumper: loops around the left edge of the board (power header is on the far side). */
function wireGround(
  group: THREE.Group,
  to: { x: number; z: number },
  pinId: string,
  store: { pin: string; material: THREE.MeshStandardMaterial }[]
): void {
  addWire(group, [
    [UNO_POWER_X[5], 0.45, UNO_BOTTOM_Z],
    [-4.9, 1.05, -1.1],
    [-5.3, 1.25, 2.2],
    [-4.6, 0.95, 4.7],
    [to.x, 0.38, to.z]
  ], pinId, WIRE_BLACK, store);
}

/** 5V jumper: loops around the right edge of the board. */
function wireFiveVolt(
  group: THREE.Group,
  to: { x: number; z: number },
  pinId: string,
  store: { pin: string; material: THREE.MeshStandardMaterial }[]
): void {
  addWire(group, [
    [-0.49, 0.58, -2.28],
    [4.9, 1.05, -0.8],
    [5.3, 1.25, 2.6],
    [4.5, 0.95, 4.7],
    [to.x, 0.38, to.z]
  ], pinId, WIRE_RED, store);
}

function addLeg(parent: THREE.Group, x: number, z: number): void {
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), metal(0x8a8f96, 0.35, 0.7));
  leg.position.set(x, 0.3, z);
  parent.add(leg);
}

function buildExternalLed(color: number): { group: THREE.Group; dome: THREE.Mesh } {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 20), new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.25,
    transparent: true,
    opacity: 0.85,
    emissive: color,
    emissiveIntensity: 0.15
  }));
  base.position.set(0, 0.42, 0);
  group.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), base.material);
  dome.position.set(0, 0.49, 0);
  group.add(dome);
  addLeg(group, -0.14, 0);
  addLeg(group, 0.14, 0);
  return { group, dome: base };
}

/** 220 ohm resistor: beige body + red-red-brown-gold bands, lying across two rows. */
function buildExternalResistor(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.52, 14), plastic(0xd7c49a, 0.5));
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.4, 0);
  group.add(body);
  const bands = [0xc23b2a, 0xc23b2a, 0x8a5a24, 0xd8b34a];
  bands.forEach((bandColor, index) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.055, 14), plastic(bandColor, 0.45));
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.4, -0.16 + index * 0.1);
    group.add(band);
  });
  const leadA = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), metal(0x9aa0a8, 0.3, 0.8));
  leadA.rotation.x = Math.PI / 2;
  leadA.position.set(0, 0.4, -0.49);
  group.add(leadA);
  const leadB = leadA.clone();
  leadB.position.z = 0.49;
  group.add(leadB);
  return group;
}

function buildExternalButton(): { group: THREE.Group; cap: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.44), plastic(0x1b1e22, 0.45));
  body.position.set(0, 0.48, 0);
  group.add(body);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 20), plastic(0x35393e, 0.4));
  cap.position.set(0, 0.66, 0);
  group.add(cap);
  addLeg(group, -0.18, -0.14);
  addLeg(group, 0.18, -0.14);
  addLeg(group, -0.18, 0.14);
  addLeg(group, 0.18, 0.14);
  return { group, cap };
}

function buildExternalPot(): { group: THREE.Group; knob: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.5), plastic(0x2a5aa8, 0.5));
  body.position.set(0, 0.5, 0);
  group.add(body);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 20), plastic(0x22262b, 0.4));
  knob.position.set(0, 0.73, 0);
  const marker = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.3), plastic(0xe8ecef, 0.4));
  marker.position.set(0, 0.06, 0.12);
  knob.add(marker);
  group.add(knob);
  addLeg(group, -0.22, -0.1);
  addLeg(group, 0, -0.1);
  addLeg(group, 0.22, -0.1);
  return { group, knob };
}

function buildExternalBuzzer(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 24), plastic(0x101215, 0.62));
  body.position.set(0, 0.5, 0);
  group.add(body);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 24), plastic(0x1c1f24, 0.62));
  top.position.set(0, 0.66, 0);
  group.add(top);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), plastic(0x000000, 0.6));
  hole.position.set(0, 0.68, 0);
  group.add(hole);
  addLeg(group, -0.12, 0);
  addLeg(group, 0.12, 0);
  return group;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((item) => item.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

/** (Re)builds the breadboard circuit when the lesson's external part list changes. */
function refreshExternal(model: BoardModel, state: Board3DState, board: Board): void {
  if (model.boardKind !== "uno") {
    return;
  }
  const key = JSON.stringify(state.externalParts.map((part) => [part.type, part.pin ?? ""]));
  if (key === model.externalKey) {
    return;
  }
  model.externalKey = key;
  if (model.externalGroup) {
    disposeGroup(model.externalGroup);
    model.group.remove(model.externalGroup);
    model.externalGroup = undefined;
  }
  model.extLeds = [];
  model.extWires = [];
  model.extKnobs = [];
  model.extButtons = [];
  if (model.breadboard) {
    model.group.remove(model.breadboard);
    model.breadboard = undefined;
  }
  const externals = state.externalParts.filter((part) => part.type !== "screen" && part.type !== "resistor");
  const hasResistor = state.externalParts.some((part) => part.type === "resistor");
  if (externals.length === 0) {
    return;
  }
  model.breadboard = buildBreadboard();
  model.group.add(model.breadboard);
  model.breadboard.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = true;
      // Parts and jumper wires drop real shadows onto the ivory surface.
      node.receiveShadow = true;
    }
  });
  const group = new THREE.Group();
  model.externalGroup = group;
  model.group.add(group);

  const slots = [0.7, 2.3, -0.9, -2.4];
  let slotIndex = 0;

  // Maps a sim part to the documenting part entry in boards.json so clicks
  // open the same description card as board-mounted components.
  const partIdFor = (pin: string): string | undefined =>
    board.parts.find((entry) => pin !== "" && entry.pins.includes(pin))?.id;

  const tagSelectable = (node: THREE.Object3D, id: string | undefined) => {
    if (id) {
      node.traverse((child) => {
        child.userData.selectId = id;
      });
    }
  };

  for (const part of externals) {
    const x = slots[slotIndex % slots.length];
    slotIndex += 1;
    const pinId = part.pin ?? "";
    const selectId = partIdFor(pinId);

    if (part.type === "led") {
      const led = buildExternalLed(0xd4442c);
      led.group.position.set(x, 0, 4.75);
      tagSelectable(led.group, selectId);
      group.add(led.group);
      model.extLeds.push({ pin: pinId, mesh: led.dome, base: 0xd4442c });
      wireSignal(group, unoPinPos(pinId), { x: x - 0.14, z: 4.75 }, pinId, WIRE_RED, model.extWires);
      if (hasResistor) {
        const resistor = buildExternalResistor();
        resistor.position.set(x + 0.55, 0, 5.15);
        tagSelectable(resistor, selectId);
        group.add(resistor);
        wireGround(group, { x: x + 0.95, z: 5.15 }, "GND", model.extWires);
        addWire(group, [
          [x + 0.14, 0.35, 4.75],
          [x + 0.3, 0.6, 4.9],
          [x + 0.42, 0.42, 5.15]
        ], "GND", WIRE_BLACK, model.extWires);
      } else {
        wireGround(group, { x: x + 0.14, z: 4.75 }, "GND", model.extWires);
      }
    } else if (part.type === "button") {
      const button = buildExternalButton();
      button.group.position.set(x, 0, 4.85);
      tagSelectable(button.group, selectId);
      group.add(button.group);
      model.extButtons.push({ pin: pinId, cap: button.cap, restY: button.cap.position.y });
      wireSignal(group, unoPinPos(pinId), { x: x - 0.18, z: 4.71 }, pinId, WIRE_YELLOW, model.extWires);
      wireGround(group, { x: x + 0.18, z: 4.99 }, "GND", model.extWires);
    } else if (part.type === "slider") {
      const pot = buildExternalPot();
      pot.group.position.set(x, 0, 4.85);
      tagSelectable(pot.group, selectId);
      group.add(pot.group);
      model.extKnobs.push(pot.knob);
      wireSignal(group, unoPinPos(pinId), { x, z: 4.75 }, pinId, WIRE_YELLOW, model.extWires);
      wireFiveVolt(group, { x: x - 0.35, z: 4.95 }, "5V", model.extWires);
      wireGround(group, { x: x + 0.35, z: 4.95 }, "GND", model.extWires);
    } else if (part.type === "buzzer") {
      const buzzer = buildExternalBuzzer();
      buzzer.position.set(x, 0, 4.85);
      tagSelectable(buzzer, selectId);
      group.add(buzzer);
      wireSignal(group, unoPinPos(pinId), { x: x - 0.12, z: 4.85 }, pinId, WIRE_RED, model.extWires);
      wireGround(group, { x: x + 0.12, z: 4.85 }, "GND", model.extWires);
    }
  }

  group.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = true;
    }
  });
}

/** Live updates for the external circuit: wire glow, LED emissive, knob angle. */
function refreshExternalDynamic(model: BoardModel, state: Board3DState): void {
  for (const item of model.extLeds) {
    const value = pinReadValue(item.pin, state);
    const material = item.mesh.material as THREE.MeshPhysicalMaterial;
    material.emissiveIntensity = value > 0 ? 1.4 : 0.15;
  }
  for (const wire of model.extWires) {
    const value = pinReadValue(wire.pin, state);
    if (value > 0) {
      wire.material.emissive.setHex(0xff3b30);
      wire.material.emissiveIntensity = Math.max(0.3, Math.min(1.0, value));
    } else {
      wire.material.emissive.setHex(0x000000);
    }
  }
  for (const knob of model.extKnobs) {
    // The stage slider feeds analogPins.A0 as a raw 0..1023 ADC reading; the
    // knob sweeps roughly 270 degrees across that range.
    const value = Math.min(1, Math.max(0, (state.analogPins["A0"] ?? 512) / 1023));
    knob.rotation.y = value * 4.7;
  }
  for (const item of model.extButtons) {
    const pressed = (state.pressedPins[item.pin] ?? 0) > 0;
    item.cap.position.y = pressed ? item.restY - 0.05 : item.restY;
    const material = item.cap.material as THREE.MeshStandardMaterial;
    material.emissive.setHex(pressed ? 0xff3b30 : 0x000000);
    material.emissiveIntensity = pressed ? 0.55 : 0;
  }
  if (model.btnA) {
    model.btnA.position.y = (state.pressedPins["GPIO39"] ?? 0) > 0 ? 0.19 : 0.24;
  }
}

function drawScreen(canvas: HTMLCanvasElement, lines: string[]): void {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#02080d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0d2f3f";
  ctx.fillRect(0, 0, canvas.width, 56);
  ctx.font = "bold 30px 'Consolas', monospace";
  ctx.fillStyle = "#66d9ff";
  ctx.textAlign = "left";
  ctx.fillText("mPython", 16, 40);
  ctx.font = "26px 'Consolas', monospace";
  ctx.fillStyle = "#a8ecff";
  const shown = lines.slice(-7);
  shown.forEach((line, index) => {
    ctx.fillText(line.slice(0, 22), 16, 110 + index * 40);
  });
  if (lines.length === 0) {
    ctx.fillStyle = "#2e6f86";
    ctx.fillText("serial monitor", 16, 130);
  }
}

function pinReadValue(
  pinId: string,
  state: Board3DState,
  fallback = 0
): number {
  const analog = state.analogPins[pinId];
  if (typeof analog === "number") {
    // Analog inputs (A0..A5) carry raw 0..1023 ADC readings; PWM outputs 0..255.
    const full = /^A\d+$/.test(pinId) ? 1023 : 255;
    return analog > 0 ? Math.min(1, analog / full) : 0;
  }
  return state.activePins[pinId] ?? fallback;
}

function refreshPinVisuals(model: BoardModel, state: Board3DState): void {
  for (const [pinId, node] of model.pinNodes) {
    const isAvoid = state.avoidPins.includes(pinId);
    const isLesson = state.lessonPins.includes(pinId);
    const value = pinReadValue(pinId, state);

    // Glow target: socket mouth (photo-accurate UNO) or the needle itself.
    const glowMesh = node.mouth ?? node.needle;
    const glowMaterial = glowMesh.material as THREE.MeshStandardMaterial;
    if (isAvoid) {
      glowMaterial.color.setHex(node.mouth ? 0x2c3136 : 0x555b61);
      glowMaterial.emissive.setHex(0x000000);
    } else {
      glowMaterial.color.setHex(node.mouth ? 0x05070a : GOLD);
      // Active pins glow red; PWM pins glow at proportional intensity.
      if (value > 0) {
        glowMaterial.emissive.setHex(0xff3b30);
        glowMaterial.emissiveIntensity = Math.max(0.55, Math.min(1.6, value + 0.2));
      } else {
        glowMaterial.emissive.setHex(0x000000);
      }
    }

    // Lesson ring: amber halo above the socket.
    const ringY = node.mouth ? 0.52 : 0.44;
    if (isLesson && !node.ring) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.05, 10, 28),
        new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0xffb300, emissiveIntensity: 1.2 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(node.cap.position.x, ringY, node.cap.position.z);
      model.group.add(ring);
      node.ring = ring;
    } else if (!isLesson && node.ring) {
      model.group.remove(node.ring);
      node.ring.geometry.dispose();
      node.ring = undefined;
    }

    // Label colors: red for lesson pins, dim gray strikethrough-like for avoid pins.
    const material = node.label.material as THREE.SpriteMaterial;
    if (isLesson) {
      material.color.setHex(0xff5a5a);
    } else if (isAvoid) {
      material.color.setHex(0x4c545c);
    } else {
      material.color.setHex(0xffffff);
    }
  }
}

function refreshLeds(model: BoardModel, state: Board3DState): void {
  if (model.led13) {
    const material = model.led13.material as THREE.MeshStandardMaterial;
    const on = (state.activePins["D13"] ?? 0) > 0;
    material.emissiveIntensity = on ? 2.0 : 0.15;
    material.color.setHex(on ? 0x2a1c05 : 0xffcf4d);
    if (model.led13Glow) {
      model.led13Glow.visible = on;
      model.led13Glow.material.opacity = on ? 0.8 : 0;
    }
  }
  const [r, g, b] = [
    state.rgb.r / 255,
    state.rgb.g / 255,
    state.rgb.b / 255
  ];
  for (const led of model.rgbLeds) {
    const material = led.material as THREE.MeshStandardMaterial;
    material.emissive.setRGB(r, g, b);
    const on = r + g + b > 0;
    // While lit, darken the lens so studio lights can't wash the color out —
    // a lit WS2812 shows saturated color through a darkened package.
    material.emissiveIntensity = on ? 2.2 : 0.05;
    material.color.setHex(on ? 0x15181c : 0xf2f6f8);
  }
  if (model.onLed) {
    (model.onLed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
  }
}

function refreshScreen(model: BoardModel, state: Board3DState): void {
  if (!model.screen) {
    return;
  }
  drawScreen(model.screen.canvas, state.serialLines);
  model.screen.texture.needsUpdate = true;
}

export function mountBoard3D(
  container: HTMLElement,
  board: Board,
  initial: Board3DState,
  onSelectPart: (id: string) => void
): Board3DHandle {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    30,
    container.clientWidth / Math.max(container.clientHeight, 1),
    0.1,
    100
  );
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = STUDIO.exposure;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap was removed from three.js; PCFShadowMap is what the
  // renderer falls back to anyway, so ask for it directly and keep the
  // console clean.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";
  renderer.domElement.style.cursor = "grab";

  scene.add(new THREE.HemisphereLight(STUDIO.hemi.sky, STUDIO.hemi.ground, STUDIO.hemi.intensity));
  const key = new THREE.DirectionalLight(STUDIO.key.color, STUDIO.key.intensity);
  key.position.set(...STUDIO.key.position);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -11;
  key.shadow.camera.right = 11;
  key.shadow.camera.top = 11;
  key.shadow.camera.bottom = -11;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 6;
  scene.add(key);
  const fill = new THREE.DirectionalLight(STUDIO.fill.color, STUDIO.fill.intensity);
  fill.position.set(...STUDIO.fill.position);
  scene.add(fill);

  // Soft contact shadow under the board — grounds the model like a product photo.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.ShadowMaterial({ opacity: STUDIO.groundShadow })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.001;
  ground.receiveShadow = true;
  scene.add(ground);

  // Room environment map: gives metals and the glossy solder mask real reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = STUDIO.envIntensity;
  pmrem.dispose();

  const model = board.id === "kzb" ? buildKzb() : buildUno();
  scene.add(model.group);
  model.group.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = true;
    }
  });

  // Map each pin to the part that documents it (parts carry a pins array).
  const pinToPart = new Map<string, string>();
  for (const part of board.parts) {
    for (const pin of part.pins) {
      if (!pinToPart.has(pin)) {
        pinToPart.set(pin, part.id);
      }
    }
  }

  /* Hover feedback: soft emissive highlight + a floating name tooltip. */
  const tooltip = document.createElement("div");
  tooltip.style.cssText =
    "position:absolute;pointer-events:none;padding:4px 10px;border-radius:6px;" +
    "background:rgba(18,24,30,0.9);color:#eef2f5;font-size:12px;line-height:1.5;" +
    "white-space:nowrap;transform:translate(14px,-32px);z-index:5;display:none;";
  if (!container.style.position) {
    container.style.position = "relative";
  }
  container.appendChild(tooltip);

  const HOVER_COLOR = new THREE.Color(0x3f6fa5);
  const partById = new Map(board.parts.map((part) => [part.id, part]));
  let hoveredId: string | undefined;
  let highlighted: { material: THREE.MeshStandardMaterial; color: THREE.Color; intensity: number }[] = [];

  const nameFor = (id: string): string | undefined => {
    if (id.startsWith("pin:")) {
      const partId = pinToPart.get(id.slice(4));
      return partId ? partById.get(partId)?.label : undefined;
    }
    return partById.get(id)?.label;
  };

  const clearHighlight = () => {
    for (const item of highlighted) {
      item.material.emissive.copy(item.color);
      item.material.emissiveIntensity = item.intensity;
    }
    highlighted = [];
  };

  const setHovered = (id: string | undefined, event?: PointerEvent) => {
    if (id !== hoveredId) {
      clearHighlight();
      hoveredId = id;
      if (id && !id.startsWith("pin:")) {
        // Pins already carry amber rings / level glow; highlight only other parts.
        model.group.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh && node.userData.selectId === id) {
            const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
            for (const item of Array.isArray(material) ? material : [material]) {
              if (!item || !(item as THREE.MeshStandardMaterial).emissive) {
                continue; // Materials without emissive (e.g. the OLED screen) cannot be tinted.
              }
              if (item.emissive.getHex() !== 0) {
                continue; // Animated glow (LED domes) manages its own emissive.
              }
              highlighted.push({ material: item, color: item.emissive.clone(), intensity: item.emissiveIntensity });
              item.emissive.copy(HOVER_COLOR);
              item.emissiveIntensity = 0.85;
            }
          }
        });
      }
    }
    if (event && id) {
      const name = nameFor(id);
      if (name) {
        const rect = container.getBoundingClientRect();
        tooltip.textContent = name;
        tooltip.style.left = `${event.clientX - rect.left}px`;
        tooltip.style.top = `${event.clientY - rect.top}px`;
        tooltip.style.display = "block";
        return;
      }
    }
    tooltip.style.display = "none";
  };

  // Spherical orbit: manual drag-to-rotate + wheel zoom.
  // Defaults reproduce the reference photos: a near top-down studio product shot
  // with the DIGITAL header at the top and USB-B on the left edge.
  let theta = -3.13;
  let phi = 0.15;
  let radius = 15.2;
  const target = new THREE.Vector3(0, 0.05, 0.8);
  /** The learner took the camera over (drag or wheel) — stop re-framing. */
  let userMoved = false;
  /** Whether the view is currently framed for board + breadboard. */
  let framedCircuit = false;

  const applyCamera = () => {
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(target);
  };

  /**
   * Board-only framing keeps the tuned product-shot distance. With a breadboard
   * the scene spans z -2.7..6.6, so the board-centred framing clips the far half
   * of the breadboard — and the button cap or knob sitting on it — off the top
   * edge. Re-centre on the whole circuit and back off until it fits.
   */
  const frameFor = (hasCircuit: boolean) => {
    framedCircuit = hasCircuit;
    if (!hasCircuit) {
      target.z = 0.8;
      radius = 15.2;
      applyCamera();
      return;
    }
    const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfH = halfV * camera.aspect;
    const depth = 10.6; // board + gap + breadboard, with a margin at both ends
    const width = 8.4;
    target.z = 1.95;
    radius = Math.max(depth / 2 / halfV, width / 2 / halfH);
    applyCamera();
  };
  applyCamera();

  let dragState: { x: number; y: number; theta: number; phi: number; moved: number } | null = null;

  const onPointerDown = (event: PointerEvent) => {
    // Synthetic pointers (tests, automation) are not active — capture is best-effort.
    try {
      renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // Ignore.
    }
    setHovered(undefined);
    tooltip.style.display = "none";
    dragState = { x: event.clientX, y: event.clientY, theta, phi, moved: 0 };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!dragState) {
      // Hover feedback: pointer cursor over clickable parts.
      const hovered = pickSelectId(event);
      setHovered(hovered, event);
      renderer.domElement.style.cursor = hovered ? "pointer" : "grab";
      return;
    }
    const dx = event.clientX - dragState.x;
    const dy = event.clientY - dragState.y;
    dragState.moved = Math.max(dragState.moved, Math.abs(dx) + Math.abs(dy));
    theta = dragState.theta + dx * 0.008;
    phi = Math.min(1.45, Math.max(0.18, dragState.phi - dy * 0.006));
    if (dragState.moved >= 6) {
      userMoved = true;
    }
    applyCamera();
  };
  const onPointerUp = (event: PointerEvent) => {
    if (dragState && dragState.moved < 6) {
      const id = pickSelectId(event);
      if (id) {
        if (id.startsWith("pin:")) {
          const pinId = id.slice(4);
          onSelectPart(pinToPart.get(pinId) ?? id);
        } else {
          onSelectPart(id);
        }
      }
    }
    dragState = null;
    // Pointer may still rest on a part after the click — restore hover feedback.
    const id = pickSelectId(event);
    setHovered(id, event);
  };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    userMoved = true;
    radius = Math.min(MAX_RADIUS, Math.max(5, radius + event.deltaY * 0.006));
    applyCamera();
  };
  /** Returns the selectId under the pointer, or undefined when nothing is hit. */
  const pickSelectId = (event: PointerEvent): string | undefined => {
    const rect = renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(model.group.children, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && !node.userData.selectId) {
        node = node.parent;
      }
      const id = node?.userData.selectId as string | undefined;
      if (!id || id === "board") {
        continue;
      }
      return id;
    }
    return undefined;
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

  const observer = new ResizeObserver(() => {
    const width = container.clientWidth;
    const height = Math.max(container.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    if (!userMoved) {
      frameFor(framedCircuit);
    }
  });
  observer.observe(container);

  let state: Board3DState = initial;
  let screenDirty = true;
  const render = () => {
    refreshExternal(model, state, board);
    const hasCircuit = model.breadboard !== undefined;
    if (!userMoved && hasCircuit !== framedCircuit) {
      frameFor(hasCircuit);
    }
    refreshExternalDynamic(model, state);
    refreshPinVisuals(model, state);
    refreshLeds(model, state);
    if (screenDirty) {
      refreshScreen(model, state);
      screenDirty = false;
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  };
  let frame = requestAnimationFrame(render);

  return {
    update(next: Board3DState) {
      if (next.serialLines.join("\n") !== state.serialLines.join("\n")) {
        screenDirty = true;
      }
      state = next;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        const disposeMaterial = (material: THREE.Material) => {
          const standard = material as THREE.MeshStandardMaterial;
          standard.map?.dispose();
          standard.bumpMap?.dispose();
          standard.roughnessMap?.dispose();
          material.dispose();
        };
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) {
          material.forEach((item) => disposeMaterial(item));
        } else if (material) {
          disposeMaterial(material);
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      if (tooltip.parentElement === container) {
        container.removeChild(tooltip);
      }
    }
  };
}
