"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Plan } from "@/lib/types";
import { CraneOpening } from "./CraneOpening";
import type { HouseEngine } from "./house3d/engine";
import { HouseNight, type NightHouse } from "./HouseNight";
import { Icon } from "./Icon";

const BuildScene = dynamic(() => import("./house3d/BuildScene"), { ssr: false });

/** `at` mirrors PHASES in house3d/construction.ts (kept here so the page text does not pull in three.js). */
const STAGES = [
  { at: 0.1, name: "ฐานราก", body: "ขุดหลุมและวางฐานรากตามรายการคำนวณ" },
  { at: 0.24, name: "โครงสร้าง", body: "ตั้งเสา ยกคาน และเทพื้นทีละชั้น" },
  { at: 0.48, name: "ผนัง", body: "ก่อผนัง ติดประตูหน้าต่างตามแปลน" },
  { at: 0.68, name: "หลังคา", body: "ยกหลังคาขึ้นประกอบ ปิดบ้านให้พ้นแดดพ้นฝน" },
  { at: 0.86, name: "พร้อมอยู่", body: "เก็บงาน จัดสวน พร้อมเข้าอยู่" },
];
/** share of the scroll the opening screen takes before building starts */
const OPEN = 0.1;
/** share of the scroll after which the house is finished; then dusk falls between NIGHT[0] and NIGHT[1] */
const FINISH = 0.72;
const NIGHT = [0.75, 0.87] as const;

/** A ring that closes as the work goes on, then a tick. */
function Tick({ fill }: { fill: number }) {
  if (fill === 1) return <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success text-white"><Icon name="check" className="!text-[17px]" /></span>;
  return <span className="h-6 w-6 shrink-0 rounded-full" style={{ background: `conic-gradient(var(--color-bronze) ${fill}turn, rgba(30, 35, 42, .2) 0)`, mask: "radial-gradient(circle, transparent 8.5px, #000 9px)" }} />;
}

/** Home page opening: a crane sets the name, then scrolling builds the house on an empty plot, then the page carries on below it. */
export function BuildStory({ plan, total, minPrice, night }: { plan: Plan; total: number; minPrice: string; night: NightHouse | null }) {
  const track = useRef<HTMLElement>(null);
  const engine = useRef<HouseEngine | null>(null);
  const opening = useRef<HTMLDivElement>(null);
  const calmRef = useRef(false);
  /** story = scroll builds it, still = finished house (reduced motion), off = photo (data saver or no 3D) */
  const [mode, setMode] = useState<"wait" | "story" | "still" | "off">("wait");
  const [ready, setReady] = useState(false);
  const [q, setQ] = useState(0);
  const [open, setOpen] = useState(true);
  const [dusk, setDusk] = useState(0);
  const finish = night ? FINISH : 0.94;
  /** scroll position to building progress */
  const built = useCallback((at: number) => Math.min(1, Math.max(0, (at - OPEN) / (finish - OPEN))), [finish]);

  const read = useCallback(() => {
    const el = track.current;
    if (calmRef.current) return 1;
    if (!el) return 0;
    const stage = el.firstElementChild as HTMLElement;
    const room = el.offsetHeight - stage.offsetHeight;
    if (room < 10) return 0;
    const top = parseFloat(getComputedStyle(stage).top) || 0;
    return Math.min(1, Math.max(0, (top - el.getBoundingClientRect().top) / room));
  }, []);

  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    calmRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (net?.saveData) return setMode("off");
    // let the text paint before the 3D code is fetched
    const t = window.setTimeout(() => setMode(calmRef.current ? "still" : "story"), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (mode !== "story") return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const at = read(), v = built(at), p = Math.min(1, at / OPEN);
      opening.current?.style.setProperty("--p", p.toFixed(3));
      setOpen(p < 0.5);
      const n = night ? Math.min(1, Math.max(0, (at - NIGHT[0]) / (NIGHT[1] - NIGHT[0]))) : 0;
      engine.current?.setDusk(n);
      setDusk(Math.round(n * 100) / 100);
      engine.current?.setBuild(v);
      setQ(Math.round(v * 200) / 200);
    };
    const onScroll = () => { raf ||= requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [mode, read, built, night]);

  const onReady = useCallback((e: HouseEngine | null) => {
    engine.current = e;
    e?.setBuild(built(read()), true);
    setReady(!!e);
  }, [read, built]);
  const onFail = useCallback(() => setMode("off"), []);

  const goTo = (at: number) => {
    const el = track.current;
    if (!el) return;
    const stage = el.firstElementChild as HTMLElement;
    const top = parseFloat(getComputedStyle(stage).top) || 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - top + (OPEN + at * (finish - OPEN)) * (el.offsetHeight - stage.offsetHeight) + 2, behavior: "smooth" });
  };

  const jump = (i: number) => goTo(i === STAGES.length - 1 ? 1 : STAGES[i].at + 0.02);
  const fill = (i: number) => Math.min(1, Math.max(0, (q - STAGES[i].at) / ((STAGES[i + 1]?.at ?? 1) - STAGES[i].at)));

  const playing = mode === "story";
  const stage = STAGES.findLastIndex((s) => q >= s.at);
  const now = STAGES[stage] ?? { name: "ที่ดินพร้อมสร้าง", body: "เริ่มจากที่ดินเปล่าของคุณ" };
  const moving = mode === "wait" || playing;

  const title = <>เห็นบ้านทั้งหลัง<br /> ก่อนลงเสาเข็มต้นแรก</>;
  const words = <>เลือกจาก {total} แบบ เดินชมได้ทุกห้อง พร้อมเล่มยื่นขออนุญาตที่วิศวกรเซ็นรับรองและ BOQ เริ่มต้น {minPrice}</>;
  const buttons = (
    <div className="pointer-events-auto flex flex-wrap gap-2.5">
      <Link href="/plans" className="btn btn-primary">ดูแบบบ้าน</Link>
      <Link href={`/plans/${plan.code}`} className="btn border-ink bg-white hover:bg-ink hover:text-white"><Icon name="view_in_ar" /> เดินชมบ้านหลังนี้</Link>
    </div>
  );

  return (
    <section ref={track} aria-label="ชมการสร้างบ้านแบบ 3 มิติ" className={moving ? night ? "relative h-[540vh] lg:h-[640vh]" : "relative h-[440vh] lg:h-[530vh]" : "relative"}>
      <div className={`stage overflow-hidden bg-[#dde6f1] ${mode === "off" || mode === "still" ? "relative" : "sticky"}`}>
        {mode === "off" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={plan.image} alt={plan.name_th} className="absolute inset-0 h-full w-full object-cover opacity-25" />
        ) : mode !== "wait" && (
          <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
            <BuildScene plan={plan} onReady={onReady} onFail={onFail} />
          </div>
        )}

        {/* words beside the scene */}
        <div className="pointer-events-none relative z-10" style={{ opacity: 1 - Math.min(1, dusk * 3) }}>
          <div className="shell pt-6 sm:pt-10 lg:flex lg:h-[calc(100svh-var(--header)-88px)] lg:items-center lg:pt-0">
            {!moving ? (
              <div className="max-w-[560px]">
                <h1 className="text-[34px] font-bold leading-[1.25] tracking-tight sm:text-[46px] xl:text-[56px]">{title}</h1>
                <p className="mb-5 mt-3 max-w-[460px] text-[16px] leading-7 text-ink-3 lg:mb-7 lg:mt-5 lg:text-[18px] lg:leading-8">{words}</p>
                {buttons}
              </div>
            ) : playing && !open && (
              <div className="max-w-[400px]">
                <p className="font-display text-[44px] font-bold leading-none tabular-nums lg:text-[104px]">{Math.round(q * 100)}<span className="text-[0.45em]">%</span></p>
                <div key={stage} className="animate-fade-up" aria-live="polite">
                  <h2 className="mt-2 text-[26px] font-bold lg:mt-3 lg:text-[36px]">{now.name}</h2>
                  <p className="mt-1 text-[16px] leading-7 text-ink-3 lg:text-[18px] lg:leading-8">{now.body}</p>
                </div>
                <ol className="pointer-events-auto mt-6 hidden max-w-[320px] border-t border-ink/20 lg:block">
                  {STAGES.map((s, i) => (
                    <li key={s.name} className="border-b border-ink/20">
                      <button type="button" onClick={() => jump(i)} className={`flex w-full items-center gap-3 py-2.5 text-left text-[17px] font-semibold ${i <= stage ? "text-ink" : "text-ink-3 hover:text-ink"}`}>
                        <Tick fill={fill(i)} /> {s.name}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {playing && (
          <div className="absolute inset-x-0 bottom-0 z-10 lg:hidden bg-gradient-to-t from-white/90 via-white/60 to-transparent pt-10" style={{ opacity: 1 - Math.min(1, dusk * 3) }} inert={dusk > 0.5}>
            <div className="shell pb-4 lg:pb-6">
              <ol className="grid grid-cols-5 gap-1.5">
                {STAGES.map((s, i) => (
                  <li key={s.name}>
                    <button type="button" onClick={() => jump(i)} className={`block w-full pt-2 text-left text-[13px] font-semibold leading-tight ${i === stage ? "text-ink" : "text-ink-3"}`}>
                      <span className="mb-2 block h-1 overflow-hidden bg-ink/20"><span className={`block h-full origin-left ${fill(i) === 1 ? "bg-success" : "bg-bronze"}`} style={{ transform: `scaleX(${fill(i)})` }} /></span>
                      {s.name}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        {moving && (
          <div inert={!open}>
            <CraneOpening ref={opening}>
              <div className="grid gap-x-12 gap-y-3 lg:grid-cols-[1.15fr_1fr] lg:items-end">
                <h1 className="text-[29px] font-bold leading-[1.25] tracking-tight sm:text-[40px] xl:text-[48px]">{title}</h1>
                <div className="max-w-[500px]">
                  <p className="mb-4 text-[16px] leading-7 text-ink-3 lg:text-[18px] lg:leading-8">{words}</p>
                  {buttons}
                </div>
              </div>
            </CraneOpening>
          </div>
        )}
        {playing && night && <div className={`absolute inset-0 z-20 ${dusk > 0.5 ? "" : "pointer-events-none"}`}><HouseNight house={night} show={dusk} load={q > 0.3} /></div>}
      </div>
      {/* without the scroll story the dusk scene follows as a section of its own */}
      {!playing && mode !== "wait" && night && <div className="stage"><HouseNight house={night} /></div>}
    </section>
  );
}
