"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { houseLayout, ROOM_ICON, roomArea, roomSize, type FloorLayout } from "@/lib/house-layout";
import type { Plan } from "@/lib/types";
import { Icon } from "../Icon";
import { HOME, HouseEngine, type View } from "./engine";

const count = (f: FloorLayout) => {
  const beds = f.rooms.filter((r) => r.kind === "bed" || r.kind === "master").length;
  const baths = f.rooms.filter((r) => r.kind === "bath").length;
  return [beds && `${beds} นอน`, baths && `${baths} น้ำ`].filter(Boolean).join(" ");
};

/** Play the house being built first; the page drives it through the engine and the controls appear once it is finished. */
export interface HouseStory { onReady: (engine: HouseEngine | null) => void; onBuilt: () => void; done: boolean }

/**
 * Walk-through of a house generated from a plan's data: turn the whole house, open a storey to see its
 * furnished layout, then step into any room and look around.
 */
export default function HouseExplorer({ plan, wheelZoom = true, notice, story }: { plan: Plan; wheelZoom?: boolean; notice?: string; story?: HouseStory }) {
  const layout = useMemo(() => houseLayout(plan), [plan]);
  const mount = useRef<HTMLDivElement>(null);
  const engine = useRef<HouseEngine | null>(null);
  const floorTags = useRef<(HTMLButtonElement | null)[]>([]);
  const roomTags = useRef<(HTMLButtonElement | null)[]>([]);
  const youAreHere = useRef<SVGGElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(HOME);
  const [view, setView] = useState<View>(HOME);
  const [hover, setHover] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const [hour, setHour] = useState(story ? 16 : 15);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);

  const storyRef = useRef(story);
  storyRef.current = story;
  const chrome = !story || story.done;

  const floor = view.floor == null ? null : layout.floors[view.floor];
  const room = floor && view.room != null ? floor.rooms[view.room] : null;

  const go = useCallback((v: View) => {
    viewRef.current = v;
    setView(v);
    setHover(null);
    setAuto(false);
    engine.current?.go(v);
  }, []);
  const point = (i: number | null) => {
    setHover(i);
    engine.current?.setGlow(i);
  };

  /** Keep the HTML tags on top of what they name; crowded room tags shrink to an icon. */
  const place = useCallback(() => {
    const e = engine.current, el = mount.current;
    if (!e || !el) return;
    const v = viewRef.current;
    if (v.floor == null) {
      layout.floors.forEach((_, i) => {
        const tag = floorTags.current[i];
        if (!tag) return;
        const a = e.floorAnchor(i);
        const x = Math.min(a.x + 14, el.clientWidth - tag.offsetWidth - 8);
        tag.style.transform = `translate(${x}px, ${a.y}px) translateY(-50%)`;
        tag.style.opacity = e.moving ? "0" : "1";
      });
    } else if (v.room == null) {
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      const rooms = layout.floors[v.floor].rooms;
      rooms.map((r, i) => ({ i, size: r.w * r.h })).sort((a, b) => b.size - a.size).forEach(({ i }) => {
        const tag = roomTags.current[i];
        if (!tag) return;
        const a = e.roomAnchor(v.floor!, i);
        const wide = Number((tag.dataset.wide ??= String(tag.offsetWidth)));
        const free = (w: number, h: number) => {
          const q = { x: a.x - w / 2, y: a.y - h / 2, w, h };
          return placed.some((p) => q.x < p.x + p.w + 2 && p.x < q.x + w + 2 && q.y < p.y + p.h + 2 && p.y < q.y + h + 2) ? null : q;
        };
        const big = free(wide, 34);
        const q = big ?? free(32, 32);
        tag.dataset.small = String(!big);
        tag.style.opacity = !q || e.moving ? "0" : "1";
        tag.style.pointerEvents = !q || e.moving ? "none" : "";
        tag.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -50%)`;
        if (q) placed.push(q);
      });
    } else if (youAreHere.current) {
      const s = e.standing();
      youAreHere.current.setAttribute("transform", `translate(${s.x} ${s.y}) rotate(${(s.angle * 180) / Math.PI})`);
    }
  }, [layout]);

  useEffect(() => {
    if (!mount.current) return;
    try {
      engine.current = new HouseEngine(mount.current, plan, layout, { onPick: go, onHover: setHover, onTouch: () => setAuto(false), onFrame: place, onBuilt: () => { setView(viewRef.current = HOME); setAuto(true); storyRef.current?.onBuilt(); } }, { story: !!storyRef.current });
      storyRef.current?.onReady(engine.current);
    } catch (err) {
      console.error("3D view unavailable", err);
      setFailed(true);
      return;
    }
    viewRef.current = HOME;
    setView(HOME);
    return () => {
      storyRef.current?.onReady(null);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [plan, layout, go, place]);

  useEffect(() => engine.current?.setHour(hour), [hour, plan, chrome]);
  useEffect(() => engine.current?.setAuto(auto), [auto, plan, view, chrome]);
  useEffect(() => {
    engine.current?.setWheel(wheelZoom || full);
    engine.current?.setTouch(full);
  }, [wheelZoom, full, plan]);
  useEffect(() => {
    if (!full) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);
  // keep the chosen room's chip in sight without scrolling the page
  useEffect(() => {
    const box = chips.current, chip = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box) box.scrollTo({ left: chip ? chip.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2 : 0, behavior: "smooth" });
  }, [view]);

  if (failed) {
    return (
      <div className="grid h-full place-items-center bg-wash-2 p-6 text-center text-[13px] text-muted">
        เบราว์เซอร์นี้ไม่รองรับการแสดงผล 3D (WebGL) — ลองเปิดด้วย Chrome, Safari หรือ Edge รุ่นล่าสุด
      </div>
    );
  }

  const step = (d: number) => floor && view.floor != null && view.room != null && go({ floor: view.floor, room: (view.room + d + floor.rooms.length) % floor.rooms.length });
  const above = story && !full ? "bottom-[108px]" : "bottom-3"; // clear of the bar that slides over the picture
  const tool = "grid h-10 w-10 place-items-center text-[17px] hover:bg-white/10";

  return (
    <div className={`flex flex-col bg-wash-2 ${full ? "fixed inset-0 z-[100]" : "absolute inset-0"}`}>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" role="img" aria-label={`โมเดล 3 มิติของ ${plan.code} ลากเพื่อหมุน กดที่ชั้นหรือห้องเพื่อเข้าไปดู`} />

        {chrome && <>
        {/* tags that follow the model */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {view.floor == null && layout.floors.map((f, i) => (
            <button key={f.index} ref={(b) => { floorTags.current[i] = b; }} type="button" onClick={() => go({ floor: i, room: null })} onPointerEnter={() => point(i)} onPointerLeave={() => point(null)} style={{ opacity: 0 }}
              className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-[12.5px] font-bold shadow-[2px_2px_0_0_rgba(30,35,42,.25)] transition-[background,color,opacity] ${hover === i ? "bg-bronze text-ink" : "bg-ink text-white"}`}>
              ชั้น {i + 1} <Icon name="arrow_forward" className={hover === i ? "" : "text-bronze-light"} />
            </button>
          ))}
          {floor && view.room == null && floor.rooms.map((r, i) => (
            <button key={r.id} ref={(b) => { roomTags.current[i] = b; }} type="button" onClick={() => go({ floor: floor.index, room: i })} onPointerEnter={() => point(i)} onPointerLeave={() => point(null)} aria-label={`เข้าไปดู${r.th}`} style={{ opacity: 0 }}
              className={`group pointer-events-auto absolute left-0 top-0 flex h-8 items-center gap-1.5 whitespace-nowrap px-2 text-[12px] font-semibold shadow-[0_1px_4px_rgba(30,35,42,.3)] transition-[background,opacity] ${hover === i ? "z-10 bg-bronze text-ink" : "bg-white/95 text-ink"}`}>
              <Icon name={ROOM_ICON[r.kind]} className={`text-[16px] ${hover === i ? "" : "text-bronze-dark"}`} />
              <span className="group-data-[small=true]:hidden">{r.th}</span>
            </button>
          ))}
        </div>

        <div className="absolute right-3 top-3 flex items-center gap-2 bg-ink/85 px-2.5 py-2 text-[11.5px] text-white">
          <Icon name={hour >= 18 || hour <= 6 ? "dark_mode" : "light_mode"} className="text-bronze" />
          <label htmlFor="house-hour" className="whitespace-nowrap">เวลา {String(hour).padStart(2, "0")}:00</label>
          <input id="house-hour" type="range" min={6} max={18} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-20 accent-[#c59b27] sm:w-28" />
        </div>

        {view.floor == null ? (
          <p className="pointer-events-none absolute left-3 top-3 hidden bg-ink/85 px-2.5 py-2 text-[11.5px] font-semibold text-white sm:block">
            <Icon name="touch_app" className="text-bronze" /> ลากเพื่อหมุน กดที่ชั้นเพื่อเปิดดูข้างใน
          </p>
        ) : (
          <button type="button" onClick={() => go(room ? { floor: view.floor!, room: null } : HOME)} className="absolute left-3 top-3 flex h-10 items-center gap-1.5 bg-ink px-3 text-[12.5px] font-bold text-white hover:bg-bronze hover:text-ink">
            <Icon name="arrow_back" /> {room ? `แปลนชั้น ${view.floor + 1}` : "ทั้งหลัง"}
          </button>
        )}

        {/* where you are on the plan */}
        {floor && room && (
          <svg viewBox={`-0.3 -0.3 ${floor.width + 0.6} ${floor.depth + 0.6}`} className="absolute left-3 top-16 hidden h-36 border border-hairline bg-white/95 p-1 sm:block md:h-44" aria-label={`แปลนชั้น ${floor.index + 1}`}>
            {floor.rooms.map((r, i) => (
              <rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.h} onClick={() => go({ floor: floor.index, room: i })} strokeWidth={0.1}
                className={`cursor-pointer stroke-ink ${i === view.room ? "fill-bronze-light" : r.outdoor ? "fill-wash-3 hover:fill-bronze-wash" : "fill-white hover:fill-bronze-wash"}`}><title>{r.th}</title></rect>
            ))}
            <g ref={youAreHere} className="pointer-events-none">
              <path d="M0 0 L2.4 -1.3 L2.4 1.3 Z" className="fill-ink/25" />
              <circle r={0.38} className="fill-ink stroke-white" strokeWidth={0.12} />
            </g>
          </svg>
        )}

        {room && (
          <div className={`absolute ${above} left-3 flex max-w-[calc(100%-7.25rem)] items-stretch bg-white shadow-[3px_3px_0_0_rgba(30,35,42,.25)]`} aria-live="polite">
            <button type="button" onClick={() => step(-1)} className="grid w-9 place-items-center text-[20px] hover:bg-bronze-wash" aria-label="ห้องก่อนหน้า"><Icon name="chevron_left" /></button>
            <div className="min-w-0 px-1 py-2">
              <p className="truncate text-[14px] font-bold leading-tight">{room.th}</p>
              <p className="text-[11.5px] leading-tight text-muted">{roomSize(room)} ({roomArea(room)} ตร.ม.)</p>
            </div>
            <button type="button" onClick={() => step(1)} className="grid w-9 place-items-center text-[20px] hover:bg-bronze-wash" aria-label="ห้องถัดไป"><Icon name="chevron_right" /></button>
          </div>
        )}

        <div className={`absolute ${above} right-3 flex flex-col bg-ink/90 text-white sm:flex-row`}>
          <button type="button" onClick={() => { setAuto(false); engine.current?.zoom(0.8); }} className={`${tool} hidden sm:grid`} aria-label="ซูมเข้า"><Icon name="zoom_in" /></button>
          <button type="button" onClick={() => { setAuto(false); engine.current?.zoom(1.25); }} className={`${tool} hidden sm:grid`} aria-label="ซูมออก"><Icon name="zoom_out" /></button>
          {view.floor == null && <button type="button" onClick={() => setAuto((v) => !v)} className={`${tool} ${auto ? "!bg-bronze text-ink" : ""}`} aria-label={auto ? "หยุดหมุนอัตโนมัติ" : "หมุนอัตโนมัติ"} aria-pressed={auto}><Icon name="3d_rotation" /></button>}
          <button type="button" onClick={() => { go(view); }} className={tool} aria-label="รีเซ็ตมุมมอง"><Icon name="restart_alt" /></button>
          <button type="button" onClick={() => setFull((v) => !v)} className={tool} aria-label={full ? "ออกจากเต็มจอ" : "ดูเต็มจอ"}><Icon name={full ? "fullscreen_exit" : "fullscreen"} /></button>
        </div>
        </>}
      </div>

      {/* same navigation without having to aim at the model */}
      <div className={`shrink-0 border-t border-hairline bg-white ${story && !full ? "absolute inset-x-0 bottom-0 transition-transform duration-500" : ""} ${chrome ? "" : "invisible translate-y-full"}`}>
        <div className="flex border-b border-hairline text-[13px]">
          <button type="button" onClick={() => go(HOME)} aria-pressed={view.floor == null} className={`flex h-11 items-center gap-1.5 px-3.5 font-semibold sm:px-5 ${view.floor == null ? "bg-bronze text-ink" : "hover:bg-wash"}`}><Icon name="home" /> ทั้งหลัง</button>
          {layout.floors.map((f, i) => (
            <button key={f.index} type="button" onClick={() => go({ floor: i, room: null })} onPointerEnter={() => view.floor == null && point(i)} onPointerLeave={() => view.floor == null && point(null)} aria-pressed={view.floor === i}
              className={`flex h-11 items-center gap-2 border-l border-hairline px-3.5 font-semibold sm:px-5 ${view.floor === i ? "bg-bronze text-ink" : "hover:bg-wash"}`}>
              ชั้น {i + 1} <span className={`hidden text-[11.5px] font-normal md:inline ${view.floor === i ? "text-ink/75" : "text-muted"}`}>{f.area} ตร.ม. {count(f)}</span>
            </button>
          ))}
        </div>
        <div ref={chips} className="relative flex h-[52px] items-center gap-1.5 overflow-x-auto px-3 scrollbar-none">
          {floor ? floor.rooms.map((r, i) => (
            <button key={r.id} type="button" onClick={() => go({ floor: floor.index, room: i })} onPointerEnter={() => view.room == null && point(i)} onPointerLeave={() => view.room == null && point(null)} aria-pressed={view.room === i}
              className={`flex h-9 shrink-0 items-center gap-1.5 border px-2.5 text-[12.5px] font-semibold ${view.room === i ? "border-ink bg-ink text-white" : hover === i ? "border-bronze bg-bronze-wash" : "border-hairline bg-canvas"}`}>
              <Icon name={ROOM_ICON[r.kind]} className="text-[17px] text-bronze" /> {r.th} <span className="text-[11px] font-normal opacity-70">{roomArea(r)} ม²</span>
            </button>
          )) : (
            <p className="text-[12px] leading-snug text-muted">{notice ?? "ภาพจำลองจากข้อมูลแบบ ขนาดห้องและเฟอร์นิเจอร์เป็นค่าโดยประมาณ แบบจริงอยู่ในเล่มพิมพ์เขียว"}</p>
          )}
        </div>
      </div>
    </div>
  );
}
