import * as THREE from "three";
import type { FloorLayout, Rect, Room, StairSpec } from "@/lib/house-layout";
import { Kit } from "./kit";

// Simple furniture, modelled with its back at the origin and facing +z (into the room), so any piece
// can be stood against any wall. Placement avoids doors, open sides, windows and other furniture.

type Side = "n" | "s" | "w" | "e";
interface Span { a: number; b: number }
interface SideInfo { length: number; blocked: Span[]; windows: Span[] }
interface Item { w: number; d: number; tall?: boolean; /** tall against the wall only; does not block the view */ open?: boolean; build: (k: Kit, w: number, d: number) => void }

const GAP = 0.1; // half a wall plus a finger's width
/** Taken floor space. "way" is kept clear in front of doors; tall pieces also block the view. */
export type Taken = Rect & { kind: "way" | "low" | "tall" };
const hit = (p: Span, q: Span) => p.a < q.b - 0.01 && q.a < p.b - 0.01;
const overlap = (p: Rect, q: Rect) => p.x < q.x + q.w - 0.01 && q.x < p.x + p.w - 0.01 && p.y < q.y + q.h - 0.01 && q.y < p.y + p.h - 0.01;

export class RoomPlanner {
  readonly used: Taken[] = [];
  private sides: Record<Side, SideInfo>;
  constructor(private kit: Kit, readonly room: Room, floor: FloorLayout) {
    const len = (s: Side) => (s === "n" || s === "s" ? room.w : room.h);
    this.sides = Object.fromEntries((["n", "s", "w", "e"] as Side[]).map((s) => [s, { length: len(s), blocked: [], windows: [] }])) as unknown as Record<Side, SideInfo>;
    const sideOf = (e: { dir: "h" | "v"; before: Room | null; after: Room | null }): Side | null =>
      e.before === room ? (e.dir === "h" ? "s" : "e") : e.after === room ? (e.dir === "h" ? "n" : "w") : null;
    const local = (s: Side, a: number, b: number): Span => {
      const o = s === "n" || s === "s" ? room.x : room.y;
      return { a: a - o, b: b - o };
    };
    const walled: Record<Side, Span[]> = { n: [], s: [], w: [], e: [] };
    for (const wall of floor.walls) {
      const s = sideOf(wall);
      if (!s) continue;
      walled[s].push(local(s, wall.a, wall.b));
      for (const o of wall.openings) {
        const span = local(s, o.a, o.b);
        if (o.type === "window") this.sides[s].windows.push(span);
        else {
          this.sides[s].blocked.push({ a: span.a - 0.05, b: span.b + 0.05 });
          this.used.push({ ...this.rect(s, (span.a + span.b) / 2, span.b - span.a, o.type === "door" ? 0.85 : 0.6), kind: "way" }); // keep the way clear
        }
      }
    }
    for (const g of floor.gaps) {
      const s = sideOf(g);
      if (s) this.sides[s].blocked.push(local(s, g.a, g.b));
    }
    // edges without any wall (outdoor rooms) are open too
    if (room.outdoor) for (const s of Object.keys(walled) as Side[]) if (!walled[s].length) this.sides[s].blocked.push({ a: 0, b: this.sides[s].length });
  }

  private rect(s: Side, c: number, w: number, d: number): Rect {
    const r = this.room;
    if (s === "n") return { x: r.x + c - w / 2, y: r.y + GAP, w, h: d };
    if (s === "s") return { x: r.x + c - w / 2, y: r.y + r.h - GAP - d, w, h: d };
    if (s === "w") return { x: r.x + GAP, y: r.y + c - w / 2, w: d, h: w };
    return { x: r.x + r.w - GAP - d, y: r.y + c - w / 2, w: d, h: w };
  }

  private inside(q: Rect) {
    const r = this.room;
    return q.x >= r.x + GAP - 0.01 && q.y >= r.y + GAP - 0.01 && q.x + q.w <= r.x + r.w - GAP + 0.01 && q.y + q.h <= r.y + r.h - GAP + 0.01;
  }

  private put(item: Item, x: number, y: number, angle: number) {
    this.kit.frame.makeRotationY(angle).setPosition(x, 0, y);
    item.build(this.kit, item.w, item.d);
    this.kit.frame.identity();
  }

  /** Stand the first variant that fits against a wall. `corner` starts at the ends of the wall instead of its middle. */
  wall(variants: Item[], { corner = false, clear = 0 }: { corner?: boolean; clear?: number } = {}): boolean {
    for (const item of variants) {
      let best: { side: Side; c: number; score: number } | null = null;
      for (const side of ["n", "w", "e", "s"] as Side[]) {
        const info = this.sides[side];
        const lo = GAP + item.w / 2, hi = info.length - GAP - item.w / 2;
        if (hi < lo - 0.01) continue;
        const steps = Math.max(1, Math.ceil((hi - lo) / 0.15));
        for (let i = 0; i <= steps; i++) {
          const c = lo + ((hi - lo) * i) / steps;
          const span = { a: c - item.w / 2, b: c + item.w / 2 };
          if (info.blocked.some((b) => hit(b, span))) continue;
          const win = info.windows.some((b) => hit(b, span));
          if (item.tall && win) continue;
          const q = this.rect(side, c, item.w, item.d + clear);
          if (!this.inside(q) || this.used.some((u) => overlap(u, q))) continue;
          const off = Math.abs(c - info.length / 2) / info.length;
          const score = (corner ? off : -off) + (win ? -0.3 : 0) + info.length * 0.01;
          if (!best || score > best.score) best = { side, c, score };
        }
      }
      if (!best) continue;
      const q = this.rect(best.side, best.c, item.w, item.d);
      this.used.push({ ...q, kind: item.tall && !item.open ? "tall" : "low" });
      const r = this.room;
      if (best.side === "n") this.put(item, r.x + best.c, r.y + GAP, 0);
      else if (best.side === "s") this.put(item, r.x + best.c, r.y + r.h - GAP, Math.PI);
      else if (best.side === "w") this.put(item, r.x + GAP, r.y + best.c, Math.PI / 2);
      else this.put(item, r.x + r.w - GAP, r.y + best.c, -Math.PI / 2);
      return true;
    }
    return false;
  }

  /** Stand a piece freely, as close to the middle of the room as possible (item depth runs along y). */
  middle(variants: Item[]): boolean {
    const r = this.room;
    for (const v of variants) {
      for (const turn of r.h > r.w ? [true, false] : [false, true]) {
        const w = turn ? v.d : v.w, h = turn ? v.w : v.d;
        let best: { x: number; y: number; dist: number } | null = null;
        for (let x = r.x + GAP + w / 2; x <= r.x + r.w - GAP - w / 2 + 0.01; x += 0.15)
          for (let y = r.y + GAP + h / 2; y <= r.y + r.h - GAP - h / 2 + 0.01; y += 0.15) {
            const q = { x: x - w / 2, y: y - h / 2, w, h };
            if (this.used.some((u) => overlap(u, q))) continue;
            const dist = Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2);
            if (!best || dist < best.dist) best = { x, y, dist };
          }
        if (!best) continue;
        this.used.push({ x: best.x - w / 2, y: best.y - h / 2, w, h, kind: "low" });
        this.put(v, best.x, best.y, turn ? Math.PI / 2 : 0);
        return true;
      }
    }
    return false;
  }
}

/* ---------- pieces ---------- */

const plant = (s = 1): Item => ({
  w: 0.5, d: 0.5,
  build: (k) => {
    k.cyl("pot", 0.13 * s, 0.17 * s, 0.32 * s, 0, 0, 0.25);
    k.cyl("wood", 0.015, 0.015, 0.4 * s, 0, 0.3 * s, 0.25, 6);
    k.ball("leaf", 0.23 * s, 0, 0.75 * s, 0.25, 1.3);
    k.ball("leaf2", 0.15 * s, 0.11, 0.6 * s, 0.31);
    k.ball("leaf2", 0.15 * s, -0.1, 0.65 * s, 0.2);
  },
});

const bed = (size: number, tables: boolean): Item => ({
  w: size + (tables ? 1.1 : 0.05), d: 2.15,
  build: (k) => {
    k.box("rug", size + 0.9, 0.015, 1.5, 0, 0.012, 1.55);
    k.box("wood", size + 0.1, 0.24, 2.1, 0, 0.06, 1.06);
    k.soft("fabric", size + 0.14, 1.05, 0.1, 0, 0.06, 0.05, 0.04);
    k.soft("linen", size, 0.26, 2, 0, 0.28, 1.1, 0.08);
    k.soft("throw", size + 0.05, 0.1, 1.15, 0, 0.47, 1.52, 0.04);
    const n = size > 1.3 ? 2 : 1;
    for (let i = 0; i < n; i++) k.soft("pillow", size / n - 0.16, 0.15, 0.42, (i - (n - 1) / 2) * (size / n), 0.53, 0.38, 0.07);
    if (tables) for (const s of [-1, 1]) {
      const x = s * (size / 2 + 0.3);
      k.box("wood", 0.42, 0.42, 0.4, x, 0.05, 0.22);
      k.cyl("metal", 0.05, 0.02, 0.2, x, 0.47, 0.2, 8);
      k.cyl("lamp", 0.13, 0.09, 0.19, x, 0.66, 0.2);
    }
  },
});

const wardrobe = (w: number): Item => ({
  w, d: 0.6, tall: true,
  build: (k) => {
    k.box("wood", w, 2.35, 0.58, 0, 0, 0.29);
    const n = Math.max(2, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5);
      k.box("cabinet", w / n - 0.02, 2.22, 0.02, x, 0.08, 0.59);
      k.box("metal", 0.015, 0.3, 0.02, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.06), 0.9, 0.61);
    }
  },
});

const desk = (w = 1.3): Item => ({
  w, d: 1.1,
  build: (k) => {
    k.box("wood", w, 0.04, 0.6, 0, 0.72, 0.3);
    for (const s of [-1, 1]) k.box("metal", 0.04, 0.72, 0.55, s * (w / 2 - 0.04), 0, 0.3);
    k.box("screen", 0.6, 0.36, 0.03, 0, 0.84, 0.16);
    k.box("metal", 0.05, 0.1, 0.05, 0, 0.75, 0.16);
    k.soft("fabric2", 0.46, 0.08, 0.46, 0, 0.44, 0.82, 0.03);
    k.soft("fabric2", 0.44, 0.5, 0.07, 0, 0.52, 1.03, 0.03);
    k.cyl("metal", 0.2, 0.03, 0.43, 0, 0.01, 0.82, 10);
  },
});

const shelf: Item = {
  w: 1.2, d: 0.35, tall: true,
  build: (k) => {
    for (let i = 0; i < 6; i++) k.box("wood", 1.2, 0.03, 0.33, 0, 0.05 + i * 0.4, 0.17);
    for (const s of [-1, 1]) k.box("wood", 0.03, 2.08, 0.33, s * 0.59, 0, 0.17);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) k.box(["fabric", "leaf2", "throw", "pot"][(i * 3 + j) % 4], 0.05, 0.2 + ((i + j) % 3) * 0.03, 0.2, -0.5 + j * 0.065 + (i % 2) * 0.5, 0.08 + i * 0.4, 0.17);
  },
};

/** TV wall with sofa facing it; depth is the viewing distance including the sofa. */
const lounge = (w: number, d: number): Item => ({
  w, d, tall: true, open: true,
  build: (k) => {
    k.box("wood", Math.min(w, 2.2), 0.4, 0.4, 0, 0.1, 0.2);
    k.box("screen", Math.min(w * 0.62, 1.5), 0.82, 0.04, 0, 0.85, 0.04);
    k.box("rug", w - 0.1, 0.02, Math.min(2.6, d - 0.9), 0, 0.012, d - 1.55);
    k.soft("wood", 1.05, 0.08, 0.6, 0, 0.32, d - 1.65, 0.03);
    for (const s of [-1, 1]) k.box("metal", 0.03, 0.32, 0.5, s * 0.42, 0, d - 1.65);
    k.cyl("pot", 0.05, 0.07, 0.14, 0.25, 0.4, d - 1.65, 10);
    sofa(k, w, d);
  },
});
/** Sofa whose back is at depth d, facing back towards the wall. */
function sofa(k: Kit, w: number, d: number) {
  k.soft("fabric", w, 0.3, 0.92, 0, 0.1, d - 0.46);
  k.soft("fabric", w, 0.62, 0.22, 0, 0.18, d - 0.11);
  for (const s of [-1, 1]) k.soft("fabric", 0.2, 0.5, 0.92, s * (w / 2 - 0.1), 0.1, d - 0.46);
  const n = w > 2 ? 3 : 2, cw = (w - 0.42) / n;
  for (let i = 0; i < n; i++) k.soft("fabric3", cw - 0.02, 0.16, 0.68, -w / 2 + 0.21 + cw * (i + 0.5), 0.38, d - 0.55);
  k.soft("throw", 0.42, 0.38, 0.14, -w / 2 + 0.45, 0.52, d - 0.32);
  k.soft("pillow", 0.4, 0.36, 0.14, w / 2 - 0.45, 0.52, d - 0.32);
}

const sofaOnly = (w: number): Item => ({ w, d: 1.9, build: (k) => { k.frame.multiply(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 0.94)); sofa(k, w, 0.94); k.box("rug", w, 0.02, 1.2, 0, 0.012, -0.55); k.soft("wood", 0.9, 0.07, 0.5, 0, 0.32, -0.6, 0.03); k.box("metal", 0.7, 0.32, 0.03, 0, 0, -0.6); } });

const armchair: Item = {
  w: 0.8, d: 0.8,
  build: (k) => {
    k.soft("fabric2", 0.76, 0.3, 0.74, 0, 0.12, 0.4);
    k.soft("fabric2", 0.76, 0.6, 0.18, 0, 0.2, 0.1);
    for (const s of [-1, 1]) k.soft("fabric2", 0.14, 0.45, 0.72, s * 0.32, 0.12, 0.4);
  },
};

function chair(k: Kit, x: number, z: number, back: number) {
  k.soft("fabric2", 0.44, 0.07, 0.42, x, 0.43, z, 0.03);
  k.soft("fabric2", 0.42, 0.42, 0.05, x, 0.5, z + back * 0.2, 0.02);
  for (const i of [-1, 1]) for (const j of [-1, 1]) k.box("wood", 0.03, 0.44, 0.03, x + i * 0.18, 0, z + j * 0.17);
}

const diningSet = (seats: number): Item => {
  const n = seats / 2, L = n * 0.65 + 0.2;
  return {
    w: L + 0.1, d: 2,
    build: (k) => {
      k.soft("wood", L, 0.05, 0.9, 0, 0.71, 0, 0.02);
      for (const s of [-1, 1]) k.box("metal", 0.06, 0.71, 0.6, s * (L / 2 - 0.22), 0, 0);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) chair(k, (i - (n - 1) / 2) * 0.65, s * 0.68, s);
      k.cyl("pot", 0.1, 0.16, 0.1, 0, 0.76, 0);
      k.ball("leaf", 0.12, 0, 0.92, 0);
      for (const x of n > 2 ? [-0.5, 0.5] : [0]) {
        k.cyl("metal", 0.006, 0.006, 0.95, x, 2, 0, 5);
        k.cyl("lamp", 0.17, 0.08, 0.2, x, 1.82, 0);
      }
    },
  };
};

const counter = (w: number, high: boolean): Item => ({
  w, d: 0.62, tall: high,
  build: (k) => {
    k.box("cabinet", w, 0.84, 0.58, 0, 0.04, 0.29);
    k.box("stone", w, 0.04, 0.62, 0, 0.88, 0.31);
    const n = Math.max(2, Math.round(w / 0.6));
    for (let i = 1; i < n; i++) k.box("metal", 0.008, 0.76, 0.006, -w / 2 + (w / n) * i, 0.08, 0.582);
    k.box("metal", 0.52, 0.015, 0.4, -w / 4, 0.915, 0.31);
    k.cyl("metal", 0.012, 0.012, 0.26, -w / 4, 0.92, 0.1, 6);
    k.box("screen", 0.56, 0.012, 0.44, w / 4, 0.922, 0.31);
    if (high) {
      k.box("stone", w, 0.52, 0.015, 0, 0.92, 0.01);
      k.box("wood", w, 0.68, 0.34, 0, 1.5, 0.17);
      k.box("metal", 0.6, 0.12, 0.42, w / 4, 1.42, 0.22);
    }
  },
});
const fridge: Item = { w: 0.75, d: 0.7, tall: true, build: (k) => { k.box("steel", 0.72, 1.85, 0.66, 0, 0.02, 0.34); k.box("metal", 0.72, 0.012, 0.01, 0, 1.15, 0.675); k.box("metal", 0.02, 0.5, 0.03, -0.3, 1.22, 0.69); } };
const island: Item = {
  w: 1.7, d: 1.9,
  build: (k) => {
    k.box("wood", 1.5, 0.86, 0.7, 0, 0.02, 0);
    k.box("stone", 1.65, 0.04, 0.85, 0, 0.88, 0);
    for (const x of [-0.45, 0.45]) { k.cyl("wood", 0.16, 0.16, 0.05, x, 0.62, 0.66); k.cyl("metal", 0.13, 0.02, 0.62, x, 0, 0.66, 8); }
  },
};

const vanity = (w: number): Item => ({
  w, d: 0.5, tall: true,
  build: (k) => {
    k.box("wood", w, 0.5, 0.46, 0, 0.3, 0.23);
    k.box("stone", w, 0.04, 0.5, 0, 0.8, 0.25);
    k.cyl("ceramic", 0.14, 0.2, 0.12, 0, 0.84, 0.26);
    k.box("mirror", w * 0.8, 0.9, 0.02, 0, 1.15, 0.02);
  },
});
const toilet: Item = {
  w: 0.6, d: 0.72,
  build: (k) => {
    k.soft("ceramic", 0.4, 0.4, 0.18, 0, 0.38, 0.1, 0.03);
    k.soft("ceramic", 0.36, 0.38, 0.52, 0, 0, 0.38, 0.1);
    k.soft("linen", 0.38, 0.05, 0.44, 0, 0.38, 0.42, 0.02);
  },
};
const shower: Item = {
  w: 0.95, d: 0.95,
  build: (k) => {
    k.box("stone", 0.93, 0.05, 0.93, 0, 0.005, 0.47);
    k.box("glass", 0.93, 1.95, 0.015, 0, 0.05, 0.93, "glass");
    k.box("metal", 0.03, 1.1, 0.03, 0, 1.0, 0.03);
    k.cyl("metal", 0.1, 0.1, 0.015, 0, 2.05, 0.2);
  },
};
const tub: Item = {
  w: 1.65, d: 0.8,
  build: (k) => {
    k.soft("ceramic", 1.6, 0.52, 0.74, 0, 0.02, 0.39, 0.12);
    k.soft("water", 1.3, 0.03, 0.46, 0, 0.525, 0.39, 0.01);
  },
};

const lounger: Item = {
  w: 0.8, d: 0.85,
  build: (k) => {
    k.box("wood", 0.74, 0.06, 0.72, 0, 0.28, 0.42);
    k.soft("pillow", 0.62, 0.12, 0.62, 0, 0.34, 0.44);
    k.soft("pillow", 0.62, 0.42, 0.12, 0, 0.42, 0.12);
    for (const s of [-1, 1]) k.box("wood", 0.05, 0.5, 0.72, s * 0.36, 0, 0.42);
  },
};

const car = (paint: MatPaint): Item => ({
  w: 1.95, d: 4.25,
  build: (k) => {
    k.soft(paint, 1.78, 0.52, 4.15, 0, 0.3, 0, 0.16);
    k.taper("screen", 1.62, 2.7, 1.34, 1.6, 0.44, 0, 0.78, -0.3);
    k.soft(paint, 1.38, 0.07, 1.66, 0, 1.17, -0.3, 0.03);
    const wheel = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
    const base = k.frame.clone();
    for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.32]) {
      k.frame.copy(base).multiply(new THREE.Matrix4().makeTranslation(x, 0.32, z)).multiply(wheel);
      k.cyl("tyre", 0.32, 0.32, 0.22, 0, -0.11, 0, 18);
      k.cyl("steel", 0.18, 0.18, 0.24, 0, -0.12, 0, 12);
    }
    k.frame.copy(base);
    for (const s of [-1, 1]) { k.box("lamp", 0.34, 0.1, 0.03, s * 0.6, 0.55, 2.06); k.box("tail", 0.34, 0.1, 0.03, s * 0.6, 0.58, -2.06); }
  },
});
type MatPaint = "paint1" | "paint2";

/** Two flights around a landing, rising one storey towards the hole in the floor above. */
export function buildStair(k: Kit, stair: StairSpec, rise: number) {
  const { hole: h, flight: f } = stair;
  const n = 16, r = rise / n, run = (h.w - f) / (n / 2);
  const front = h.y + h.h - f / 2, back = h.y + f / 2;
  for (let i = 0; i < n / 2; i++) {
    k.box("stone", run, r * (i + 1), f - 0.06, h.x + run * (i + 0.5), 0, front);
    k.box("wood", run + 0.02, 0.03, f - 0.04, h.x + run * (i + 0.5), r * (i + 1), front);
    const y = r * (n / 2 + 1 + i);
    k.box("stone", run, 0.22, f - 0.06, h.x + h.w - f - run * (i + 0.5), y - 0.22, back);
    k.box("wood", run + 0.02, 0.03, f - 0.04, h.x + h.w - f - run * (i + 0.5), y, back);
  }
  k.box("stone", f - 0.08, 0.2, h.h - 0.08, h.x + h.w - f / 2 - 0.04, (r * n) / 2 - 0.2, h.y + h.h / 2);
}

export function furnish(k: Kit, room: Room, floor: FloorLayout, plan: { parking: number }) {
  const p = new RoomPlanner(k, room, floor);
  switch (room.kind) {
    case "living":
    case "family":
      if (!p.wall([lounge(2.6, 4), lounge(2.4, 3.4), lounge(2, 3), lounge(1.7, 2.7)])) p.wall([sofaOnly(2.4), sofaOnly(1.8)]);
      p.wall([armchair], { corner: true });
      p.wall([plant(1.25)], { corner: true });
      if (room.w * room.h > 24) p.wall([plant(1)], { corner: true });
      break;
    case "dining":
      p.middle([diningSet(8), diningSet(6), diningSet(4), diningSet(2)]);
      p.wall([plant(1.1)], { corner: true });
      break;
    case "kitchen":
      p.wall([3.4, 2.8, 2.3, 1.9].flatMap((w) => [counter(w, true), counter(w, false)]), { corner: true });
      p.wall([fridge], { corner: true });
      p.wall([counter(2.2, false), counter(1.5, false)], { corner: true, clear: 0.7 });
      if (room.w > 3.4 && room.h > 3) p.middle([island]);
      break;
    case "master":
    case "bed": {
      const master = room.kind === "master";
      p.wall(master ? [bed(1.8, true), bed(1.6, true), bed(1.6, false)] : [bed(1.5, true), bed(1.5, false), bed(1.05, false)]);
      p.wall([2.7, 2.2, 1.7, 1.15].map(wardrobe), { corner: true, clear: 0.5 });
      p.wall([desk(1.3), desk(1)]);
      if (master) p.wall([armchair], { corner: true });
      p.wall([plant(1)], { corner: true });
      break;
    }
    case "bath":
      p.wall([shower], { corner: true });
      p.wall([vanity(1.3), vanity(0.9), vanity(0.65)]);
      p.wall([toilet], { corner: true });
      if (room.w * room.h > 7) p.wall([tub]);
      break;
    case "wic":
      p.wall([3, 2.4, 1.9, 1.4].map(wardrobe), { corner: true, clear: 0.6 });
      p.wall([2.4, 1.9, 1.4, 0.9].map(wardrobe), { corner: true, clear: 0.6 });
      break;
    case "work":
      p.wall([desk(1.6), desk(1.3)]);
      p.wall([shelf], { corner: true });
      p.wall([sofaOnly(1.8)]);
      p.wall([plant(1.1)], { corner: true });
      break;
    case "terrace":
    case "pool":
    case "balcony":
      p.wall([lounger], { corner: true });
      p.wall([lounger], { corner: true });
      p.wall([plant(1.2)], { corner: true });
      break;
    case "carport": {
      const n = Math.min(plan.parking, Math.floor((room.w - 0.2) / 2.1));
      for (let i = 0; i < n; i++) {
        const x = room.x + (room.w / n) * (i + 0.5);
        k.frame.makeTranslation(x, 0, room.y + Math.max(room.h / 2, room.h - 2.4));
        car(i % 2 ? "paint2" : "paint1").build(k, 0, 0);
        k.frame.identity();
      }
      break;
    }
  }
  return p.used;
}
