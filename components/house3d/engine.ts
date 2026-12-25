import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { HouseLayout } from "@/lib/house-layout";
import type { Plan } from "@/lib/types";
import { buildHouse, floorY, STOREY, type House } from "./build";
import { Construction } from "./construction";
import { applySun, disposeScene } from "./sky";

/** What the visitor is looking at: the whole house, one storey opened up, or the inside of a room. */
export type View = { floor: null; room: null } | { floor: number; room: number | null };
export const HOME: View = { floor: null, room: null };

export interface EngineEvents {
  /** a storey or room was clicked in the scene */
  onPick: (v: View) => void;
  /** pointer is over a storey (whole-house view) or a room (storey view); null = nothing */
  onHover: (index: number | null) => void;
  /** first drag/zoom by the visitor */
  onTouch: () => void;
  /** called after every rendered frame, for HTML overlays that follow the scene */
  onFrame: () => void;
  /** the building story reached the finished house */
  onBuilt?: () => void;
}

interface Pose { pos: THREE.Vector3; target: THREE.Vector3; fov: number; lift: number[]; open: number[] }

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const LIFT = 16;

export class HouseEngine {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.08, 600);
  readonly house: House;
  view: View = HOME;
  moving = false;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight("#fff1d6", 2.4);
  private hemi = new THREE.HemisphereLight("#e6edf7", "#a39a86", 1.1);
  private lamps: THREE.PointLight[];
  private glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private envTex: THREE.Texture;
  private span: number;
  private night = 0;
  private hour = 15;
  private lift: number[];
  private open: number[];
  private yaw = 0;
  private pitch = 0;
  private dirty = 2;
  private raf = 0;
  private visible = true;
  private tween: { from: Pose; to: Pose; t0: number; ms: number; hop: number; done: () => void } | null = null;
  private stop: (() => void)[] = [];
  /** building story: where the page asks it to be, where it is now, and how the crane load swings */
  private story: { site: Construction; want: number; now: number; sway: number; speed: number; t: number; settled: boolean } | null = null;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Throws when WebGL is unavailable. */
  constructor(private el: HTMLElement, plan: Plan, private layout: HouseLayout, private events: EngineEvents, opts: { story?: boolean } = {}) {
    const phone = window.matchMedia("(max-width: 767px)").matches;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, opts.story && phone ? 1.5 : 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.08;
    el.appendChild(r.domElement);
    Object.assign(r.domElement.style, { display: "block", width: "100%", height: "100%" });

    const pmrem = new THREE.PMREMGenerator(r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envTex;
    this.scene.userData.envBase = 0.42;

    const h = (this.house = buildHouse(plan, layout, this.scene));
    this.span = Math.max(h.lotW, h.lotD, h.height * 2);
    this.lift = Array(h.levels.length + 1).fill(0);
    this.open = Array(h.levels.length).fill(1);
    this.scene.fog = new THREE.Fog("#ffffff", this.span * 2.2, this.span * 4.5);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(opts.story && phone ? 1024 : 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const reach = Math.hypot(h.lotW, h.lotD) / 2 + 2;
    Object.assign(this.sun.shadow.camera, { left: -reach, bottom: -reach, right: reach, top: reach, near: 1, far: this.span * 5 });
    this.lamps = h.levels.map((_, i) => {
      const l = new THREE.PointLight("#ffcf94", 0, 0, 1.6);
      l.position.set(0, floorY(i) + 2.3, 0);
      return l;
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#e0a91c", transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false }));
    this.glow.visible = false;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.glow, ...this.lamps);

    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.enableDamping = true;
    c.enablePan = false;
    c.maxPolarAngle = Math.PI / 2.1;
    c.autoRotateSpeed = 0.7;
    c.addEventListener("start", () => this.events.onTouch());
    // one finger sideways turns the house, up/down still scrolls the page; two fingers zoom
    r.domElement.style.touchAction = "pan-y";

    if (opts.story && !this.calm) {
      r.localClippingEnabled = true;
      const site = new Construction(this.scene, h, layout, () => (this.dirty = 2));
      this.story = { site, want: 0, now: 0, sway: 0, speed: 0, t: 0, settled: false };
      this.stop.push(() => site.dispose());
    }

    this.setHour(this.hour);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
    io.observe(el);
    this.stop.push(() => ro.disconnect(), () => io.disconnect());
    this.resize();
    this.apply(this.pose(HOME));
    this.limits();
    this.pointer();
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ---------- camera poses ---------- */

  /** Camera position along `dir` from which the box just fits the canvas. */
  private fit(box: THREE.Box3, dir: THREE.Vector3, fov: number, margin: number) {
    const target = box.getCenter(new THREE.Vector3());
    const z = dir.clone().normalize();
    const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
    const y = z.clone().cross(x);
    const tv = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * margin, th = tv * this.camera.aspect;
    let dist = 0;
    for (const px of [box.min.x, box.max.x]) for (const py of [box.min.y, box.max.y]) for (const pz of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(px, py, pz).sub(target);
      dist = Math.max(dist, p.dot(z) + Math.abs(p.dot(x)) / th, p.dot(z) + Math.abs(p.dot(y)) / tv);
    }
    return { pos: target.clone().addScaledVector(z, dist), target };
  }

  private pose(v: View): Pose {
    const n = this.house.levels.length, { width: W, depth: D } = this.layout;
    const f = v.floor;
    const lift = Array.from({ length: n + 1 }, (_, i) => (f != null && i > f ? 1 : 0));
    const open = Array.from({ length: n }, (_, i) => (f === i && v.room == null ? 0 : 1));
    if (f == null) {
      const box = new THREE.Box3(new THREE.Vector3(-W / 2 - 0.8, 0, -D / 2 - 0.8), new THREE.Vector3(W / 2 + 0.8, this.house.height, D / 2 + 0.8));
      return { ...this.fit(box, new THREE.Vector3(0.72, 0.42, 1), 36, this.story && this.camera.aspect >= 1 ? 0.8 : 0.96), fov: 36, lift, open };
    }
    const level = this.house.levels[f];
    if (v.room == null) {
      const back = -D / 2;
      const box = new THREE.Box3(new THREE.Vector3(-W / 2, floorY(f), back), new THREE.Vector3(W / 2, floorY(f) + 1.2, back + level.layout.depth));
      return { ...this.fit(box, new THREE.Vector3(0, 1.5, 0.62), 36, 0.93), fov: 36, lift, open };
    }
    const r = level.rooms[v.room];
    return { pos: r.eye.clone(), target: r.look.clone(), fov: this.camera.aspect < 1 ? 82 : 66, lift, open };
  }

  private apply(p: Pose) {
    this.camera.position.copy(p.pos);
    this.controls.target.copy(p.target);
    this.camera.lookAt(p.target);
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    this.setParts(p.lift, p.open);
  }

  private setParts(lift: number[], open: number[]) {
    this.lift = lift;
    this.open = open;
    const set = (g: THREE.Object3D, base: number, k: number) => {
      g.position.y = base + k * LIFT;
      g.visible = k < 0.985;
    };
    const n = this.house.levels.length;
    this.house.levels.forEach((l, i) => {
      set(l.group, floorY(i), lift[i]);
      l.high.scale.y = Math.max(0.001, open[i]);
      l.high.visible = open[i] > 0.01;
    });
    set(this.house.roof, floorY(n) - 0.3, lift[n]);
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = 2;
  }

  go(v: View, instant = false) {
    const from: Pose = { pos: this.camera.position.clone(), target: this.currentTarget(), fov: this.camera.fov, lift: [...this.lift], open: [...this.open] };
    const to = this.pose(v);
    const wasInside = this.view.room != null;
    this.view = v;
    this.setGlow(null);
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.moving = true;
    const inside = v.room != null;
    this.house.ceilings.forEach((c) => (c.castShadow = inside));
    this.lights();
    const done = () => {
      this.apply(to);
      this.moving = false;
      if (inside) {
        const d = to.target.clone().sub(to.pos);
        this.yaw = Math.atan2(d.x, d.z);
        this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      } else this.limits();
      this.dirty = 2;
    };
    if (instant || this.calm) {
      this.tween = null;
      return done();
    }
    // moving between rooms: rise over the walls instead of passing through them
    const hop = wasInside && inside ? 3.2 : 0;
    this.tween = { from, to, t0: performance.now(), ms: hop ? 1500 : 1300, hop, done };
  }

  private limits() {
    const d = this.camera.position.distanceTo(this.controls.target);
    this.controls.enabled = !this.building;
    this.controls.minDistance = d * 0.35;
    this.controls.maxDistance = d * 1.6;
    this.controls.minPolarAngle = 0;
    this.controls.update();
  }

  private currentTarget() {
    if (this.view.room == null || this.moving) return this.controls.target.clone();
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    return this.camera.position.clone().addScaledVector(dir, 2.5);
  }

  /* ---------- building story ---------- */

  /** True while the house is still going up and cannot be explored yet. */
  get building() {
    return this.story != null && !this.story.settled;
  }
  /** Ask for moment q (0 = empty plot, 1 = finished) of the building story; the scene catches up smoothly. */
  setBuild(q: number, instant = false) {
    const s = this.story;
    if (!s) return;
    s.want = clamp01(q);
    if (s.want < 1 && s.settled) {
      s.settled = false;
      if (this.view.floor != null) this.go(HOME, true);
      this.controls.enabled = this.controls.autoRotate = false;
    }
    if (instant) {
      s.now = s.want;
      s.sway = s.speed = 0;
      s.t = 0;
    }
    this.dirty = 2;
  }

  /** Text sits beside the scene on wide screens and above it on phones, so the picture moves out of its way. */
  private shift(k: number) {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    const wide = w >= 1024;
    this.camera.setViewOffset(w, h, wide ? -w * 0.19 * k : 0, (wide ? 34 : -h * 0.155) * k + 50 * (1 - k), w, h);
  }

  private storyPose(q: number): Pose {
    const home = this.pose(HOME), W = this.layout.width, D = this.layout.depth;
    const e = ease(clamp01((q - 0.02) / 0.95));
    const a = -0.62 + (Math.atan2(0.72, 1) + 0.62) * e;
    const dir = new THREE.Vector3(Math.sin(a), 0.2 + 0.19 * Math.sin(Math.PI * Math.min(1, e * 1.25)) + 0.14 * e, Math.cos(a));
    const top = this.house.height + 7 * (1 - 0.7 * e);
    const box = new THREE.Box3(new THREE.Vector3(-W / 2 - 1.5, 0, -D / 2 - 1), new THREE.Vector3(W / 2 + 1.5, top, D / 2 + 1));
    const narrow = this.camera.aspect < 1;
    const from = this.fit(box, dir, 36, narrow ? 1 : 0.86);
    const k = ease(clamp01((q - 0.88) / 0.12));
    return { ...home, pos: from.pos.lerp(home.pos, k), target: from.target.lerp(home.target, k) };
  }

  private play(now: number) {
    const s = this.story!;
    const first = s.t === 0, dt = first ? 1 : Math.min(0.05, (now - s.t) / 1000);
    s.t = now;
    const before = s.now;
    s.now += (s.want - s.now) * (1 - Math.exp(-dt * 5));
    if (Math.abs(s.want - s.now) < 0.0004) s.now = s.want;
    // the load lags behind the hook and swings out after it stops
    const push = first ? 0 : ((s.now - before) / dt) * 0.9;
    s.speed += (-s.sway * 14 - s.speed * 2.2 - push) * dt;
    s.sway = THREE.MathUtils.clamp(s.sway + s.speed * dt, -0.16, 0.16);
    const p = this.storyPose(s.now), k = first ? 1 : 1 - Math.exp(-dt * 7);
    const pos = this.camera.position.clone().lerp(p.pos, k), target = this.controls.target.clone().lerp(p.target, k);
    const near = pos.distanceTo(p.pos) < 0.02;
    const still = near && s.now === s.want && Math.abs(s.sway) + Math.abs(s.speed) < 0.002;
    if (still && !first) return;
    this.shift(1 - ease(clamp01((s.now - 0.88) / 0.12)));
    this.apply({ ...p, pos, target });
    this.setHour(9 + 7 * s.now);
    s.site.set(s.now, s.sway);
    if (s.now === 1 && near) {
      s.settled = true;
      this.apply(this.pose(HOME));
      this.limits();
      this.events.onBuilt?.();
    }
    this.dirty = 2;
  }

  /* ---------- settings ---------- */

  setAuto(on: boolean) {
    this.controls.autoRotate = on && !this.calm && this.view.floor == null && !this.moving && !this.building;
    this.dirty = 2;
  }
  setWheel(on: boolean) {
    this.controls.enableZoom = on;
  }
  /** in full screen every gesture belongs to the model */
  setTouch(all: boolean) {
    this.renderer.domElement.style.touchAction = all ? "none" : "pan-y";
  }
  setHour(hour: number) {
    this.hour = hour;
    this.night = applySun({ sun: this.sun, hemi: this.hemi, scene: this.scene, span: this.span }, hour);
    // crisper light than the uploaded-model viewer: more sun, less fill
    this.sun.intensity *= 1.45;
    this.hemi.intensity *= 0.62;
    (this.scene.fog as THREE.Fog).color.copy(this.scene.background as THREE.Color);
    this.renderer.shadowMap.needsUpdate = true;
    this.lights();
  }
  private lights() {
    const { glass, lamp } = this.house.mats, n = this.night, v = this.view;
    const outside = v.floor == null;
    glass.emissiveIntensity = outside ? n * 0.55 : 0;
    glass.opacity = 0.32 + (outside ? n * 0.25 : 0);
    lamp.emissiveIntensity = 0.35 + n * 2.2;
    this.lamps.forEach((l, i) => {
      l.position.set(0, floorY(i) + 2.3, 0);
      l.intensity = outside ? n * 26 : 0;
      if (v.floor !== i) return;
      if (v.room == null) l.intensity = n * 45;
      else {
        const { room } = this.house.levels[i].rooms[v.room];
        l.position.set(room.x + room.w / 2 - this.layout.width / 2, floorY(i) + 2.45, room.y + room.h / 2 - this.layout.depth / 2);
        l.intensity = room.outdoor ? n * 10 : 3 + n * 14;
      }
    });
    this.dirty = 2;
  }

  zoom(k: number) {
    if (this.moving) return;
    if (this.view.room != null) {
      this.camera.fov = THREE.MathUtils.clamp(this.camera.fov * k, 35, 95);
      this.camera.updateProjectionMatrix();
    } else {
      const d = this.camera.position.clone().sub(this.controls.target);
      d.setLength(THREE.MathUtils.clamp(d.length() * k, this.controls.minDistance, this.controls.maxDistance));
      this.camera.position.copy(this.controls.target).add(d);
    }
    this.dirty = 2;
  }

  /** Tint a storey or room (by index) that the visitor is pointing at. */
  setGlow(index: number | null) {
    const v = this.view, g = this.glow;
    g.visible = index != null && v.room == null;
    if (index != null && v.room == null) {
      const W = this.layout.width, D = this.layout.depth;
      if (v.floor == null) {
        const f = this.layout.floors[index];
        g.scale.set(W + 1.6, 1, f.depth + 1.6);
        g.position.set(0, floorY(index) - 0.12, -D / 2 + f.depth / 2);
      } else {
        const r = this.house.levels[v.floor].rooms[index].room;
        g.scale.set(r.w - 0.1, 1, r.h - 0.1);
        g.position.set(r.x + r.w / 2 - W / 2, floorY(v.floor) + 0.035, r.y + r.h / 2 - D / 2);
      }
    }
    this.dirty = 2;
  }

  /* ---------- overlays ---------- */

  /** Canvas pixel position of a world point. */
  project(p: THREE.Vector3) {
    const q = p.clone().project(this.camera);
    return { x: ((q.x + 1) / 2) * this.el.clientWidth, y: ((1 - q.y) / 2) * this.el.clientHeight, ok: q.z < 1 };
  }
  roomAnchor(floor: number, room: number) {
    const r = this.house.levels[floor].rooms[room].room;
    return this.project(new THREE.Vector3(r.x + r.w / 2 - this.layout.width / 2, floorY(floor) + 0.5, r.y + r.h / 2 - this.layout.depth / 2));
  }
  /** Right-most point of a storey on screen, for its tag. */
  floorAnchor(floor: number) {
    const { width: W, depth: D } = this.layout, f = this.layout.floors[floor], y = floorY(floor) + STOREY / 2 - 0.2;
    return [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, f.depth - D / 2], [W / 2, f.depth - D / 2]]
      .map(([x, z]) => this.project(new THREE.Vector3(x, y, z)))
      .reduce((a, b) => (b.x > a.x ? b : a));
  }
  /** Where the visitor stands on the floor plan (layout metres) and which way they look. */
  standing() {
    return { x: this.camera.position.x + this.layout.width / 2, y: this.camera.position.z + this.layout.depth / 2, angle: Math.atan2(Math.cos(this.yaw), Math.sin(this.yaw)) };
  }

  /* ---------- input ---------- */

  private pointer() {
    const dom = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number; px: number; py: number; id: number } | null = null;
    const hitAt = (e: PointerEvent): number | null => {
      if (this.building || this.moving || this.view.room != null) return null;
      const b = dom.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera);
      const list = this.view.floor == null ? this.house.levels.map((l) => l.hull) : this.house.levels[this.view.floor].rooms.map((r) => r.pick);
      const hit = ray.intersectObjects(list, false)[0];
      return hit ? list.indexOf(hit.object as THREE.Mesh) : null;
    };
    let last: number | null = null;
    const hover = (i: number | null) => {
      if (i === last) return;
      last = i;
      dom.style.cursor = i == null ? "" : "pointer";
      this.setGlow(i);
      this.events.onHover(i);
    };
    const onDown = (e: PointerEvent) => {
      if (down) return; // second finger
      down = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, id: e.pointerId };
      if (this.view.room != null) dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) {
        if (e.pointerType === "mouse") hover(hitAt(e));
        return;
      }
      if (e.pointerId !== down.id || this.view.room == null || this.moving) return;
      // look around: the picture follows the finger
      const k = (THREE.MathUtils.degToRad(this.camera.fov) / dom.clientHeight) * 1.15;
      this.yaw += (e.clientX - down.px) * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - down.py) * k, -1.2, 1.1);
      down.px = e.clientX;
      down.py = e.clientY;
      this.dirty = 2;
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7;
      down = null;
      if (!still || e.type === "pointercancel") return;
      const i = hitAt(e);
      if (i == null) return;
      last = null;
      this.events.onPick(this.view.floor == null ? { floor: i, room: null } : { floor: this.view.floor, room: i });
    };
    const onLeave = () => !down && hover(null);
    const onWheel = (e: WheelEvent) => {
      if (this.view.room == null || !this.controls.enableZoom) return;
      e.preventDefault();
      this.zoom(e.deltaY > 0 ? 1.06 : 0.94);
    };
    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("pointermove", onMove);
    dom.addEventListener("pointerup", onUp);
    dom.addEventListener("pointercancel", onUp);
    dom.addEventListener("pointerleave", onLeave);
    dom.addEventListener("wheel", onWheel, { passive: false });
    // the canvas is removed on dispose, taking its listeners with it
  }

  /* ---------- frame loop ---------- */

  private resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.story) {
      this.shift(this.building ? 1 : 0);
      this.story.t = 0; // snap to the new framing
    }
    // re-frame, unless mid-flight or the visitor is standing in a room
    if (this.tween) this.tween.to = this.pose(this.view);
    else if (this.view.room == null) {
      this.apply(this.pose(this.view));
      this.limits();
    }
    this.dirty = 2;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible) return;
    const w = this.tween;
    if (this.building) this.play(now);
    else if (w) {
      const t = clamp01((now - w.t0) / w.ms), k = ease(t);
      // storeys clear the way first, then the camera arrives
      const parts = ease(clamp01(t * 1.35));
      const mix = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * parts);
      const pos = w.from.pos.clone().lerp(w.to.pos, k);
      pos.y += Math.sin(Math.PI * k) * w.hop;
      this.apply({ pos, target: w.from.target.clone().lerp(w.to.target, k), fov: w.from.fov + (w.to.fov - w.from.fov) * k, lift: mix(w.from.lift, w.to.lift), open: mix(w.from.open, w.to.open) });
      if (t >= 1) {
        this.tween = null;
        w.done();
      }
    } else if (this.view.room != null) {
      const c = Math.cos(this.pitch);
      this.camera.lookAt(this.camera.position.x + Math.sin(this.yaw) * c, this.camera.position.y + Math.sin(this.pitch), this.camera.position.z + Math.cos(this.yaw) * c);
    } else if (this.controls.update()) this.dirty = 2;
    if (this.dirty <= 0) return; // nothing changed: leave the last picture up and save battery
    this.dirty--;
    // haze belongs behind the house, however far a narrow screen pushes the camera back
    const fog = this.scene.fog as THREE.Fog;
    fog.near = Math.max(this.span * 2.2, this.camera.position.distanceTo(this.controls.target) + this.span * 0.9);
    fog.far = fog.near + this.span * 2.3;
    this.renderer.render(this.scene, this.camera);
    this.events.onFrame();
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.stop.forEach((f) => f());
    this.controls.dispose();
    this.envTex.dispose();
    disposeScene(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
