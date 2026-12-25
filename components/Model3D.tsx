"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { ModelConfig, ModelView, Plan } from "@/lib/types";
import HouseExplorer from "./house3d/HouseExplorer";
import { applySun, disposeScene } from "./house3d/sky";
import { Icon } from "./Icon";

// Viewer for a plan's 3D model. Plans without an uploaded model (.glb) get the walk-through house generated
// from their data (HouseExplorer); uploaded models can be orbited, sliced per storey and labelled by the admin.

/** Lawn + lot outline used under an uploaded model. */
function buildGround(scene: THREE.Scene, lotW: number, lotD: number) {
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lotW * 4, lotD * 4), new THREE.MeshStandardMaterial({ color: "#cfd8c4", roughness: 0.95 }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.01;
  lawn.receiveShadow = true;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(lotW, lotD)), new THREE.LineBasicMaterial({ color: "#c59b27" }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.02;
  scene.add(lawn, edge);
}

/** Load a .glb, convert to metres, centre it on the lot and rest it on the ground. */
async function loadModel(url: string, scene: THREE.Scene, clip: THREE.Plane) {
  const draco = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const gltf = await loader.loadAsync(url);
  draco.dispose();
  const root = gltf.scene;
  let box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  // exports often come in millimetres or centimetres; houses are 5–60 m across
  const unit = maxDim > 1500 ? 0.001 : maxDim > 150 ? 0.01 : 1;
  root.scale.multiplyScalar(unit);
  box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x;
  root.position.z -= c.z;
  root.position.y -= box.min.y;
  // section fill ("poché"): while sliced, the inside faces of cut solids are drawn flat and dark,
  // so walls read as solid black bands like a drawn floor plan
  const poche = new THREE.MeshBasicMaterial({ color: "#2a2f36", side: THREE.BackSide, clippingPlanes: [clip] });
  const fills: [THREE.Mesh, THREE.Mesh][] = [];
  const mats = new Set<THREE.Material>();
  const glass = new Set<THREE.MeshStandardMaterial>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    if (!(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) {
      const fill = new THREE.Mesh(m.geometry, poche);
      fill.visible = false;
      fill.raycast = () => {}; // never picked when placing room labels
      fills.push([m, fill]);
    }
    // show inner faces when the model is sliced open with the cut slider
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => {
      mats.add(x);
      // windows glow warm at night: anything see-through or named like glass
      const g = x as THREE.MeshPhysicalMaterial;
      if (g.isMeshStandardMaterial && (x.transparent || x.opacity < 0.95 || g.transmission > 0 || /glass|glaz|window|กระจก|หน้าต่าง/i.test(`${x.name} ${m.name}`))) glass.add(g);
      x.side = THREE.DoubleSide;
      // only the house is sliced — labels and the lawn stay whole
      x.clippingPlanes = [clip];
      // some exporters mark everything fully metallic, which renders near-black without reflections
      const std = x as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial && std.metalness > 0.5 && !std.metalnessMap) std.metalness = 0.1;
    });
  });
  // attached after the traversal so the fills are not visited themselves
  fills.forEach(([m, f]) => m.add(f));
  scene.add(root);
  /** turn the dark section fill on while the model is cut open */
  const setSection = (on: boolean) => {
    mats.forEach((x) => {
      const side = on ? THREE.FrontSide : THREE.DoubleSide;
      if (x.side !== side) {
        x.side = side;
        x.needsUpdate = true;
      }
    });
    fills.forEach(([, f]) => (f.visible = on));
  };
  return { root, setSection, glass: [...glass], size: new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()) };
}

/** Horizontal extent of the meshes a cut at height y passes through (e.g. walls), or null. */
function sliceBox(model: THREE.Object3D, y: number) {
  const out = new THREE.Box3();
  const b = new THREE.Box3();
  model.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(model);
  const full = Math.max(all.max.x - all.min.x, all.max.z - all.min.z);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    b.setFromObject(m);
    // skip site-wide pieces (terrain, a merged batch of trees) — they would frame the whole lot
    if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > full * 0.6) return;
    if (b.min.y < y && b.max.y > y - 0.6) out.union(b);
  });
  return out.isEmpty() ? null : out;
}

/**
 * Height of the ground the house stands on. Many exports include a thick site/terrain block under the house:
 * scan upwards until a horizontal slice is clearly narrower than the whole model — that is where the house starts.
 */
function findGround(model: THREE.Object3D, size: THREE.Vector3) {
  const boxes: THREE.Box3[] = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) boxes.push(new THREE.Box3().setFromObject(o));
  });
  const full = Math.max(size.x, size.z);
  if (boxes.length < 2 || full <= 0) return 0;
  const wide = (b: THREE.Box3) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > full * 0.6;
  // 1) a flat, site-wide piece (terrain block, lawn, paving): the house stands on its top
  let ground = 0;
  for (const b of boxes) if (wide(b) && b.max.y - b.min.y < size.y * 0.35 && b.max.y < size.y * 0.5) ground = Math.max(ground, b.max.y);
  if (ground > 0.05) return Math.round(ground * 10) / 10;
  // 2) otherwise scan upwards (ignoring tall site-wide pieces such as a merged batch of trees)
  //    until a slice is clearly narrower than the whole model — that is where the house starts
  const parts = boxes.filter((b) => !wide(b));
  for (let y = 0.2; y < size.y * 0.5; y += 0.2) {
    const slice = new THREE.Box3();
    for (const b of boxes) if (b.min.y < y && b.max.y > y && (parts.includes(b) || b.max.y - b.min.y < size.y * 0.35)) slice.union(b);
    if (slice.isEmpty()) continue;
    if (Math.max(slice.max.x - slice.min.x, slice.max.z - slice.min.z) < full * 0.75) return y <= 0.2 ? 0 : Math.round((y - 0.2) * 10) / 10;
  }
  return 0;
}

interface NightLights {
  glass: THREE.MeshStandardMaterial[];
  lamps: THREE.PointLight[];
}

interface Lit { span: number; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; scene: THREE.Scene; night: NightLights | null }

function light(a: Lit, hour: number) {
  const night = applySun(a, hour);
  // warm windows and interior lamps after dusk
  a.night?.glass.forEach((g) => {
    // see-through glass would hide most of the glow, so it turns more opaque as it lights up
    g.userData.opacity ??= g.opacity;
    g.opacity = Math.max(g.userData.opacity, 0.92 * night);
    g.emissive.set("#ffa63d");
    g.emissiveIntensity = night * night * 2.2;
  });
  a.night?.lamps.forEach((l) => (l.intensity = night * l.userData.max));
}

function textSprite(main: string, sub: string, active = false, fixedSize = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = active ? "rgba(197,155,39,0.95)" : "rgba(30,35,42,0.88)";
  g.fillRect(0, 0, 512, 160);
  g.fillStyle = active ? "#1e232a" : "#c59b27";
  g.fillRect(0, 0, 10, 160);
  g.textAlign = "center";
  g.fillStyle = active ? "#1e232a" : "#ffffff";
  // shrink long names (e.g. รับประทานอาหาร) to fit the tag
  let size = 58;
  do g.font = `600 ${size}px ${font}`;
  while (g.measureText(main).width > 470 && (size -= 4) > 26);
  g.fillText(main, 261, 78);
  g.fillStyle = active ? "#1e232a" : "#eec14b";
  g.font = `600 30px ${font}`;
  g.fillText(sub, 261, 126);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // fixedSize: same size on screen at any zoom (labels on uploaded models)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: !fixedSize }));
  sprite.scale.set(3.2, 1, 1);
  sprite.renderOrder = 10;
  return sprite;
}

interface EditorHooks {
  /** admin editor: settings to preview instead of the saved plan.model_config */
  config?: ModelConfig | null;
  /** admin editor: a click (not a drag) on the uploaded model, with the storey being viewed */
  onPick?: (p: { x: number; y: number; z: number }, floor: number | null) => void;
  /** admin editor: the cut slider moved while a storey is selected */
  onCut?: (floor: number, height: number) => void;
  /** admin editor: the storey being viewed changed */
  onFloor?: (floor: number | null) => void;
  /** admin editor: room to emphasise */
  highlight?: number | null;
  /** admin editor: save the current camera as the opening view of a storey's cut */
  onView?: (floor: number | null, view: ModelView) => void;
}

/** The uploaded model when there is one that loads, otherwise the generated walk-through house. */
export default function Model3D(props: { plan: Plan; wheelZoom?: boolean } & EditorHooks) {
  const { plan, wheelZoom } = props;
  const [broken, setBroken] = useState<string | null>(null);
  if (!plan.model_url || broken === plan.model_url) {
    return <HouseExplorer plan={plan} wheelZoom={wheelZoom} notice={broken ? "โหลดไฟล์โมเดลจริงไม่สำเร็จ กำลังแสดงโมเดลจำลองจากข้อมูลแบบแทน" : undefined} />;
  }
  return <UploadedModel key={plan.model_url} {...props} onError={() => setBroken(plan.model_url)} />;
}

function UploadedModel({ plan, config: draft, onPick, onCut, onFloor, onView, onError, highlight = null }: { plan: Plan; onError: () => void } & EditorHooks) {
  const config = draft !== undefined ? draft : plan.model_config;
  const editing = Boolean(onPick || onCut);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{
    controls: OrbitControls;
    camera: THREE.PerspectiveCamera;
    span: number;
    sun: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
    scene: THREE.Scene;
    home: THREE.Vector3;
    homeT: THREE.Vector3;
    night: NightLights | null;
    clip: THREE.Plane;
    labels: THREE.Group;
    model: THREE.Object3D | null;
    setSection: ((on: boolean) => void) | null;
  } | null>(null);
  const flight = useRef<{ p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; start: number } | null>(null);
  const failRef = useRef(onError);
  failRef.current = onError;
  const hourRef = useRef(15);
  const configRef = useRef(config);
  configRef.current = config;
  const hooks = useRef({ onPick, cutFloor: null as number | null, cutH: null as number | null });
  const [focus, setFocus] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const [hour, setHour] = useState(15);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modelH, setModelH] = useState(0);
  const [cutH, setCutH] = useState<number | null>(null);
  const [cutFloor, setCutFloor] = useState<number | null>(null);
  const [groundY, setGroundY] = useState(0);

  /** Glide the camera to a new position instead of jumping there. */
  const fly = (p: THREE.Vector3, t: THREE.Vector3) => {
    const a = api.current;
    if (!a) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      a.camera.position.copy(p);
      a.controls.target.copy(t);
      return;
    }
    flight.current = { p0: a.camera.position.clone(), t0: a.controls.target.clone(), p1: p.clone(), t1: t.clone(), start: performance.now() };
  };
  /** Close-up of one labelled room, looking down over the cut walls. */
  const focusRoom = (i: number) => {
    const m = config?.rooms[i];
    if (!m) return;
    setFocus(i);
    setAuto(false);
    fly(new THREE.Vector3(m.x + 1.6, m.y + 6.2, m.z + 4.2), new THREE.Vector3(m.x, m.y, m.z));
  };

  // Slice an uploaded model through the middle of a storey (roof ≈ 0.6 of a storey on top),
  // then look down into it — mirrors the generated model's "ตัดชั้น" view.
  const cutAtFloor = (i: number | null) => {
    const a = api.current;
    setCutFloor(i);
    setFocus(null);
    setAuto(true); // every view starts slowly turning until the visitor grabs the model
    if (!a) return;
    if (i == null) {
      onFloor?.(null);
      setCutH(null);
      fly(a.home, a.homeT);
      return;
    }
    const y = floorCut(i);
    setCutH(y);
    const view = config?.views?.[i];
    if (view) {
      fly(new THREE.Vector3(...view.p), new THREE.Vector3(...view.t));
    } else focusCut(y, i);
    onFloor?.(i);
  };
  /** Look down into the slice at height y, framing what the cut passes through (walls), not the whole site. */
  const focusCut = (y: number, floor: number | null = cutFloor) => {
    const a = api.current;
    if (!a) return;
    const floorY = Math.max(0, y - 1.3);
    // rooms the admin labelled on this storey are the best guide to where the house is
    const labelled = (config?.rooms ?? []).filter((r) => r.floor === floor);
    const box = labelled.length
      ? new THREE.Box3().setFromPoints(labelled.map((r) => new THREE.Vector3(r.x, r.y, r.z))).expandByScalar(3)
      : a.model ? sliceBox(a.model, y) : null;
    const c = box ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const s = box ? Math.max(8, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 1.55) : a.span;
    fly(new THREE.Vector3(c.x + s * 0.3, floorY + s * 0.95, c.z + s * 0.55), new THREE.Vector3(c.x, floorY, c.z));
  };
  /** slice height for storey i: the admin's setting, else a guess from the model height */
  const floorCut = (i: number) => {
    const set = config?.cuts?.[i];
    if (set != null) return set;
    // models often sit on a raised base/terrain: start counting storeys from the detected ground
    const storeyH = Math.min(4.2, Math.max(2.6, (modelH - groundY) / (plan.storeys + 0.6)));
    return Math.round((groundY + i * storeyH + storeyH * 0.5) * 10) / 10;
  };

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    // soft studio reflections so PBR materials from SketchUp/Revit/Blender don't render dark
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = envTex;
    scene.userData.envBase = 0.6;
    scene.environmentIntensity = scene.userData.envBase;
    const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    const labels = new THREE.Group();
    scene.add(labels);
    const lotW = plan.land_width ?? 20;
    const lotD = plan.land_depth ?? 24;
    const span0 = Math.max(lotW, lotD, 16);
    buildGround(scene, lotW, lotD);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 2000);
    const home = new THREE.Vector3(span0 * 0.85, span0 * 0.55, span0 * 1.05);
    camera.position.copy(home);

    const hemi = new THREE.HemisphereLight("#dfe8f5", "#8a8f7a", 1.1);
    const sun = new THREE.DirectionalLight("#fff1d6", 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    // avoid striped "shadow acne" on large, double-sided terrain in uploaded models
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -span0;
    sc.right = sc.top = span0;
    sc.far = span0 * 6;
    scene.add(hemi, sun, sun.target);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 3, 0);
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minDistance = span0 * 0.35;
    controls.maxDistance = span0 * 3;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.8;
    controls.addEventListener("start", () => {
      flight.current = null;
      setAuto(false);
    });

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const f = flight.current;
      if (f) {
        const t = Math.min(1, (performance.now() - f.start) / 1100);
        const k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        camera.position.lerpVectors(f.p0, f.p1, k);
        controls.target.lerpVectors(f.t0, f.t1, k);
        if (t >= 1) flight.current = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    api.current = { controls, camera, span: span0, sun, hemi, scene, home, homeT: new THREE.Vector3(0, 3, 0), night: null, clip, labels, model: null, setSection: null };
    light(api.current, hourRef.current);

    // admin editor: a click without dragging picks a point on the visible (un-sliced) part of the model
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      const h = hooks.current;
      const model = api.current?.model;
      if (!h.onPick || !model || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObject(model, true).find((x) => h.cutH == null || x.point.y <= h.cutH + 0.01);
      if (hit) h.onPick({ x: hit.point.x, y: hit.point.y, z: hit.point.z }, h.cutFloor);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    let cancelled = false;
    const fit = (span: number, height: number) => {
      if (api.current) api.current.span = span;
      home.set(span * 0.85, Math.max(span * 0.55, height * 1.4), span * 1.05);
      camera.position.copy(home);
      controls.target.set(0, height * 0.4, 0);
      api.current?.homeT.copy(controls.target);
      controls.minDistance = Math.min(3, span * 0.2);
      controls.maxDistance = span * 4;
      sc.left = sc.bottom = -span;
      sc.right = sc.top = span;
      sc.far = span * 8;
      sc.updateProjectionMatrix();
      if (api.current) light(api.current, hourRef.current);
    };
    if (plan.model_url) {
      loadModel(plan.model_url, scene, clip)
        .then(({ root, size, setSection, glass }) => {
          if (cancelled) return;
          const ground = findGround(root, size);
          // warm interior lamps, one per storey near the middle of the house (off by day)
          const house = sliceBox(root, ground + 1.5);
          const c = house ? house.getCenter(new THREE.Vector3()) : new THREE.Vector3();
          const reach = house ? Math.max(house.max.x - house.min.x, house.max.z - house.min.z) : 12;
          const lamps = Array.from({ length: Math.max(1, plan.storeys) }, (_, i) => {
            const l = new THREE.PointLight("#ffc77a", 0, reach * 0.95, 1.4);
            l.position.set(c.x, ground + 1.9 + i * 3.2, c.z);
            l.userData.max = 18 + reach * 2.5;
            scene.add(l);
            return l;
          });
          if (api.current) Object.assign(api.current, { model: root, setSection, night: { glass, lamps } });
          fit(Math.max(size.x, size.z, lotW, lotD) * 1.1, size.y);
          // the admin's saved whole-house view
          const saved = configRef.current?.home;
          if (saved && api.current) {
            home.set(...saved.p);
            api.current.homeT.set(...saved.t);
            camera.position.copy(home);
            controls.target.copy(api.current.homeT);
          }
          setModelH(Math.ceil(size.y * 10) / 10);
          setGroundY(ground);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error("model load failed", err);
          failRef.current();
        });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      envTex.dispose();
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      disposeScene(scene);
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, [plan]);

  // horizontal section through an uploaded model
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.clip.constant = cutH ?? 1e6;
    a.setSection?.(cutH != null);
  }, [cutH, loading]);

  useEffect(() => {
    hooks.current = { onPick, cutFloor: cutH == null ? null : cutFloor, cutH };
  }, [onPick, cutFloor, cutH]);

  // room labels for the storey being viewed
  const rooms = config?.rooms;
  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.labels.children.forEach((c) => {
      const sp = c as THREE.Sprite;
      sp.material.map?.dispose();
      sp.material.dispose();
    });
    a.labels.clear();
    if (cutH == null || cutFloor == null || loading) return;
    // ~34px tall tags whatever the zoom: with sizeAttenuation off, scale is a fraction of the view height × 2·tan(fov/2)
    const viewH = Math.max(200, mount.current?.clientHeight ?? 450);
    const tagH = (Math.min(40, Math.max(26, viewH * 0.075)) / viewH) * 2 * Math.tan(THREE.MathUtils.degToRad(a.camera.fov / 2));
    (rooms ?? []).forEach((r, i) => {
      if (r.floor !== cutFloor) return;
      const sp = textSprite(r.th, r.en, i === highlight, true);
      sp.scale.set(tagH * 3.2, tagH, 1);
      sp.position.set(r.x, Math.min(r.y + 0.5, cutH - 0.1), r.z);
      a.labels.add(sp);
    });
  }, [rooms, cutH, cutFloor, highlight, loading]);

  useEffect(() => {
    if (api.current) api.current.controls.autoRotate = auto;
  }, [auto]);

  useEffect(() => {
    hourRef.current = hour;
    if (api.current) light(api.current, hour);
  }, [hour]);

  const zoom = (k: number) => {
    const a = api.current;
    if (!a) return;
    const dir = a.camera.position.clone().sub(a.controls.target).multiplyScalar(k);
    const len = THREE.MathUtils.clamp(dir.length(), a.controls.minDistance, a.controls.maxDistance);
    a.camera.position.copy(a.controls.target.clone().add(dir.setLength(len)));
  };
  const reset = () => {
    const a = api.current;
    if (!a) return;
    setFocus(null);
    setCutH(null);
    setCutFloor(null);
    onFloor?.(null);
    fly(a.home, a.homeT);
    setAuto(true);
  };

  if (failed) {
    return (
      <div className="grid h-full place-items-center bg-wash-2 p-6 text-center text-[13px] text-muted">
        เบราว์เซอร์นี้ไม่รองรับการแสดงผล 3D (WebGL) — ลองเปิดด้วย Chrome, Safari หรือ Edge รุ่นล่าสุด
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" role="img" aria-label={`โมเดล 3 มิติของ ${plan.code} ลากเพื่อหมุน`} />
      <div className="pointer-events-none absolute left-3 top-3 hidden bg-ink/85 px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.08em] text-white md:block">
        <Icon name="3d_rotation" className="text-bronze" /> ลากเพื่อหมุน • ล้อเมาส์/2 นิ้วเพื่อซูม
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-2 bg-ink/85 px-2.5 py-1.5 text-[11px] text-white">
        <Icon name="light_mode" className="text-bronze" />
        <label htmlFor="sun-hour" className="whitespace-nowrap">เวลา {String(hour).padStart(2, "0")}:00</label>
        <input id="sun-hour" type="range" min={6} max={18} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-20 accent-[#c59b27] sm:w-28" />
      </div>
      <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-10.5rem)] flex-wrap items-center gap-1 bg-ink/90 p-1 text-[11.5px] text-white">
        <span className="hidden px-2 text-white/60 sm:inline">มุมมอง:</span>
        <button type="button" onClick={() => cutAtFloor(null)} disabled={loading} className={`px-2.5 py-1 ${cutH == null ? "bg-bronze font-bold text-ink" : "hover:bg-white/10"}`}>ทั้งหลัง</button>
        {Array.from({ length: plan.storeys }, (_, i) => (
          <button type="button" key={i} onClick={() => cutAtFloor(i)} disabled={loading} className={`px-2.5 py-1 ${cutFloor === i && cutH != null ? "bg-bronze font-bold text-ink" : "hover:bg-white/10"}`}>{editing ? "ตัดชั้น" : "ชั้น"} {i + 1}</button>
        ))}
        {/* only the admin fine-tunes the cut; visitors use the heights set in the editor */}
        {editing && <span className="flex items-center gap-1.5 px-2">
          <label htmlFor="cut-h" className="whitespace-nowrap text-white/70">{cutH == null ? "ปรับเอง" : `${cutH.toFixed(1)} ม.`}</label>
          <input id="cut-h" type="range" min={0.3} max={Math.max(0.5, modelH)} step={0.1} value={cutH ?? Math.max(0.5, modelH)}
            onChange={(e) => {
              const v = Number(e.target.value);
              setAuto(false);
              if (editing && cutFloor != null && cutH != null) { setCutH(v); onCut?.(cutFloor, v); return; }
              setCutFloor(null);
              setCutH(v >= modelH ? null : v);
            }}
            onPointerUp={() => { if (editing && cutFloor != null && cutH != null) focusCut(cutH); }}
            disabled={loading} aria-label="ความสูงที่ตัด" className="w-20 accent-[#c59b27] sm:w-28" />
        </span>}
      </div>
      {!editing && cutFloor != null && cutH != null && (rooms ?? []).some((m) => m.floor === cutFloor) && (
        <div className="absolute inset-x-3 bottom-14 flex gap-1.5 overflow-x-auto scrollbar-none">
          {(rooms ?? []).map((m, i) => m.floor === cutFloor && (
            <button key={i} type="button" onClick={() => focusRoom(i)} aria-pressed={focus === i}
              className={`h-9 shrink-0 px-3 text-[12.5px] font-semibold shadow-[0_1px_4px_rgba(30,35,42,.3)] ${focus === i ? "bg-bronze text-ink" : "bg-white/95 text-ink hover:bg-bronze-wash"}`}>{m.th}</button>
          ))}
        </div>
      )}
      <span className="pointer-events-none absolute left-3 top-12 hidden bg-bronze px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-ink md:block">
        โมเดลจริงจากสถาปนิก
      </span>
      {loading && (
        <div className="absolute inset-0 grid place-items-center bg-wash/70 text-[13px] text-ink">
          <span className="flex items-center gap-2 bg-white px-4 py-2 shadow-[2px_2px_0_0_#1e232a]"><Icon name="progress_activity" className="animate-spin text-bronze-dark" /> กำลังโหลดโมเดล 3 มิติ...</span>
        </div>
      )}
      <div className="absolute bottom-3 right-3 flex bg-ink/90 text-white">
        <button type="button" onClick={() => zoom(0.8)} className="grid h-9 w-9 place-items-center hover:bg-white/10" aria-label="ซูมเข้า"><Icon name="zoom_in" /></button>
        <button type="button" onClick={() => zoom(1.25)} className="grid h-9 w-9 place-items-center hover:bg-white/10" aria-label="ซูมออก"><Icon name="zoom_out" /></button>
        {onView && !loading && (
          <button type="button" title={cutH != null && cutFloor != null ? "ใช้มุมกล้องนี้เป็นมุมเริ่มต้นของชั้นนี้" : "ใช้มุมกล้องนี้เป็นมุมเริ่มต้นของมุมมองทั้งหลัง"}
            aria-label={cutH != null && cutFloor != null ? "บันทึกมุมกล้องของชั้นนี้" : "บันทึกมุมกล้องทั้งหลัง"}
            onClick={() => {
              const a = api.current;
              if (!a) return;
              setAuto(false);
              const v: ModelView = { p: a.camera.position.toArray(), t: a.controls.target.toArray() };
              if (cutH != null && cutFloor != null) onView(cutFloor, v);
              else if (cutH == null) {
                a.home.copy(a.camera.position);
                a.homeT.copy(a.controls.target);
                onView(null, v);
              }
            }}
            className="flex h-9 items-center gap-1 bg-bronze px-2.5 text-[11.5px] font-bold text-ink hover:bg-bronze-light"><Icon name="photo_camera" /> ใช้มุมนี้</button>
        )}
        <button type="button" onClick={() => setAuto((v) => !v)} className={`grid h-9 w-9 place-items-center ${auto ? "bg-bronze text-ink" : "hover:bg-white/10"}`} aria-label={auto ? "หยุดหมุนอัตโนมัติ" : "หมุนอัตโนมัติ"} aria-pressed={auto}><Icon name="3d_rotation" /></button>
        <button type="button" onClick={reset} className="grid h-9 w-9 place-items-center text-bronze hover:bg-white/10" aria-label="รีเซ็ตมุมมอง"><Icon name="restart_alt" /></button>
      </div>
    </div>
  );
}
