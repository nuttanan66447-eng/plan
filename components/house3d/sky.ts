import * as THREE from "three";

/** Position the sun and tint the sky for an hour of the day (Thailand, ~16°N: sun arcs east → south → west). Returns 0 (day) … 1 (night). */
export function applySun(a: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; scene: THREE.Scene; span: number }, hour: number) {
  const t = (hour - 6) / 12; // 0 at sunrise, 1 at sunset
  const az = Math.PI * t; // east (0) → west (π)
  const el = Math.sin(Math.PI * t) * 1.25 + 0.05;
  const r = a.span * 2;
  a.sun.position.set(Math.cos(az) * r, Math.sin(el) * r, -Math.sin(az) * r * 0.35 + r * 0.25);
  const dusk = Math.min(1, Math.abs(t - 0.5) * 2);
  a.sun.intensity = 0.4 + 2.2 * (1 - dusk ** 3);
  a.sun.color.set("#fff1d6").lerp(new THREE.Color("#ffb070"), THREE.MathUtils.smoothstep(dusk, 0.6, 0.78));
  a.hemi.intensity = 0.75 + 0.55 * (1 - dusk ** 2);
  const night = Math.max(0, dusk - 0.55) / 0.45;
  // ambient reflections fade after dusk so lit windows and lamps stand out
  a.scene.environmentIntensity = (a.scene.userData.envBase ?? 0.5) * (1 - 0.85 * night);
  a.scene.background = new THREE.Color("#e9eef6").lerp(new THREE.Color("#2c3347"), THREE.MathUtils.smoothstep(dusk, 0.68, 0.82)).lerp(new THREE.Color("#c8d6ea"), 0.3);
  return night;
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    mats.forEach((x) => {
      (x as THREE.MeshStandardMaterial).map?.dispose();
      x.dispose();
    });
  });
}
