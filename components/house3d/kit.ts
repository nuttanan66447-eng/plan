import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Height (above the finished floor) at which a storey is opened up when looking down into it. */
export const CUT = 1.25;

export type MatKey = string;

/**
 * Collects small solids for one storey and merges them into one mesh per material, so a furnished
 * house stays at a few dozen draw calls. Anything crossing CUT is split: the part above goes to a
 * separate group that can be squashed away to reveal the plan.
 */
export class Kit {
  private low = new Map<MatKey, THREE.BufferGeometry[]>();
  private high = new Map<MatKey, THREE.BufferGeometry[]>();
  /** placement of the piece being built (furniture is modelled at the origin, facing +z) */
  frame = new THREE.Matrix4();

  private push(part: "low" | "high", key: MatKey, g: THREE.BufferGeometry) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.applyMatrix4(this.frame);
    if (part === "high") flat.translate(0, -CUT, 0);
    const map = this[part];
    const list = map.get(key);
    if (list) list.push(flat);
    else map.set(key, [flat]);
  }

  /** Axis-aligned box; x/z are centres, y is the underside. */
  box(key: MatKey, w: number, h: number, d: number, x = 0, y = 0, z = 0, cap: MatKey = "section") {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const one = (part: "low" | "high", y0: number, y1: number) => {
      const g = new THREE.BoxGeometry(w, y1 - y0, d);
      g.translate(x, (y0 + y1) / 2, z);
      this.push(part, key, g);
    };
    if (y >= CUT) return one("high", y, y + h);
    if (y + h <= CUT) return one("low", y, y + h);
    // the halves overlap by a few millimetres so no seam shows on the closed wall
    one("low", y, CUT - 0.006);
    one("high", CUT - 0.01, y + h);
    // dark face where the solid is cut, like a drawn section; hidden while the upper part is in place
    const top = new THREE.PlaneGeometry(Math.max(0.004, w - 0.012), Math.max(0.004, d - 0.012)).rotateX(-Math.PI / 2);
    top.translate(x, CUT - 0.003, z);
    this.push("low", cap, top);
  }

  /**
   * Wall panel centred on z = 0 with rectangular holes. Only outer surfaces are generated (no faces where two
   * pieces meet), so large walls stay free of seams. `front` colours the +z side, `back` the -z side.
   */
  panel(front: MatKey, back: MatKey, edge: MatKey, x0: number, x1: number, height: number, t: number, holes: { a: number; b: number; y0: number; y1: number }[]) {
    const line = (v: number[]) => [...new Set(v.map((n) => Math.round(n * 1000) / 1000))].sort((p, q) => p - q);
    const xs = line([x0, x1, ...holes.flatMap((h) => [h.a, h.b])]).filter((x) => x >= x0 - 0.001 && x <= x1 + 0.001);
    const ys = line([0, CUT, height, ...holes.flatMap((h) => [h.y0, h.y1])]).filter((y) => y >= 0 && y <= height);
    const solid = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
      return !holes.some((h) => x > h.a && x < h.b && y > h.y0 && y < h.y1);
    };
    type P = [number, number, number];
    const out = { low: new Map<MatKey, number[][]>(), high: new Map<MatKey, number[][]>() };
    const quad = (part: "low" | "high", key: MatKey, a: P, b: P, c: P, d: P) => {
      const list = out[part].get(key) ?? [];
      list.push([...a, ...b, ...c, ...a, ...c, ...d]);
      out[part].set(key, list);
    };
    const z = t / 2;
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      if (!solid(i, j)) continue;
      const [l, r, b, u] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      const part = b >= CUT - 0.001 ? "high" : "low";
      const f = Math.abs(b - CUT) < 0.002 ? b - 0.01 : b; // tuck the upper half over the cut
      quad(part, front, [l, f, z], [r, f, z], [r, u, z], [l, u, z]);
      quad(part, back, [r, f, -z], [l, f, -z], [l, u, -z], [r, u, -z]);
      if (!solid(i - 1, j)) quad(part, edge, [l, b, -z], [l, b, z], [l, u, z], [l, u, -z]);
      if (!solid(i + 1, j)) quad(part, edge, [r, b, z], [r, b, -z], [r, u, -z], [r, u, z]);
      if (!solid(i, j + 1)) quad(part, edge, [l, u, z], [r, u, z], [r, u, -z], [l, u, -z]);
      else if (Math.abs(u - CUT) < 0.002) quad("low", "section", [l, u - 0.002, z - 0.006], [r, u - 0.002, z - 0.006], [r, u - 0.002, 0.006 - z], [l, u - 0.002, 0.006 - z]);
      if (j && !solid(i, j - 1)) quad(part, edge, [l, b, -z], [r, b, -z], [r, b, z], [l, b, z]);
    }
    for (const part of ["low", "high"] as const) out[part].forEach((quads, key) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(quads.flat(), 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(quads.length * 12), 2));
      g.computeVertexNormals();
      this.push(part, key, g);
    });
  }

  /** Box whose top is smaller than its base (car cabins, shades). */
  taper(key: MatKey, w: number, d: number, topW: number, topD: number, h: number, x: number, y: number, z: number) {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, (p.getX(i) * topW) / w, p.getY(i), (p.getZ(i) * topD) / d);
    g.computeVertexNormals();
    g.translate(x, y + h / 2, z);
    this.push(y >= CUT ? "high" : "low", key, g);
  }

  /** Soft-edged box for upholstery. Never split, so keep it below CUT. */
  soft(key: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.06) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
    g.translate(x, y + h / 2, z);
    this.push(y >= CUT ? "high" : "low", key, g);
  }

  cyl(key: MatKey, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg);
    g.translate(x, y + h / 2, z);
    this.push(y >= CUT ? "high" : "low", key, g);
  }

  ball(key: MatKey, r: number, x: number, y: number, z: number, sy = 1) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1, sy, 1);
    g.translate(x, y, z);
    this.push(y >= CUT ? "high" : "low", key, g);
  }

  /** Flat surface with texture coordinates in metres. */
  flat(key: MatKey, w: number, d: number, x: number, y: number, z: number, down = false) {
    if (w <= 0.01 || d <= 0.01) return;
    const g = new THREE.PlaneGeometry(w, d).rotateX(down ? Math.PI / 2 : -Math.PI / 2);
    g.translate(x, y, z);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    this.push(y >= CUT ? "high" : "low", key, g);
  }

  build(mats: Record<MatKey, THREE.Material>) {
    const make = (map: Map<MatKey, THREE.BufferGeometry[]>) => {
      const group = new THREE.Group();
      map.forEach((list, key) => {
        const g = mergeGeometries(list);
        list.forEach((x) => x.dispose());
        const mesh = new THREE.Mesh(g, mats[key]);
        const see = key === "glass" || key === "screen";
        mesh.castShadow = !see && !key.startsWith("floor") && key !== "ceiling" && key !== "lamp";
        mesh.receiveShadow = !see && key !== "lamp";
        mesh.name = key;
        group.add(mesh);
      });
      return group;
    };
    const low = make(this.low);
    const high = make(this.high);
    high.position.y = CUT;
    return { low, high };
  }
}
