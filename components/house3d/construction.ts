import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { HouseLayout } from "@/lib/house-layout";
import { floorY, STOREY, type House } from "./build";

/** Where each building phase starts, as a share of the whole story (0 = empty plot, 1 = finished house). */
export const PHASES = [0.1, 0.24, 0.48, 0.68, 0.86] as const;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const span = (q: number, a: number, b: number) => clamp01((q - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One crane job: pick `object` up at `from`, set it down at `to`. Positions are where the object's origin rests. */
interface Lift { a: number; b: number; object: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; hang: number }

/** Square lattice boom along +x, as one geometry. */
function truss(length: number, size: number, bar: number) {
  const parts: THREE.BufferGeometry[] = [];
  const stick = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
    const g = new THREE.BoxGeometry(w, w, a.distanceTo(b));
    g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0.01, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5)));
    parts.push(g);
  };
  const s = size / 2, n = Math.max(1, Math.round(length / (size * 1.25))), step = length / n;
  const corners = [[-s, -s], [s, -s], [s, s], [-s, s]] as const;
  corners.forEach(([y, z]) => stick(new THREE.Vector3(0, y, z), new THREE.Vector3(length, y, z), bar));
  for (let i = 0; i < n; i++) corners.forEach(([y, z], c) => {
    const [y2, z2] = corners[(c + 1) % 4];
    const flip = (i + c) % 2 === 0;
    stick(new THREE.Vector3(i * step, flip ? y : y2, flip ? z : z2), new THREE.Vector3((i + 1) * step, flip ? y2 : y, flip ? z2 : z), bar * 0.6);
  });
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

/**
 * Plays the building of a house from an empty plot: foundations, frame, walls, roof, garden. Everything is a
 * function of one number, so the visitor can scroll it forwards and backwards.
 */
export class Construction {
  private site = new THREE.Group();
  private paint = new THREE.MeshStandardMaterial({ color: "#d9a51f", roughness: 0.5, metalness: 0.15, transparent: true });
  private dark = new THREE.MeshStandardMaterial({ color: "#2b2f35", roughness: 0.6, transparent: true });
  private steel = new THREE.MeshStandardMaterial({ color: "#c59b27", roughness: 0.45, metalness: 0.35 });
  private concrete = new THREE.MeshStandardMaterial({ color: "#c9c6bf", roughness: 0.95 });
  private soil = new THREE.MeshStandardMaterial({ color: "#b99b78", roughness: 1, transparent: true });
  private signMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false });
  private dirt: THREE.Mesh;
  private footings: THREE.Mesh[] = [];
  private columns: { mesh: THREE.Mesh; level: number }[] = [];
  private beams: { mesh: THREE.Mesh; level: number }[] = [];
  private sign: THREE.Mesh;
  private crane = new THREE.Group();
  private boom = new THREE.Group();
  private trolley: THREE.Mesh;
  private cable: THREE.Mesh;
  private hook: THREE.Mesh;
  private boomY: number;
  private lifts: Lift[] = [];
  private roofHome: THREE.Vector3;
  private planes: THREE.Plane[];
  /** house meshes with the material they wear once built and the one that can be cut off at a height */
  private skins: { mesh: THREE.Mesh; full: THREE.Material; cut: THREE.Material }[] = [];
  private n: number;
  active = false;

  constructor(private scene: THREE.Scene, private house: House, layout: HouseLayout, onLoad: () => void) {
    const { width: W, depth: D } = layout;
    const n = (this.n = house.levels.length);
    scene.add(this.site);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.site) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    this.dirt = add(new THREE.PlaneGeometry(house.lotW, house.lotD).rotateX(-Math.PI / 2), this.soil);
    this.dirt.position.y = 0.012;
    this.dirt.castShadow = false;

    // concrete frame on a simple grid
    layout.floors.forEach((f, level) => {
      const xs = [0.09, W * 0.36, W * 0.68, W - 0.09].map((x) => x - W / 2);
      const zs = [0.09, f.depth / 2, f.depth - 0.09].map((z) => z - D / 2);
      const h = STOREY - 0.3;
      for (const x of xs) for (const z of zs) {
        const c = add(new THREE.BoxGeometry(0.17, h, 0.17).translate(0, h / 2, 0), this.concrete);
        c.position.set(x, floorY(level), z);
        this.columns.push({ mesh: c, level });
        if (!level) {
          const foot = add(new THREE.BoxGeometry(0.95, 0.4, 0.95).translate(0, 0.2, 0), this.concrete);
          foot.position.set(x, 0, z);
          this.footings.push(foot);
        }
      }
      for (const z of zs) {
        const b = add(new THREE.BoxGeometry(W, 0.24, 0.16).translate(W / 2, 0, 0), this.concrete);
        b.position.set(-W / 2, floorY(level) + h - 0.12, z);
        this.beams.push({ mesh: b, level });
      }
    });

    // the NATBUILD mark: arrives on the hook and stands at the front of the plot as the site sign
    const signW = 5.8;
    this.sign = add(new THREE.PlaneGeometry(signW, signW * 0.8).translate(0, signW * 0.4, 0), this.signMat);
    this.sign.receiveShadow = false;
    new THREE.TextureLoader().load("/images/natbuild-mark.png", (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.signMat.map = t;
      this.signMat.needsUpdate = true;
      onLoad();
    });

    // tower crane behind the house
    const mastX = -W / 2 - 2.6, mastZ = -D / 2 - 1.4;
    const mastH = house.height + 7.5, reach = W * 1.95 + 4;
    this.boomY = mastH;
    this.crane.position.set(mastX, 0, mastZ);
    this.site.add(this.crane);
    add(new THREE.BoxGeometry(2.6, 0.5, 2.6).translate(0, 0.25, 0), this.dark, this.crane);
    add(truss(mastH, 0.95, 0.12).rotateZ(Math.PI / 2), this.paint, this.crane);
    this.boom.position.y = mastH;
    this.crane.add(this.boom);
    add(truss(reach, 0.75, 0.1).translate(0, 0.45, 0), this.paint, this.boom);
    add(truss(5.5, 0.75, 0.1).rotateY(Math.PI).translate(0, 0.45, 0), this.paint, this.boom);
    add(truss(2.6, 0.7, 0.1).rotateZ(Math.PI / 2).translate(0, 0.8, 0), this.paint, this.boom);
    add(new THREE.BoxGeometry(1.5, 1.5, 1.1).translate(-4.9, -0.35, 0), this.dark, this.boom);
    add(new THREE.BoxGeometry(1.1, 1.2, 0.95).translate(0.85, -0.55, 0.75), this.dark, this.boom);
    for (const [x, back] of [[reach * 0.62, false], [-5, true]] as const) {
      const a = new THREE.Vector3(0, 3.35, 0), b = new THREE.Vector3(x, 0.8, 0);
      const tie = add(new THREE.CylinderGeometry(0.035, 0.035, a.distanceTo(b), 5).rotateX(Math.PI / 2), this.dark, this.boom);
      tie.position.copy(a).add(b).multiplyScalar(0.5);
      tie.rotation.y = back ? -Math.PI / 2 : Math.PI / 2;
      tie.lookAt(this.boom.localToWorld(b.clone()));
    }
    this.trolley = add(new THREE.BoxGeometry(0.9, 0.22, 0.8), this.dark, this.boom);
    this.cable = add(new THREE.CylinderGeometry(0.035, 0.035, 1, 5).translate(0, -0.5, 0), this.dark);
    this.hook = add(new THREE.BoxGeometry(0.34, 0.5, 0.34), this.dark);

    // what the crane carries, in order
    this.roofHome = house.roof.position.clone();
    const yard = new THREE.Vector3(W * 0.98, 0, D * 0.1);
    const [, frame, walls, roof, finish] = PHASES;
    const front = Math.min(house.lotD / 2 - 0.6, D / 2 + 3);
    this.lifts.push({ a: -0.14, b: 0.1, object: this.sign, from: new THREE.Vector3(0, 0, front), to: new THREE.Vector3(-house.lotW / 2 + 2, 0.05, front - 1), hang: signW * 0.8 + 0.5 });
    const each = (walls - frame) / n;
    layout.floors.forEach((f, i) => {
      const b = add(new THREE.BoxGeometry(W + 0.3, 0.3, 0.22), this.steel);
      const a = frame + each * i;
      this.lifts.push({ a: a + each * 0.1, b: a + each * 0.92, object: b, from: yard.clone().setY(0.4), to: new THREE.Vector3(0, floorY(i) + STOREY - 0.45, f.depth - D / 2 - 0.05), hang: 2 });
    });
    this.lifts.push({ a: roof - 0.03, b: finish - 0.01, object: house.roof, from: new THREE.Vector3(yard.x + W * 0.3, 0.3, yard.z), to: new THREE.Vector3(0, this.roofHome.y, this.roofHome.z - D / 2), hang: 5 });

    this.planes = house.levels.map(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0));
    house.levels.forEach((l, i) => {
      const seen = new Map<THREE.Material, THREE.Material>();
      l.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const full = mesh.material as THREE.Material | undefined;
        if (!mesh.isMesh || !full || !full.visible) return;
        let cut = seen.get(full);
        if (!cut) {
          cut = full.clone();
          cut.clippingPlanes = [this.planes[i]];
          cut.clipShadows = true;
          seen.set(full, cut);
        }
        this.skins.push({ mesh, full, cut });
      });
    });
    this.site.visible = false;
  }

  /** Put the site up or take it down; the house itself is left complete when it is down. */
  private toggle(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    this.site.visible = on;
    this.skins.forEach((s) => (s.mesh.material = on ? s.cut : s.full));
    if (!on) {
      this.house.roof.position.copy(this.roofHome);
      this.house.roof.rotation.set(0, 0, 0);
      this.house.roof.scale.setScalar(1);
      this.house.roof.visible = true;
      this.house.garden.scale.y = 1;
    }
  }

  /** Show the site at moment q (0–1); `sway` tilts whatever hangs from the crane, in radians. */
  set(q: number, sway: number) {
    this.toggle(q < 1);
    if (q >= 1) return;
    const [ground, frame, walls, roof, finish] = PHASES, n = this.n;

    this.footings.forEach((f, i) => {
      const t = smooth(span(q, ground + (i / this.footings.length) * 0.05, ground + 0.05 + (i / this.footings.length) * 0.05));
      f.visible = t > 0;
      f.scale.y = Math.max(0.001, t);
    });
    const each = (walls - frame) / n;
    this.columns.forEach(({ mesh, level }, i) => {
      const a = frame + each * level + (i % 12) * each * 0.02;
      const t = smooth(span(q, a, a + each * 0.35));
      mesh.visible = t > 0 && q < finish;
      mesh.scale.y = Math.max(0.001, t);
    });
    this.beams.forEach(({ mesh, level }, i) => {
      const a = frame + each * (level + 0.45 + (i % 3) * 0.1);
      const t = smooth(span(q, a, a + each * 0.28));
      mesh.visible = t > 0 && q < finish;
      mesh.scale.x = Math.max(0.001, t);
    });

    // slabs are poured with the frame, walls then rise storey by storey
    const rise = (roof - 0.02 - walls) / n;
    this.house.levels.forEach((l, i) => {
      const slab = i ? span(q, frame + each * (i - 0.12), frame + each * (i + 0.02)) : span(q, ground + 0.08, frame);
      const wall = smooth(span(q, walls + rise * i, walls + rise * (i + 1)));
      l.group.visible = slab > 0;
      this.planes[i].constant = floorY(i) + (wall > 0 ? mix(0.02, STOREY + 0.05, wall) : mix(-0.31, 0.02, slab));
    });

    // garden, daylight and packing up
    const done = smooth(span(q, finish, 0.99));
    this.house.garden.scale.y = Math.max(0.001, done);
    this.house.garden.visible = done > 0;
    this.soil.opacity = 1 - done;
    this.dirt.visible = done < 1;
    const gone = smooth(span(q, finish, finish + 0.07));
    this.paint.opacity = this.dark.opacity = 1 - gone;
    this.crane.visible = this.cable.visible = this.hook.visible = gone < 1;
    this.signMat.opacity = 1 - gone;

    this.work(q, sway);
  }

  private work(q: number, sway: number) {
    const [, frame, walls, , finish] = PHASES;
    const hookPos = new THREE.Vector3();
    const top = this.boomY - 2.2;
    const base = this.crane.position;
    const polar = (p: THREE.Vector3) => ({ a: Math.atan2(-(p.z - base.z), p.x - base.x), r: Math.hypot(p.x - base.x, p.z - base.z) });
    const swing = (p0: THREE.Vector3, p1: THREE.Vector3, t: number) => {
      const u = polar(p0), v = polar(p1), a = mix(u.a, v.a, t), r = mix(u.r, v.r, t);
      return { x: base.x + Math.cos(a) * r, z: base.z - Math.sin(a) * r };
    };
    let current: Lift | null = null;
    this.lifts.forEach((l, i) => {
      const prev = this.lifts[i - 1];
      const start = prev ? prev.b : l.a;
      const o = l.object, isRoof = o === this.house.roof;
      const place = (p: THREE.Vector3) => (isRoof ? o.position.set(p.x + this.roofHome.x, p.y, p.z + this.roofHome.z - l.to.z) : o.position.copy(p));
      // materials are on site shortly before they are needed
      o.visible = isRoof ? q > walls : i === 0 ? q < finish + 0.07 : q > frame - 0.06 && q < finish;
      if (isRoof) o.scale.setScalar(Math.max(0.001, smooth(span(q, walls, walls + 0.08))));
      o.rotation.z = 0;
      if (q >= l.b) return void place(l.to);
      if (q < start || (prev && q < l.a)) {
        place(l.from);
        if (q < start || !prev) return;
        // empty hook on its way back to the yard
        const t = smooth(span(q, start, l.a)), at = swing(prev.to, l.from, t);
        const y0 = prev.to.y + prev.hang, y1 = l.from.y + l.hang;
        hookPos.set(at.x, t < 0.5 ? mix(y0, top, smooth(t * 2)) : mix(top, y1, smooth(t * 2 - 1)), at.z);
        current = l;
        return;
      }
      const t = span(q, l.a, l.b);
      const at = swing(l.from, l.to, smooth(span(t, 0.18, 0.78)));
      const high = Math.min(top, Math.max(l.to.y, l.from.y) + l.hang + 2.4);
      const y = t < 0.5 ? mix(l.from.y + l.hang, high, smooth(span(t, 0, 0.3))) : mix(high, l.to.y + l.hang, smooth(span(t, 0.72, 1)));
      hookPos.set(at.x, y, at.z);
      const loose = sway * Math.min(1, Math.min(t, 1 - t) * 8);
      place(new THREE.Vector3(at.x + Math.sin(loose) * l.hang, y - Math.cos(loose) * l.hang, at.z));
      o.rotation.z = loose;
      current = l;
    });
    if (!current) {
      const last = this.lifts[this.lifts.length - 1];
      hookPos.set(last.to.x, Math.min(top, last.to.y + last.hang + 3 * span(q, last.b, 1)), last.to.z);
    }
    const p = polar(hookPos);
    this.boom.rotation.y = p.a;
    this.trolley.position.x = p.r;
    this.cable.position.set(hookPos.x, this.boomY, hookPos.z);
    this.cable.scale.y = Math.max(0.1, this.boomY - hookPos.y);
    this.hook.position.copy(hookPos);
  }

  dispose() {
    this.toggle(false);
    new Set(this.skins.map((s) => s.cut)).forEach((m) => m.dispose());
    this.scene.remove(this.site);
    this.site.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.signMat.map?.dispose();
    [this.paint, this.dark, this.steel, this.concrete, this.soil, this.signMat].forEach((m) => m.dispose());
  }
}
