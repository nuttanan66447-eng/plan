import { houseLayout } from "@/lib/house-layout";
import type { Plan } from "@/lib/types";

/** Schematic floor plan drawn to scale from the same layout as the 3D walk-through. */
export function FloorPlan({ plan, floor }: { plan: Plan; floor: number }) {
  const W = 760, H = 470, TOP = 34, BOTTOM = 40;
  const layout = houseLayout(plan);
  const f = layout.floors[Math.min(floor, layout.floors.length - 1)];
  const k = Math.min((W - 120) / f.width, (H - TOP - BOTTOM) / f.depth);
  const ox = (W - f.width * k) / 2, oy = TOP + (H - TOP - BOTTOM - f.depth * k) / 2;
  const X = (m: number) => ox + m * k, Y = (m: number) => oy + m * k;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={`แปลนพื้นชั้น ${floor + 1} ของ ${plan.code}`}>
      <defs>
        <pattern id="grid" width="19" height="19" patternUnits="userSpaceOnUse"><path d="M19 0H0V19" fill="none" stroke="#1e232a" strokeOpacity=".06" /></pattern>
      </defs>
      <rect width={W} height={H} fill="#f8f9ff" />
      <rect width={W} height={H} fill="url(#grid)" />
      {f.rooms.map((r) => (
        <rect key={r.id} x={X(r.x)} y={Y(r.y)} width={r.w * k} height={r.h * k} fill={r.outdoor ? "#eaeef8" : r.kind === "bath" ? "#e3edf2" : r.kind === "living" || r.kind === "master" ? "#fff6dd" : "#ffffff"}
          stroke={r.outdoor ? "#8c733e" : "none"} strokeDasharray="4 3" />
      ))}
      {f.walls.map((w, i) => {
        const line = (a: number, b: number) => (w.dir === "h" ? { x1: X(a), x2: X(b), y1: Y(w.c), y2: Y(w.c) } : { x1: X(w.c), x2: X(w.c), y1: Y(a), y2: Y(b) });
        return (
          <g key={i}>
            <line {...line(w.a, w.b)} stroke="#1e232a" strokeWidth={w.exterior ? 4.5 : 3} strokeLinecap="square" />
            {w.openings.map((o, j) => (
              <g key={j}>
                <line {...line(o.a, o.b)} stroke="#ffffff" strokeWidth={w.exterior ? 5 : 3.5} />
                {o.type !== "door" && <line {...line(o.a, o.b)} stroke="#5f93b5" strokeWidth="1.6" />}
              </g>
            ))}
          </g>
        );
      })}
      {f.rooms.map((r) => {
        const x = X(r.x + r.w / 2), y = Y(r.y + r.h / 2), w = r.w * k;
        const size = Math.min(12, Math.max(7, (w / r.th.length) * 1.9));
        const two = r.h * k > 26;
        return (
          <g key={r.id} textAnchor="middle">
            <text x={x} y={y + (two ? -1 : 4)} fontSize={size} fontWeight="700" fill="#1e232a">{r.th}</text>
            {two && <text x={x} y={y + 11} fontSize={Math.min(9.5, w / 7.5)} fill="#5a5f67">{r.w.toFixed(1)} × {r.h.toFixed(1)}</text>}
          </g>
        );
      })}
      <line x1={X(0)} y1={H - 14} x2={X(f.width)} y2={H - 14} stroke="#8c733e" />
      <line x1={X(0)} y1={H - 20} x2={X(0)} y2={H - 8} stroke="#8c733e" />
      <line x1={X(f.width)} y1={H - 20} x2={X(f.width)} y2={H - 8} stroke="#8c733e" />
      <text x={W / 2} y={H - 18} textAnchor="middle" fontSize="10" fill="#8c733e" letterSpacing="1">{f.width.toFixed(1)} M. • FL {floor + 1}: {f.area} SQ.M.</text>
      <text x={W - 40} y={22} textAnchor="end" fontSize="10" fill="#807663" letterSpacing="1.4">{plan.code}</text>
    </svg>
  );
}

export function SunPath({ plan }: { plan: Plan }) {
  return (
    <svg viewBox="0 0 760 470" className="h-full w-full" role="img" aria-label="แผนภาพทิศทางแดดและลม">
      <rect width="760" height="470" fill="#1e232a" />
      <circle cx="380" cy="250" r="180" fill="none" stroke="#ffffff" strokeOpacity=".12" />
      <circle cx="380" cy="250" r="120" fill="none" stroke="#ffffff" strokeOpacity=".08" strokeDasharray="4 6" />
      {[["N", 380, 58], ["S", 380, 450], ["E", 578, 255], ["W", 176, 255]].map(([t, x, y]) => (
        <text key={t as string} x={x as number} y={y as number} textAnchor="middle" fontSize="14" fontWeight="700" fill="#eec14b">{t}</text>
      ))}
      {/* summer and winter sun arcs (sun runs south of zenith in Thailand most of the year) */}
      <path d="M200 260 Q380 120 560 260" fill="none" stroke="#c59b27" strokeWidth="2.5" strokeDasharray="6 5" />
      <path d="M200 270 Q380 330 560 270" fill="none" stroke="#c59b27" strokeOpacity=".5" strokeWidth="2" strokeDasharray="3 5" />
      <circle cx="470" cy="200" r="13" fill="#eec14b" />
      <text x="490" y="190" fontSize="11" fill="#ffffff" fillOpacity=".75">SUN 14:30 • ด้านตะวันตกเฉียงใต้</text>
      <rect x="330" y="215" width="100" height="70" fill="#ffffff" fillOpacity=".08" stroke="#ffffff" strokeWidth="2" />
      <text x="380" y="255" textAnchor="middle" fontSize="11" fill="#ffffff" letterSpacing="1">{plan.code}</text>
      {/* prevailing winds */}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${470 + i * 24}, ${380 - i * 10}) rotate(-140)`}>
          <path d="M0 0 H46 M38 -6 L46 0 L38 6" stroke="#9fc3e8" strokeWidth="2" fill="none" />
        </g>
      ))}
      <text x="560" y="420" fontSize="11" fill="#9fc3e8">ลมมรสุมตะวันตกเฉียงใต้ (พ.ค. - ต.ค.)</text>
      <text x="40" y="40" fontSize="11" fill="#ffffff" fillOpacity=".55" letterSpacing="1.4">SUN PATH &amp; WIND STUDY • LAT 16.05°N</text>
      <text x="40" y="440" fontSize="11" fill="#ffffff" fillOpacity=".55">วางห้องนอนทิศเหนือ-ตะวันออก • ชายคา/ระแนงบังแดดทิศตะวันตก</text>
    </svg>
  );
}
