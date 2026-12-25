import type { Plan } from "./types";

// Schematic room layout generated from a plan's programme (areas, bedrooms, bathrooms, parking).
// Everything is in metres, measured from the back-left corner of the ground floor: x → right, y → front.
// The 2D floor plan and the 3D explorer both draw from this, so they always agree.

export type RoomKind =
  | "living" | "dining" | "kitchen" | "master" | "bed" | "bath" | "wic" | "hall" | "stair"
  | "work" | "family" | "terrace" | "pool" | "balcony" | "carport";

export interface Room { id: string; kind: RoomKind; x: number; y: number; w: number; h: number; en: string; th: string; outdoor: boolean }

export interface Opening {
  type: "door" | "slide" | "window";
  /** extent along the wall, metres */
  a: number;
  b: number;
  sill: number;
  top: number;
}

/** A straight wall: "h" runs along x at y = c, "v" runs along y at x = c. `before` is the room on the smaller-coordinate side. */
export interface Wall { dir: "h" | "v"; c: number; a: number; b: number; before: Room | null; after: Room | null; exterior: boolean; openings: Opening[] }

/** A side shared by two rooms with no wall between them. */
export interface Gap { dir: "h" | "v"; c: number; a: number; b: number; before: Room; after: Room }

export interface Rect { x: number; y: number; w: number; h: number }
export interface StairSpec { room: Rect; hole: Rect; flight: number }

export interface FloorLayout { index: number; width: number; depth: number; area: number; rooms: Room[]; walls: Wall[]; gaps: Gap[] }
export interface HouseLayout { width: number; depth: number; floors: FloorLayout[]; stair: StairSpec | null }

const OUTDOOR: RoomKind[] = ["terrace", "pool", "balcony", "carport"];
/** order in which rooms are listed and stepped through */
const TOUR: RoomKind[] = ["living", "family", "dining", "kitchen", "master", "wic", "bed", "work", "bath", "stair", "hall", "balcony", "terrace", "pool", "carport"];
const DOOR_TOP = 2.1;
const EPS = 0.005;
const cm = (n: number) => Math.round(n * 100) / 100;

type LinkType = "open" | "door" | "slide";
interface Link { a: Room; b: Room; type: LinkType; at?: number }

class FloorDraft {
  rooms: Room[] = [];
  links: Link[] = [];
  private floor: number;
  constructor(floor: number) {
    this.floor = floor;
  }
  room(kind: RoomKind, en: string, th: string, x0: number, y0: number, x1: number, y1: number): Room {
    const [ax, ay, bx, by] = [x0, y0, x1, y1].map(cm);
    const r: Room = { id: `${this.floor}-${this.rooms.length}`, kind, en, th, x: ax, y: ay, w: cm(bx - ax), h: cm(by - ay), outdoor: OUTDOOR.includes(kind) };
    this.rooms.push(r);
    return r;
  }
  link(a: Room | null | undefined, b: Room | null | undefined, type: LinkType, at?: number) {
    if (a && b) this.links.push({ a, b, type, at });
  }
}

const bath = (d: FloorDraft, x0: number, y0: number, x1: number, y1: number) => d.room("bath", "BATH", "ห้องน้ำ", x0, y0, x1, y1);

/** Names bedrooms in order across the whole house: one master, then ห้องนอน 2, 3, … */
class BedNames {
  private n = 0;
  private masterTaken = false;
  add(d: FloorDraft, x0: number, y0: number, x1: number, y1: number, master = false) {
    if (master && !this.masterTaken) {
      this.masterTaken = true;
      return d.room("master", "MASTER BED", "ห้องนอนใหญ่", x0, y0, x1, y1);
    }
    this.n++;
    return d.room("bed", `BED ${this.n + 1}`, `ห้องนอน ${this.n + 1}`, x0, y0, x1, y1);
  }
}

function outdoorFront(d: FloorDraft, plan: Plan, x: number, W: number, D: number, terraceY: number, carY: number) {
  const pool = plan.features.includes("pool");
  const terrace = pool ? d.room("pool", "POOL DECK", "ลานริมสระ", 0, terraceY, x, D) : d.room("terrace", "TERRACE", "เฉลียงหน้าบ้าน", 0, terraceY, x, D);
  const car = plan.parking > 0
    ? d.room("carport", "CARPORT", `จอดรถ ${plan.parking} คัน`, x, carY, W, D)
    : d.room("terrace", "PORCH", "ชานหน้าบ้าน", x, carY, W, D);
  return { terrace, car };
}

function singleStorey(plan: Plan, W: number, D: number) {
  const d = new FloorDraft(0);
  const names = new BedNames();
  const X = W * 0.56, front = D * 0.5, back = front - Math.max(1.05, D * 0.08), carY = D * 0.66, terY = D * 0.84;
  const living = d.room("living", "LIVING", "ห้องนั่งเล่น", 0, front, X, terY);
  const dining = d.room("dining", "DINING", "รับประทานอาหาร", X, front, W * 0.78, carY);
  const kitchen = d.room("kitchen", "KITCHEN", "ครัว", W * 0.78, front, W, carY);
  const hall = d.room("hall", "HALL", "โถงทางเดิน", 0, back, W, front);
  const { terrace, car } = outdoorFront(d, plan, X, W, D, terY, carY);
  d.link(living, dining, "open");
  d.link(dining, kitchen, "open");
  d.link(living, hall, "open");
  d.link(dining, hall, "open");
  d.link(living, terrace, "slide");
  d.link(dining, car, "door");

  const beds = Math.max(1, plan.bedrooms);
  const baths = Math.max(1, plan.bathrooms);
  const mw = [0.62, 0.42, 0.34, 0.29][Math.min(beds, 4) - 1] * W;
  const bw = beds === 1 ? W - mw : Math.max(1.6, W * (beds === 2 ? 0.18 : 0.16));
  const master = names.add(d, 0, 0, mw, back, true);
  d.link(master, hall, "door", mw - 0.8);
  let left = baths;
  if (baths === 1) {
    d.link(bath(d, mw, 0, mw + bw, back), hall, "door");
    left = 0;
  } else {
    d.link(bath(d, mw, 0, mw + bw, back / 2), master, "door");
    d.link(bath(d, mw, back / 2, mw + bw, back), hall, "door");
    left -= 2;
  }
  const rest = beds - 1;
  const x0 = mw + bw;
  for (let i = 0; i < rest; i++) {
    const a = x0 + ((W - x0) / rest) * i, b = x0 + ((W - x0) / rest) * (i + 1);
    // spare bathrooms become en-suites at the back of the outer bedrooms
    const own = rest - i <= left;
    const cut = own ? Math.max(1.7, back * 0.3) : 0;
    const bed = names.add(d, a, cut, b, back);
    d.link(bed, hall, "door", i === rest - 1 ? a + 0.7 : undefined);
    if (own) d.link(bath(d, a, 0, b, cut), bed, "door");
  }
  return d;
}

function groundFloor(plan: Plan, W: number, D: number, stair: StairSpec, beds: number, baths: number, names: BedNames) {
  const d = new FloorDraft(0);
  const X = stair.room.x, back = stair.room.y, carY = stair.room.y + stair.room.h, terY = D * 0.82, B = W * 0.38;
  const strip = X + (stair.hole.x - X) / 2;
  const yk = back / 2;
  const three = baths >= 3 && beds >= 2;
  const living = d.room("living", "LIVING", "ห้องนั่งเล่น", 0, back, X, terY);
  const dining = d.room("dining", "DINING", "รับประทานอาหาร", 0, yk, three ? B : X, back);
  const kitchen = d.room("kitchen", "KITCHEN", "ครัว", 0, 0, B, yk);
  const st = d.room("stair", "STAIR HALL", "โถงบันได", X, back, W, carY);
  const { terrace, car } = outdoorFront(d, plan, X, W, D, terY, carY);
  d.link(living, dining, "open");
  d.link(dining, kitchen, "open");
  d.link(living, st, "open");
  d.link(living, terrace, "slide");
  d.link(st, car, "door", strip);

  if (beds >= 2) {
    const H = X + Math.max(1.05, W * 0.08);
    const hall = d.room("hall", "HALL", "โถงทางเดิน", X, 0, H, back);
    d.link(hall, st, "open");
    for (let i = 0; i < 2; i++) d.link(names.add(d, H, yk * i, W, yk * (i + 1)), hall, "door");
    const n = Math.min(3, Math.max(1, baths));
    const step = (three ? back : yk) / n;
    for (let i = 0; i < n; i++) d.link(bath(d, B, step * i, X, step * (i + 1)), hall, "door");
  } else {
    const room = beds === 1 ? names.add(d, X, 0, W, back) : d.room("work", "WORK ROOM", "ห้องทำงาน", X, 0, W, back);
    d.link(room, st, "door", strip);
    if (baths >= 2) {
      d.link(bath(d, B, 0, X, yk / 2), room, "door");
      d.link(bath(d, B, yk / 2, X, yk), dining, "door");
    } else d.link(bath(d, B, 0, X, yk), dining, "door");
  }
  return d;
}

function upperFloor(floor: number, W: number, depth: number, stair: StairSpec, beds: number, baths: number, names: BedNames) {
  const d = new FloorDraft(floor);
  const X = stair.room.x, sy = stair.room.y, ey = sy + stair.room.h;
  const hallH = Math.min(1.5, Math.max(1.1, depth * 0.1));
  const back = sy - hallH;
  const front = depth - Math.min(1.8, Math.max(1.2, depth * 0.12));
  const hall = d.room("hall", "HALL", "โถงทางเดิน", 0, back, W, sy);
  const st = d.room("stair", "STAIR", "โถงบันได", X, sy, W, ey);
  d.link(hall, st, "open");
  const main = beds > 0 ? names.add(d, 0, sy, X, front, true) : d.room("family", "FAMILY ROOM", "ห้องพักผ่อน", 0, sy, X, front);
  const balcony = d.room("balcony", "BALCONY", "ระเบียง", 0, front, X, depth);
  d.link(main, hall, "door", X - 0.8);
  d.link(main, balcony, "slide");
  let left = baths;
  const mid = left > 0 ? (X + W) / 2 : W;
  const wic = d.room("wic", "WALK-IN", "ห้องแต่งตัว", X, ey, mid, depth);
  // the dressing room's door must sit on the part of the wall shared with the bedroom, not the balcony
  d.link(main, wic, "door", (ey + front) / 2);
  if (left > 0) {
    d.link(bath(d, mid, ey, W, depth), wic, "door");
    left--;
  }

  const n = Math.max(0, beds - 1);
  if (n === 0) d.link(d.room("family", "FAMILY ROOM", "ห้องพักผ่อน", 0, 0, W, back), hall, "open");
  else if (n === 1) {
    const e = left > 0 ? W * 0.66 : W;
    const bed = names.add(d, 0, 0, e, back);
    d.link(bed, hall, "door", e - 0.8);
    if (left > 0) d.link(bath(d, e, 0, W, back), left > 1 || beds === 2 ? bed : hall, "door");
  } else if (n === 2) {
    const [l, r] = left > 0 ? [W * 0.38, W * 0.62] : [W / 2, W / 2];
    const a = names.add(d, 0, 0, l, back);
    const b = names.add(d, r, 0, W, back);
    d.link(a, hall, "door", l - 0.8);
    d.link(b, hall, "door", r + 0.8);
    if (left >= 2) {
      d.link(bath(d, l, 0, r, back / 2), a, "door");
      d.link(bath(d, l, back / 2, r, back), b, "door");
    } else if (left === 1) d.link(bath(d, l, 0, r, back), hall, "door");
  } else {
    for (let i = 0; i < n; i++) {
      const cut = i < left ? Math.max(1.6, back * 0.32) : 0;
      const bed = names.add(d, (W / n) * i, cut, (W / n) * (i + 1), back);
      d.link(bed, hall, "door");
      if (cut) d.link(bath(d, (W / n) * i, 0, (W / n) * (i + 1), cut), bed, "door");
    }
  }
  return d;
}

function windowsFor(room: Room, a: number, b: number): Opening[] {
  const len = b - a;
  const spec: Partial<Record<RoomKind, [number, number, number, number]>> = {
    // share of the wall, max width, sill, head
    living: [0.72, 3.4, 0.25, 2.5], family: [0.7, 3.2, 0.25, 2.5], master: [0.6, 2.6, 0.45, 2.4],
    bed: [0.55, 2.2, 0.75, 2.3], work: [0.55, 2.2, 0.75, 2.3], dining: [0.65, 2.6, 0.45, 2.4],
    kitchen: [0.55, 2, 1.1, 2.1], bath: [0.4, 0.8, 1.55, 2.2], stair: [0.4, 1.2, 0.9, 2.5], hall: [0.65, 0.9, 0.3, 2.4],
  };
  const s = spec[room.kind];
  if (!s || len < 0.9) return [];
  const count = len > s[1] * 2.4 ? 2 : 1;
  const w = Math.min(s[1], (len / count) * s[0]);
  return Array.from({ length: count }, (_, i) => {
    const c = a + (len / count) * (i + 0.5);
    return { type: "window" as const, a: cm(c - w / 2), b: cm(c + w / 2), sill: s[2], top: s[3] };
  });
}

/** Turn rooms + links into walls: every edge between two different rooms, or between a room and the outside. */
function trace(d: FloorDraft) {
  const at = (x: number, y: number) => d.rooms.find((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) ?? null;
  const uniq = (v: number[]) => [...new Set(v.map(cm))].sort((p, q) => p - q);
  const xs = uniq(d.rooms.flatMap((r) => [r.x, r.x + r.w]));
  const ys = uniq(d.rooms.flatMap((r) => [r.y, r.y + r.h]));
  const edges: { dir: "h" | "v"; c: number; a: number; b: number; before: Room | null; after: Room | null }[] = [];
  const scan = (dir: "h" | "v", lines: number[], cuts: number[]) => {
    for (const c of lines) {
      let run: (typeof edges)[number] | null = null;
      for (let i = 0; i < cuts.length - 1; i++) {
        const m = (cuts[i] + cuts[i + 1]) / 2;
        const before = dir === "h" ? at(m, c - EPS) : at(c - EPS, m);
        const after = dir === "h" ? at(m, c + EPS) : at(c + EPS, m);
        if (before === after) { run = null; continue; }
        if (run && run.before === before && run.after === after) run.b = cuts[i + 1];
        else edges.push((run = { dir, c, a: cuts[i], b: cuts[i + 1], before, after }));
      }
    }
  };
  scan("h", ys, xs);
  scan("v", xs, ys);

  const walls: Wall[] = [];
  const gaps: Gap[] = [];
  for (const e of edges) {
    const inside = [e.before, e.after].filter((r) => r && !r.outdoor);
    if (!inside.length) continue;
    const link = d.links.find((l) => (l.a === e.before && l.b === e.after) || (l.a === e.after && l.b === e.before));
    if (link?.type === "open" && e.before && e.after) {
      gaps.push({ ...e, before: e.before, after: e.after });
      continue;
    }
    const len = e.b - e.a;
    let openings: Opening[] = [];
    if (link && len > 0.7) {
      const w = link.type === "slide" ? Math.min(len - 0.5, 5.2) : Math.min(0.9, len - 0.2);
      const c = Math.min(e.b - w / 2 - 0.1, Math.max(e.a + w / 2 + 0.1, link.at ?? (e.a + e.b) / 2));
      openings = [{ type: link.type === "slide" ? "slide" : "door", a: cm(c - w / 2), b: cm(c + w / 2), sill: 0, top: link.type === "slide" ? 2.5 : DOOR_TOP }];
    } else if (!e.before || !e.after) openings = windowsFor(inside[0]!, e.a, e.b);
    walls.push({ ...e, exterior: inside.length === 1, openings });
  }
  return { walls, gaps };
}

export function houseLayout(plan: Plan): HouseLayout {
  const areas = plan.floor_areas.map(Number);
  const a0 = areas[0] || Number(plan.area_sqm) / plan.storeys;
  const lw = Number(plan.land_width), ld = Number(plan.land_depth);
  // footprint proportioned like the minimum lot
  const ratio = lw && ld ? Math.min(1.6, Math.max(0.55, lw / ld)) : 0.85;
  const W = cm(Math.sqrt(a0 * ratio));
  const D = cm(a0 / W);
  const finish = (d: FloorDraft, index: number, depth: number, area: number): FloorLayout => ({ index, width: W, depth, area, rooms: [...d.rooms].sort((p, q) => TOUR.indexOf(p.kind) - TOUR.indexOf(q.kind)), ...trace(d) });
  if (plan.storeys <= 1) return { width: W, depth: D, stair: null, floors: [finish(singleStorey(plan, W, D), 0, D, a0)] };

  // the stair sits in the same place on every storey
  const x = cm(W * 0.58), y = cm(D * 0.42), h = cm(Math.max(2.2, D * 0.2));
  const w = cm(W - x);
  const flight = cm(Math.min(1.1, h / 2));
  const holeW = Math.min(w - 0.95, 8 * 0.27 + flight);
  const stair: StairSpec = { room: { x, y, w, h }, hole: { x: cm(W - holeW), y: cm(y + h - flight * 2), w: cm(holeW), h: cm(flight * 2) }, flight };

  const upper = plan.storeys - 1;
  const groundBeds = plan.bedrooms <= 1 ? 0 : plan.bedrooms >= 5 ? 2 : 1;
  const upBeds = Math.max(0, plan.bedrooms - groundBeds);
  const groundBaths = Math.max(1, plan.bathrooms - upBeds);
  let bedsLeft = upBeds, bathsLeft = Math.max(0, plan.bathrooms - groundBaths);
  // the master suite is upstairs whenever there is a bedroom upstairs
  const names = new BedNames();
  const uppers = Array.from({ length: upper }, (_, i) => {
    const b = Math.ceil(bedsLeft / (upper - i)), t = Math.min(bathsLeft, Math.ceil(bathsLeft / (upper - i)));
    bedsLeft -= b;
    bathsLeft -= t;
    const area = areas[i + 1] || a0;
    const depth = cm(Math.min(D * 1.1, Math.max(area / W, y + h + 1.8)));
    return { b, t, area, depth };
  });
  const ground = groundFloor(plan, W, D, stair, groundBeds, groundBaths, names);
  return {
    width: W, depth: D, stair,
    floors: [
      finish(ground, 0, D, a0),
      ...uppers.map((u, i) => finish(upperFloor(i + 1, W, u.depth, stair, u.b, u.t, names), i + 1, u.depth, u.area)),
    ],
  };
}

/** "3 นอน 2 น้ำ" for one storey. */
export const roomCount = (f: FloorLayout) => {
  const beds = f.rooms.filter((r) => r.kind === "bed" || r.kind === "master").length;
  const baths = f.rooms.filter((r) => r.kind === "bath").length;
  return [beds && `${beds} นอน`, baths && `${baths} น้ำ`].filter(Boolean).join(" ");
};
export const roomArea = (r: Room) => Math.round(r.w * r.h * 10) / 10;
export const roomSize = (r: Room) => `${r.w.toFixed(1)} × ${r.h.toFixed(1)} ม.`;

export const ROOM_ICON: Record<RoomKind, string> = {
  living: "weekend", dining: "table_restaurant", kitchen: "countertops", master: "king_bed", bed: "bed", bath: "bathtub",
  wic: "checkroom", hall: "door_open", stair: "stairs", work: "desk", family: "chair", terrace: "deck", pool: "pool",
  balcony: "balcony", carport: "directions_car",
};
