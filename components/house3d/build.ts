import * as THREE from "three";
import type { FloorLayout, HouseLayout, Rect, Room, RoomKind, Wall } from "@/lib/house-layout";
import type { Plan } from "@/lib/types";
import { buildStair, furnish, type Taken } from "./furniture";
import { Kit, type MatKey } from "./kit";

export const STOREY = 3.2;
const SLAB = 0.3;
const WALL_H = STOREY - SLAB;
export const PLINTH = 0.45;
/** finished floor height of storey i */
export const floorY = (i: number) => PLINTH + i * STOREY;

interface Palette { wall: string; upper: string; roof: string; trim: string }
const PALETTES: Record<string, Palette> = {
  nordic: { wall: "#f1efea", upper: "#363c44", roof: "#3a4049", trim: "#a8713f" },
  modern: { wall: "#f2f0eb", upper: "#a5744a", roof: "#e6e3dd", trim: "#3a4049" },
  tropical: { wall: "#efe9df", upper: "#8b5e3c", roof: "#ece8e1", trim: "#5b3d27" },
  japandi: { wall: "#f1ece3", upper: "#f1ece3", roof: "#4a4a48", trim: "#a87a4f" },
  minimal: { wall: "#f4f4f2", upper: "#f4f4f2", roof: "#d9d9d6", trim: "#7d7a74" },
  contemporary: { wall: "#e9e6e0", upper: "#5b6168", roof: "#d8d5cf", trim: "#2f3439" },
  muji: { wall: "#f5f3ee", upper: "#f5f3ee", roof: "#3f3f3d", trim: "#b38a5e" },
  loft: { wall: "#7a7d80", upper: "#3a3e43", roof: "#2f3236", trim: "#1e2124" },
  thai: { wall: "#efe6d6", upper: "#a0714a", roof: "#a04a30", trim: "#5b3d27" },
  classic: { wall: "#f3ead9", upper: "#f3ead9", roof: "#5a5550", trim: "#fbf8f2" },
};

/** Pitched roofs per style; anything not listed gets a flat slab roof with this overhang. */
const PITCHED: Record<string, { kind: "gable" | "hip"; pitch: number; over: number; glazed?: boolean }> = {
  nordic: { kind: "gable", pitch: 0.42, over: 0.35, glazed: true },
  muji: { kind: "gable", pitch: 0.3, over: 0.45 },
  thai: { kind: "gable", pitch: 0.55, over: 0.9 },
  classic: { kind: "hip", pitch: 0.34, over: 0.6 },
};
const FLAT_OVER: Record<string, number> = { tropical: 1.4, modern: 0.7, japandi: 0.9, contemporary: 0.8, loft: 0.15 };

export interface Level {
  /** everything belonging to the storey; lifted away when a lower storey is opened */
  group: THREE.Group;
  /** the part of the storey above the cut */
  high: THREE.Group;
  /** floor slab of the storey and the ceiling of the one below */
  layout: FloorLayout;
  /** pickable volume of the whole storey */
  hull: THREE.Mesh;
  rooms: { room: Room; pick: THREE.Mesh; eye: THREE.Vector3; look: THREE.Vector3 }[];
}

export interface House {
  levels: Level[];
  roof: THREE.Group;
  /** trees, paths and pool around the house */
  garden: THREE.Group;
  mats: Record<MatKey, THREE.MeshStandardMaterial>;
  lotW: number;
  lotD: number;
  height: number;
  /** ceilings cast shadows only while standing inside, so rooms are lit through their windows */
  ceilings: THREE.Mesh[];
}

/* ---------- surfaces ---------- */

function texture(size: number, metres: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
  t.anisotropy = 8;
  return t;
}
/** repeatable pseudo-random numbers, so a plan always looks the same */
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const planks = (base: [number, number, number]) => texture(512, 2.4, (g, s) => {
  const rnd = rng(7), rows = 12, h = s / rows;
  for (let r = 0; r < rows; r++) {
    const off = rnd() * s;
    for (let i = 0; i < 2; i++) {
      const l = base[2] + (rnd() - 0.5) * 9;
      for (const wrap of [-s, 0]) {
        const x = ((off + (i * s) / 2) % s) + wrap;
        g.fillStyle = `hsl(${base[0] + rnd() * 3} ${base[1]}% ${l}%)`;
        g.fillRect(x, r * h, s / 2, h);
        g.fillStyle = "rgba(60,35,15,.28)";
        g.fillRect(x, r * h, 1.2, h);
      }
    }
    g.fillStyle = "rgba(60,35,15,.25)";
    g.fillRect(0, r * h, s, 1.2);
  }
});
const tiles = (fill: string, line: string, metres: number, noise = 0) => texture(256, metres * 2, (g, s) => {
  const rnd = rng(11);
  g.fillStyle = fill;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < noise; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,.10)" : "rgba(40,45,50,.05)";
    g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  g.strokeStyle = line;
  g.lineWidth = 2;
  for (const p of [0, s / 2]) { g.strokeRect(p, -4, s / 2, s + 8); g.strokeRect(-4, p, s + 8, s / 2); }
});
const grass = () => texture(256, 5, (g, s) => {
  const rnd = rng(5);
  g.fillStyle = "#a9bd8f";
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = ["rgba(120,148,92,.35)", "rgba(196,212,168,.35)", "rgba(95,124,72,.25)"][i % 3];
    g.fillRect(rnd() * s, rnd() * s, 2, 3);
  }
});

function materials(plan: Plan) {
  const pal = PALETTES[plan.style] ?? PALETTES.modern;
  const m = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  return {
    wall: m(pal.wall), upper: m(pal.upper), roof: m(pal.roof, { roughness: 0.6 }), trim: m(pal.trim),
    inner: m("#fbf9f5"), slab: m("#dedad2"), section: m("#2a2f36", { roughness: 1 }), ceiling: m("#fffdf9", { roughness: 1 }),
    frame: m("#2b2f35", { roughness: 0.5 }), door: m("#9a6b43", { roughness: 0.6 }),
    glass: m("#a9c6da", { transparent: true, opacity: 0.32, roughness: 0.06, metalness: 0.1, emissive: "#ffb35c", emissiveIntensity: 0, side: THREE.DoubleSide, depthWrite: false }),
    floorWood: m("#ffffff", { map: planks([30, 42, 66]), roughness: 0.55 }),
    floorTile: m("#ffffff", { map: tiles("#ece9e3", "#d5d0c6", 0.6, 90), roughness: 0.4 }),
    floorBath: m("#ffffff", { map: tiles("#c9d2d6", "#aeb9be", 0.3, 60), roughness: 0.45 }),
    floorDeck: m("#ffffff", { map: planks([26, 36, 52]), roughness: 0.8 }),
    floorPark: m("#ffffff", { map: tiles("#c5c3be", "#adaaa3", 1.2, 260), roughness: 0.95 }),
    wood: m("#b98a5c", { roughness: 0.6 }), cabinet: m("#f3efe8", { roughness: 0.5 }), stone: m("#e4e0d8", { roughness: 0.35 }),
    metal: m("#3a3f46", { roughness: 0.4, metalness: 0.5 }), steel: m("#b9bec3", { roughness: 0.3, metalness: 0.6 }), screen: m("#15181c", { roughness: 0.18, metalness: 0.2 }),
    fabric: m("#8b9299", { roughness: 1 }), fabric2: m("#c9a45c", { roughness: 1 }), fabric3: m("#a3a9af", { roughness: 1 }),
    linen: m("#fdfcfa", { roughness: 1 }), throw: m("#6f7f73", { roughness: 1 }), pillow: m("#efe6d6", { roughness: 1 }), rug: m("#ddd3c2", { roughness: 1 }),
    ceramic: m("#ffffff", { roughness: 0.18 }), mirror: m("#eef4f6", { roughness: 0.12, metalness: 0.55, envMapIntensity: 2.4 }), water: m("#4aa3c4", { roughness: 0.06, metalness: 0.1 }),
    lamp: m("#fff3d8", { emissive: "#ffd591", emissiveIntensity: 0.35 }), tail: m("#b3261e"),
    pot: m("#efeae2"), leaf: m("#5f8052", { roughness: 1, flatShading: true }), leaf2: m("#7c9a63", { roughness: 1, flatShading: true }),
    paint1: m("#e9ebee", { roughness: 0.25, metalness: 0.3 }), paint2: m("#39424e", { roughness: 0.25, metalness: 0.4 }), tyre: m("#1c1e21"),
  };
}

const FLOOR_OF: Record<RoomKind, MatKey> = {
  living: "floorWood", family: "floorWood", dining: "floorWood", hall: "floorWood", stair: "floorWood", master: "floorWood", bed: "floorWood", wic: "floorWood", work: "floorWood",
  kitchen: "floorTile", bath: "floorBath", terrace: "floorDeck", pool: "floorDeck", balcony: "floorDeck", carport: "floorPark",
};

/** A rectangle with a hole, as up to four plain rectangles. */
function around(r: Rect, h: Rect | null): Rect[] {
  if (!h) return [r];
  const x0 = Math.max(r.x, h.x), x1 = Math.min(r.x + r.w, h.x + h.w), y0 = Math.max(r.y, h.y), y1 = Math.min(r.y + r.h, h.y + h.h);
  if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return [r];
  return [
    { x: r.x, y: r.y, w: r.w, h: y0 - r.y },
    { x: r.x, y: y1, w: r.w, h: r.y + r.h - y1 },
    { x: r.x, y: y0, w: x0 - r.x, h: y1 - y0 },
    { x: x1, y: y0, w: r.x + r.w - x1, h: y1 - y0 },
  ].filter((q) => q.w > 0.01 && q.h > 0.01);
}

/** Walls are traced room by room; join the ones in line so each stretch is a single seamless panel. */
function joined(walls: Wall[]) {
  const out: Wall[] = [];
  const outer = (w: Wall) => !w.after || w.after.outdoor;
  for (const w of [...walls].sort((p, q) => p.dir.localeCompare(q.dir) || p.c - q.c || p.a - q.a)) {
    const last = out[out.length - 1];
    if (last && last.dir === w.dir && last.c === w.c && Math.abs(last.b - w.a) < 0.01 && last.exterior === w.exterior && (!w.exterior || outer(last) === outer(w))) {
      last.b = w.b;
      last.openings = [...last.openings, ...w.openings];
    } else out.push({ ...w });
  }
  return out;
}

function buildWall(k: Kit, w: Wall, skin: MatKey) {
  const T = w.exterior ? 0.18 : 0.1;
  const mid = (w.a + w.b) / 2;
  // local frame: x along the wall, z towards the "after" side
  const along = w.dir === "h" ? new THREE.Matrix4().makeTranslation(mid, 0, w.c) : new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(w.c, 0, mid);
  k.frame.copy(along);
  // which local side faces outdoors
  const outAfter = !w.after || w.after.outdoor;
  const out = (w.dir === "h" ? 1 : -1) * (outAfter ? 1 : -1);
  const edge = w.exterior ? skin : "inner";
  k.panel(w.exterior && out > 0 ? skin : "inner", w.exterior && out < 0 ? skin : "inner", edge, w.a - T / 2 - mid, w.b + T / 2 - mid, WALL_H, T,
    w.openings.map((o) => ({ a: o.a - mid, b: o.b - mid, y0: o.sill, y1: o.top })));
  for (const o of w.openings) {
    const x = (o.a + o.b) / 2 - mid, len = o.b - o.a, h = o.top - o.sill;
    if (o.type === "door") {
      for (const s of [-1, 1]) k.box("frame", 0.04, h, T + 0.05, x + s * (len / 2 - 0.02), 0, 0);
      k.box("frame", len, 0.04, T + 0.05, x, o.top - 0.04, 0);
      // indoor doorways are left open so the rooms read as connected; the way out has a door
      if (w.exterior) k.box("door", len - 0.08, h - 0.04, 0.05, x, 0, 0);
    } else {
      const depth = w.exterior ? 0.08 : 0.06;
      for (const y of [o.sill, o.top - 0.05]) k.box("frame", len, 0.05, depth, x, y, out * 0.03);
      const panes = Math.max(1, Math.round(len / (o.type === "slide" ? 1.3 : 1.1)));
      for (let i = 0; i <= panes; i++) k.box("frame", 0.045, h, depth, x - len / 2 + 0.022 + ((len - 0.045) / panes) * i, o.sill, out * 0.03);
      k.box("glass", len, h - 0.06, 0.015, x, o.sill + 0.03, out * 0.03, "glass");
    }
  }
  k.frame.identity();
}

function railing(k: Kit, x0: number, y0: number, x1: number, y1: number) {
  const h = Math.abs(x1 - x0) > Math.abs(y1 - y0);
  const len = h ? Math.abs(x1 - x0) : Math.abs(y1 - y0), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  if (len < 0.2) return;
  k.box("glass", h ? len : 0.02, 0.85, h ? 0.02 : len, x, 0.06, y, "glass");
  k.box("frame", h ? len : 0.05, 0.04, h ? 0.05 : len, x, 0.92, y);
}

/** Railings / posts on the free edges of a terrace, carport or balcony. */
function openEdges(k: Kit, f: FloorLayout, r: Room, upstairs: boolean) {
  const W = f.width, D = f.depth, e = 0.02;
  const edges: [number, number, number, number][] = [];
  if (r.y + r.h > D - e) edges.push([r.x, D - 0.06, r.x + r.w, D - 0.06]);
  if (r.x < e) edges.push([0.06, r.y, 0.06, r.y + r.h]);
  if (r.x + r.w > W - e) edges.push([W - 0.06, r.y, W - 0.06, r.y + r.h]);
  if (upstairs) edges.forEach((p) => railing(k, ...p));
  const posts = new Set<string>();
  for (const x of [r.x, r.x + r.w]) if (r.y + r.h > D - e) posts.add(`${Math.min(W - 0.12, Math.max(0.12, x))},${D - 0.12}`);
  posts.forEach((p) => {
    const [x, y] = p.split(",").map(Number);
    k.box("trim", 0.2, WALL_H, 0.2, x, 0, y);
  });
}

/** Spot along the walls, clear of furniture, from which most of the room (and its windows) can be seen. */
function viewpoint(room: Room, f: FloorLayout, used: Taken[]) {
  const m = Math.min(0.45, room.w * 0.2, room.h * 0.2);
  const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
  const solid = used.filter((u) => u.kind !== "way"), tall = used.filter((u) => u.kind === "tall");
  const within = (u: Rect, x: number, y: number, pad: number) => x > u.x - pad && x < u.x + u.w + pad && y > u.y - pad && y < u.y + u.h + pad;
  const clear = (x0: number, y0: number, x1: number, y1: number) => {
    for (let t = 0.1; t < 0.95; t += 0.1) if (tall.some((u) => within(u, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.05))) return false;
    return true;
  };
  const samples: { x: number; y: number; k: number }[] = [];
  for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) samples.push({ x: room.x + (room.w * i) / 8, y: room.y + (room.h * j) / 8, k: 1 });
  for (const w of f.walls) if (w.before === room || w.after === room) for (const o of w.openings) if (o.type !== "door") {
    const c = (o.a + o.b) / 2;
    samples.push(w.dir === "h" ? { x: c, y: w.c, k: 9 } : { x: w.c, y: c, k: 9 });
  }
  let best = { x: cx, y: cy + room.h / 2 - m, score: -1 };
  const nx = Math.max(2, Math.round(room.w / 0.4)), ny = Math.max(2, Math.round(room.h / 0.4));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    if (i && j && i < nx && j < ny) continue;
    const x = room.x + m + ((room.w - 2 * m) * i) / nx, y = room.y + m + ((room.h - 2 * m) * j) / ny;
    if (solid.some((u) => within(u, x, y, 0.15))) continue;
    const dx = cx - x, dy = cy - y, len = Math.hypot(dx, dy) || 1;
    let score = len * 3;
    for (const s of samples) {
      const sx = s.x - x, sy = s.y - y, d = Math.hypot(sx, sy);
      if (d > 0.6 && (sx * dx + sy * dy) / (d * len) > 0.74 && clear(x, y, s.x, s.y)) score += s.k;
    }
    if (score > best.score) best = { x, y, score };
  }
  return best;
}

export function buildHouse(plan: Plan, layout: HouseLayout, scene: THREE.Scene): House {
  const mats: Record<MatKey, THREE.MeshStandardMaterial> = materials(plan);
  const { width: W, depth: D, stair } = layout;
  const root = new THREE.Group();
  root.position.set(-W / 2, 0, -D / 2);
  scene.add(root);
  const ceilings: THREE.Mesh[] = [];
  const invisible = new THREE.MeshBasicMaterial({ visible: false });

  const levels = layout.floors.map((f, i): Level => {
    const group = new THREE.Group();
    group.position.y = floorY(i);
    root.add(group);
    const k = new Kit();
    const hole = stair?.hole ?? null;
    const skin = i > 0 ? "upper" : "wall";
    const top = i === layout.floors.length - 1;

    // slab, reaching over whatever is below so it doubles as the canopy of the terrace and carport
    const depth = Math.max(f.depth, i ? layout.floors[i - 1].depth : 0);
    for (const q of around({ x: -0.15, y: -0.15, w: W + 0.3, h: depth + 0.3 }, i ? hole : null)) k.box("slab", q.w, SLAB, q.h, q.x + q.w / 2, -SLAB, q.y + q.h / 2);

    for (const w of joined(f.walls)) buildWall(k, w, skin);
    if (!top && stair) buildStair(k, stair, STOREY);
    if (i && hole) {
      railing(k, hole.x, hole.y, hole.x, hole.y + stair!.flight * 0.02 + hole.h);
      railing(k, hole.x + 0.02, hole.y, W - 0.1, hole.y);
    }

    const rooms = f.rooms.map((room) => {
      for (const q of around(room, i && room.kind === "stair" ? hole : null)) k.flat(FLOOR_OF[room.kind], q.w, q.h, q.x + q.w / 2, 0.01, q.y + q.h / 2);
      if (room.outdoor) openEdges(k, f, room, i > 0);
      const used = furnish(k, room, f, plan);
      if (!room.outdoor && !(room.kind === "stair" && !top)) k.cyl("lamp", 0.16, 0.16, 0.04, room.x + room.w / 2, WALL_H - 0.05, room.y + room.h / 2, 20);
      const pick = new THREE.Mesh(new THREE.BoxGeometry(room.w - 0.04, 1.2, room.h - 0.04), invisible);
      pick.position.set(room.x + room.w / 2, 0.6, room.y + room.h / 2);
      group.add(pick);
      const v = viewpoint(room, f, used);
      const world = (x: number, y: number, z: number) => new THREE.Vector3(x - W / 2, floorY(i) + y, z - D / 2);
      const eye = world(v.x, 1.6, v.y), cx = room.x + room.w / 2, cy = room.y + room.h / 2;
      const centre = world(cx, 1.6 - Math.min(0.6, Math.hypot(cx - v.x, cy - v.y) * 0.2), cy);
      return { room, pick, eye, look: centre };
    });

    const { low, high } = k.build(mats);
    group.add(low, high);
    // ceiling: single-sided and facing down, so it is seen from inside but never blocks the view from above
    for (const q of around({ x: 0, y: 0, w: W, h: f.depth }, top ? null : hole)) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h).rotateX(Math.PI / 2), mats.ceiling);
      c.position.set(q.x + q.w / 2, WALL_H - 0.005, q.y + q.h / 2);
      c.receiveShadow = true;
      group.add(c);
      ceilings.push(c);
    }
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, STOREY - 0.05, f.depth + 0.3), invisible);
    hull.position.set(W / 2, STOREY / 2 - 0.15, f.depth / 2);
    group.add(hull);
    return { group, high, layout: f, hull, rooms };
  });

  const topFloor = layout.floors[layout.floors.length - 1];
  const roof = buildRoof(plan, W, topFloor.depth, mats);
  roof.position.set(W / 2, floorY(layout.floors.length) - SLAB, topFloor.depth / 2);
  root.add(roof);

  const lotW = Math.max(Number(plan.land_width) || W + 6, W + 4);
  const lotD = Math.max(Number(plan.land_depth) || D + 8, D + 6);
  const garden = buildSite(plan, scene, mats, W, D, lotW, lotD);
  return { levels, roof, garden, mats, lotW, lotD, height: floorY(layout.floors.length) + (PITCHED[plan.style] ? W * 0.3 : 0.2), ceilings };
}

/** Roof centred on the origin, sitting at y = 0. */
function buildRoof(plan: Plan, W: number, D: number, mats: Record<MatKey, THREE.MeshStandardMaterial>) {
  const roof = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    roof.add(mesh);
    return mesh;
  };
  const p = PITCHED[plan.style];
  if (p?.kind === "gable") {
    const half = W / 2 + p.over, depth = D + p.over * 2, h = half * 2 * p.pitch, t = 0.22;
    const shape = new THREE.Shape([[-half, 0], [0, h], [half, 0], [half, -t], [0, h - t * 1.2], [-half, -t]].map(([x, y]) => new THREE.Vector2(x, y)));
    const skin = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    skin.translate(0, 0, -depth / 2);
    add(skin, mats.roof, 0, 0.12);
    // gable ends: glazed at the front on nordic houses, solid at the back
    const tri = (inset: number) => new THREE.ShapeGeometry(new THREE.Shape([[-W / 2 + inset, 0], [0, W * p.pitch - inset * p.pitch], [W / 2 - inset, 0]].map(([x, y]) => new THREE.Vector2(x, y))));
    const wall = mats.upper.clone();
    wall.side = THREE.DoubleSide;
    add(tri(0), wall, 0, 0, -D / 2);
    add(tri(0), wall, 0, 0, D / 2 - 0.02);
    if (p.glazed) {
      const g = add(tri(1.5), mats.glass, 0, 0.35, D / 2 + 0.03);
      g.castShadow = false;
      const rise = (W / 2 - 1.5) * 2 * p.pitch;
      add(new THREE.BoxGeometry(W - 3, 0.07, 0.08), mats.frame, 0, 0.35, D / 2 + 0.04);
      add(new THREE.BoxGeometry(0.06, rise, 0.08), mats.frame, 0, 0.35 + rise / 2, D / 2 + 0.04);
    }
    add(new THREE.BoxGeometry(W + 0.1, 0.2, D + 0.1), mats.trim, 0, 0.05);
  } else if (p?.kind === "hip") {
    const w = W + p.over * 2, d = D + p.over * 2, h = Math.min(w, d) * p.pitch;
    const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4);
    geo.computeVertexNormals();
    add(geo, mats.roof, 0, 0.2 + h / 2).scale.set(w, h, d);
    add(new THREE.BoxGeometry(w + 0.04, 0.22, d + 0.04), mats.trim, 0, 0.1);
  } else {
    const o = FLAT_OVER[plan.style] ?? 0.25, w = W + o * 2, d = D + o * 2;
    add(new THREE.BoxGeometry(w, 0.16, d), mats.trim, 0, 0.1);
    add(new THREE.BoxGeometry(w - 0.12, 0.22, d - 0.12), mats.roof, 0, 0.27);
  }
  return roof;
}

function buildSite(plan: Plan, scene: THREE.Scene, mats: Record<MatKey, THREE.MeshStandardMaterial>, W: number, D: number, lotW: number, lotD: number) {
  const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(Math.max(lotW, lotD) * 3, 48).rotateX(-Math.PI / 2), std("#c3d0b4"));
  ground.position.y = -0.02;
  const lawnMap = grass();
  lawnMap.repeat.set(lotW / 5, lotD / 5);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lotW, lotD).rotateX(-Math.PI / 2), std("#ffffff", { map: lawnMap }));
  ground.receiveShadow = lawn.receiveShadow = true;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(lotW, lotD).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: "#c59b27" }));
  edge.position.y = 0.03;
  scene.add(ground, lawn, edge);

  const k = new Kit();
  const front = D / 2;
  // steps and paths leading up to the terrace and the carport
  k.box("stone", 2.4, 0.3, 0.45, -W * 0.22, 0, front + 0.36);
  k.box("stone", 2.4, 0.15, 0.8, -W * 0.22, 0, front + 0.55);
  const drive = Math.max(1, lotD / 2 - front);
  for (let i = 0; i < 5; i++) k.box("floorPark", W * 0.38, PLINTH * (1 - i / 5), 0.4, W * 0.29, 0, front + 0.35 + i * 0.36);
  k.box("floorPark", W * 0.38, 0.04, drive, W * 0.29, 0, front + drive / 2);
  if (plan.features.includes("pool")) {
    // the pool lies beside the drive, in front of the terrace
    const pw = W * 0.5, pd = Math.min(3.6, Math.max(2.2, lotD / 2 - front - 1.8));
    const z = front + 1.2 + pd / 2;
    k.box("floorDeck", pw + 0.9, 0.12, pd + 0.9, -W * 0.22, 0, z);
    k.box("water", pw, 0.03, pd, -W * 0.22, 0.11, z);
  }
  const tree = (x: number, z: number, s: number) => {
    k.cyl("wood", 0.09 * s, 0.06 * s, 1.1 * s, x, 0, z, 7);
    k.ball("leaf", 1.05 * s, x, 2.2 * s, z, 1.05);
    k.ball("leaf2", 0.75 * s, x + 0.6 * s, 1.75 * s, z + 0.3 * s);
    k.ball("leaf2", 0.7 * s, x - 0.55 * s, 1.85 * s, z - 0.25 * s);
  };
  const ex = lotW / 2 - 0.9, ez = lotD / 2 - 1;
  tree(-ex, ez, 1.15);
  tree(ex, -ez, 1);
  tree(-ex, -ez, 0.9);
  tree(-ex - 0.1, -ez * 0.2, 0.75);
  const shrubs = Math.floor(lotD / 1.5);
  for (let i = 0; i < shrubs; i++) k.ball(i % 3 ? "leaf" : "leaf2", 0.34 + (i % 4) * 0.05, ex + 0.45, 0.25, -ez + 1.6 + i * ((ez * 2 - 2) / shrubs));
  const { low, high } = k.build(mats);
  const garden = new THREE.Group();
  garden.add(low, high);
  scene.add(garden);
  return garden;
}
