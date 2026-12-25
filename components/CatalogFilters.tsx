"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "./Icon";
import { BUDGET_RANGE, PLAN_STYLES } from "@/lib/format";

type Params = Record<string, string | undefined>;

const BUDGETS = Object.entries(BUDGET_RANGE).map(([key, b]) => ({ key, label: b.label }));
const FILTER_KEYS = ["storeys", "area", "beds", "land", "budget", "features"] as const;
const FEATURES = [
  { key: "tour360", label: "หมุนดู 3 มิติได้รอบบ้าน", icon: "view_in_ar" },
  { key: "dollhouse", label: "มีภาพตัดให้ดูข้างใน", icon: "splitscreen" },
  { key: "universal", label: "เหมาะกับผู้สูงอายุ", icon: "accessible" },
  { key: "pool", label: "มีสระว่ายน้ำ", icon: "pool" },
  { key: "narrow", label: "เหมาะที่ดินหน้าแคบ", icon: "width" },
];

export function useParamNav(params: Params) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const set = (patch: Params) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch, page: patch.page })) if (v) next.set(k, v);
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return { set, pending };
}

const list = (v?: string) => (v ? v.split(",").filter(Boolean) : []);
const toggleIn = (v: string | undefined, item: string) => {
  const l = list(v);
  return (l.includes(item) ? l.filter((x) => x !== item) : [...l, item]).join(",") || undefined;
};

export function CatalogFilters({ params, counts }: { params: Params; counts: Record<number, number> }) {
  const { set, pending } = useParamNav(params);
  const [area, setArea] = useState(Number(params.area) || 600);
  const [open, setOpen] = useState(false);
  useEffect(() => setArea(Number(params.area) || 600), [params.area]);

  const storeys = list(params.storeys);
  const features = list(params.features);
  const activeCount = FILTER_KEYS.filter((k) => params[k]).length;

  const body = (
    <div className={`divide-y divide-hairline transition-opacity ${pending ? "opacity-60" : ""}`}>
      <div role="group" aria-label="จำนวนชั้น" className="pb-5">
        <p className="mb-3 text-[16px] font-bold">จำนวนชั้น</p>
        {[[1, "1 ชั้น"], [2, "2 ชั้น"], [3, "3 ชั้นขึ้นไป"]].map(([n, l]) => (
          <label key={n} className="flex cursor-pointer items-center gap-3 min-h-11 py-1 text-[16px]">
            <input type="checkbox" className="check" checked={storeys.includes(String(n))} onChange={() => set({ storeys: toggleIn(params.storeys, String(n)) })} />
            <span className="flex-1">{l}</span>
            <span className={`text-[13px] ${storeys.includes(String(n)) ? "font-bold text-bronze-dark" : "text-subtle"}`}>{counts[n as number] ?? 0}</span>
          </label>
        ))}
      </div>

      <div className="py-5">
        <div className="flex items-center justify-between">
          <p className="text-[16px] font-bold">พื้นที่ใช้สอย</p>
          <p className="whitespace-nowrap text-[15px] font-bold text-bronze-dark">{area >= 600 ? "ทุกขนาด" : `ไม่เกิน ${area}`}</p>
        </div>
        <input type="range" min={100} max={600} step={10} value={area} aria-label="พื้นที่ใช้สอยสูงสุด"
          onChange={(e) => setArea(Number(e.target.value))}
          onPointerUp={() => set({ area: area >= 600 ? undefined : String(area) })}
          onKeyUp={() => set({ area: area >= 600 ? undefined : String(area) })}
          className="mt-3 w-full accent-[#c59b27]" />
        <div className="flex justify-between text-[13px] text-subtle"><span>100</span><span>350</span><span>600+ ตร.ม.</span></div>
      </div>

      <div className="py-5">
        <p className="mb-3 text-[16px] font-bold">จำนวนห้องนอน</p>
        <div className="grid grid-cols-4 gap-1.5">
          {["2", "3", "4", "5"].map((b) => (
            <button key={b} type="button" onClick={() => set({ beds: params.beds === b ? undefined : b })}
              className={`h-11 border text-[16px] font-semibold ${params.beds === b ? "border-ink bg-ink text-white" : "border-hairline bg-white hover:border-ink"}`}>
              {b === "5" ? "5+" : b}
            </button>
          ))}
        </div>
      </div>

      <div role="group" aria-label="ขนาดที่ดินขั้นต่ำ" className="py-5">
        <p className="mb-3 text-[16px] font-bold">ขนาดที่ดินขั้นต่ำ</p>
        {[["s", "ไม่เกิน 50 ตร.ว."], ["m", "50-100 ตร.ว."], ["l", "มากกว่า 100 ตร.ว."]].map(([k, l]) => (
          <label key={k} className="flex cursor-pointer items-center gap-3 min-h-11 py-1 text-[16px]">
            <input type="radio" name="land" className="radio" checked={params.land === k} onChange={() => set({ land: k })} onClick={() => params.land === k && set({ land: undefined })} />
            {l}
          </label>
        ))}
      </div>

      <div className="py-5">
        <p className="mb-3 text-[16px] font-bold">งบค่าก่อสร้าง</p>
        <div className="grid grid-cols-2 gap-1.5">
          {BUDGETS.map((b) => (
            <button key={b.key} type="button" onClick={() => set({ budget: params.budget === b.key ? undefined : b.key })}
              className={`min-h-11 border px-2.5 text-left text-[15px] ${params.budget === b.key ? "border-ink bg-ink text-white" : "border-hairline bg-wash hover:border-ink"}`}>
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div role="group" aria-label="อื่นๆ" className="pt-5">
        <p className="mb-3 text-[16px] font-bold">อื่นๆ</p>
        {FEATURES.map((f) => (
          <label key={f.key} className="flex cursor-pointer items-center gap-3 min-h-11 py-1 text-[16px]">
            <input type="checkbox" className="check" checked={features.includes(f.key)} onChange={() => set({ features: toggleIn(params.features, f.key) })} />
            <Icon name={f.icon} className="text-muted" /> {f.label}
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-outline w-full lg:hidden">
        <Icon name="tune" /> กรองแบบบ้าน {activeCount > 0 && <span className="bg-bronze px-1.5 text-[14px] text-ink">{activeCount}</span>}
      </button>
      <aside className="card hidden p-5 lg:block">
        <div className="mb-4 flex items-center justify-between border-b border-hairline pb-4">
          <h2 className="flex items-center gap-2 text-[16px] font-bold"><Icon name="tune" className="text-bronze-dark" /> ตัวกรอง</h2>
          {activeCount > 0 && <button onClick={() => set({ storeys: undefined, area: undefined, beds: undefined, land: undefined, budget: undefined, features: undefined })} className="text-[13px] text-bronze-dark underline-offset-2 hover:underline">ล้างทั้งหมด</button>}
        </div>
        {body}
      </aside>
      {open && (
        <div className="fixed inset-0 z-[60] flex lg:hidden" role="dialog" aria-modal="true" aria-label="ตัวกรอง">
          <div className="absolute inset-0 bg-ink/60 backdrop-blur-[4px]" onClick={() => setOpen(false)} />
          <div className="relative ml-auto flex h-full w-[88%] max-w-sm flex-col border-l border-ink bg-white">
            <div className="flex items-center justify-between border-b border-hairline p-4">
              <h2 className="text-[16px] font-bold">ตัวกรอง</h2>
              <button onClick={() => setOpen(false)} aria-label="ปิด" className="grid h-9 w-9 place-items-center border border-hairline"><Icon name="close" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{body}</div>
            <div className="grid grid-cols-2 gap-2 border-t border-hairline p-4">
              <button className="btn btn-ghost" onClick={() => set({ storeys: undefined, area: undefined, beds: undefined, land: undefined, budget: undefined, features: undefined })}>รีเซ็ต</button>
              <button className="btn btn-primary" onClick={() => setOpen(false)}>ดูผลลัพธ์</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** The filters in use, each removable with one tap. */
export function ActiveFilters({ params }: { params: Params }) {
  const { set } = useParamNav(params);
  const on: [string, Params][] = [];
  if (params.q) on.push([`“${params.q}”`, { q: undefined }]);
  for (const n of list(params.storeys)) on.push([n === "3" ? "3 ชั้นขึ้นไป" : `${n} ชั้น`, { storeys: toggleIn(params.storeys, n) }]);
  if (params.beds) on.push([params.beds === "5" ? "5 ห้องนอนขึ้นไป" : `${params.beds} ห้องนอน`, { beds: undefined }]);
  if (params.area) on.push([`ไม่เกิน ${params.area} ตร.ม.`, { area: undefined }]);
  if (params.land) on.push([`ที่ดิน${{ s: "ไม่เกิน 50 ตร.ว.", m: " 50-100 ตร.ว.", l: "มากกว่า 100 ตร.ว." }[params.land] ?? ""}`, { land: undefined }]);
  if (params.budget) on.push([`งบ ${BUDGETS.find((b) => b.key === params.budget)?.label ?? ""}`, { budget: undefined }]);
  for (const k of list(params.features)) on.push([FEATURES.find((f) => f.key === k)?.label ?? k, { features: toggleIn(params.features, k) }]);
  if (!on.length) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {on.map(([label, patch]) => (
        <button key={label} type="button" onClick={() => set(patch)} aria-label={`เอาตัวกรอง ${label} ออก`} className="chip h-10 cursor-pointer bg-white text-[15px] hover:border-ink">{label} <Icon name="close" /></button>
      ))}
      <button type="button" onClick={() => set({ q: undefined, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])) })} className="h-10 px-2 text-[15px] font-semibold text-bronze-dark hover:underline">ล้างทั้งหมด</button>
    </div>
  );
}

export function CatalogToolbar({ params, total }: { params: Params; total: number }) {
  const { set, pending } = useParamNav(params);
  const [q, setQ] = useState(params.q ?? "");
  useEffect(() => setQ(params.q ?? ""), [params.q]);
  const styles = [["", "ทุกสไตล์"], ...PLAN_STYLES.map((s) => [s.key, s.th])];
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(e) => { e.preventDefault(); set({ q: q.trim() || undefined }); }} className="flex max-w-2xl border border-line-strong bg-white" role="search">
        <Icon name="search" className="ml-3 self-center text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="พิมพ์ชื่อหรือรหัสแบบบ้าน" aria-label="ค้นหาแบบบ้าน" className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none" />
        <button className="btn btn-primary btn-sm m-1">{pending ? <Icon name="progress_activity" className="animate-spin" /> : "ค้นหา"}</button>
      </form>
      <div className="flex gap-1.5 overflow-x-auto scrollbar-none">
        {styles.map(([k, l]) => (
          <button key={k} onClick={() => set({ style: k || undefined })} className={`chip h-10 shrink-0 text-[15px] cursor-pointer ${(params.style ?? "") === k ? "chip-active" : "hover:border-ink"}`}>
            {l}{!k && (params.style ? "" : ` (${total})`)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SortSelect({ params }: { params: Params }) {
  const { set } = useParamNav(params);
  return (
    <label className="flex items-center gap-2 text-[13px] text-muted">
      จัดเรียง:
      <select value={params.sort ?? "popular"} onChange={(e) => set({ sort: e.target.value === "popular" ? undefined : e.target.value })} className="input !w-auto !py-2 text-[14px]">
        <option value="popular">ยอดนิยม</option>
        <option value="price_asc">ราคาแบบ ต่ำ → สูง</option>
        <option value="price_desc">ราคาแบบ สูง → ต่ำ</option>
        <option value="area_asc">พื้นที่ใช้สอย น้อย → มาก</option>
        <option value="area_desc">พื้นที่ใช้สอย มาก → น้อย</option>
        <option value="newest">ใหม่ล่าสุด</option>
      </select>
    </label>
  );
}
