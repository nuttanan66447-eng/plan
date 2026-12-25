"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Plan } from "@/lib/types";
import type { HouseEngine } from "./house3d/engine";
import { Icon } from "./Icon";

const HouseExplorer = dynamic(() => import("./house3d/HouseExplorer"), { ssr: false });

/** `at` mirrors PHASES in house3d/construction.ts (kept here so the page text does not pull in three.js). */
const STAGES = [
  { at: 0.1, name: "ฐานราก", body: "ขุดหลุมและวางฐานรากตามรายการคำนวณ" },
  { at: 0.24, name: "โครงสร้าง", body: "ตั้งเสา ยกคาน และเทพื้นทีละชั้น" },
  { at: 0.48, name: "ผนัง", body: "ก่อผนัง ติดประตูหน้าต่างตามแปลน" },
  { at: 0.68, name: "หลังคา", body: "ยกหลังคาขึ้นประกอบ ปิดบ้านให้พ้นแดดพ้นฝน" },
  { at: 0.86, name: "พร้อมอยู่", body: "เก็บงาน จัดสวน แล้วเข้าไปดูข้างในได้เลย" },
];
/** share of the scroll after which the house is finished and stays put while it is explored */
const FINISH = 0.86;

/** Home page opening: scrolling builds the house on an empty plot; once finished, the same scene can be walked through. */
export function BuildStory({ plan, total, minPrice }: { plan: Plan; total: number; minPrice: string }) {
  const track = useRef<HTMLElement>(null);
  const engine = useRef<HouseEngine | null>(null);
  const doneRef = useRef(false);
  const [mode, setMode] = useState<"wait" | "story" | "still" | "off">("wait");
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [q, setQ] = useState(0);

  const read = useCallback(() => {
    const el = track.current;
    if (!el) return 0;
    const stage = el.firstElementChild as HTMLElement;
    const room = el.offsetHeight - stage.offsetHeight;
    if (room < 10) return 0;
    const top = parseFloat(getComputedStyle(stage).top) || 0;
    const raw = Math.min(1, Math.max(0, (top - el.getBoundingClientRect().top) / room)) / FINISH;
    // once finished, small scrolls back do not throw the visitor out of a room
    return raw >= 1 || (doneRef.current && raw > 0.94) ? 1 : raw;
  }, []);

  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) doneRef.current = true;
    setDone(calm);
    if (net?.saveData) return setMode("off");
    // let the text paint before the 3D code is fetched
    const t = window.setTimeout(() => setMode(calm ? "still" : "story"), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (mode !== "story") return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const v = read();
      if (v < 1 && doneRef.current) {
        doneRef.current = false;
        setDone(false);
      }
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
  }, [mode, read]);

  const story = useMemo(() => ({
    done,
    onReady: (e: HouseEngine | null) => {
      engine.current = e;
      if (e) e.setBuild(read(), true);
      setReady(!!e);
    },
    onBuilt: () => {
      doneRef.current = true;
      setDone(true);
    },
  }), [done, read]);

  const goTo = (at: number) => {
    const el = track.current;
    if (!el) return;
    const stage = el.firstElementChild as HTMLElement;
    const top = parseFloat(getComputedStyle(stage).top) || 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - top + at * FINISH * (el.offsetHeight - stage.offsetHeight) + 2, behavior: "smooth" });
  };

  const playing = mode === "story";
  const stage = STAGES.findLastIndex((s) => q >= s.at);
  const intro = !playing || stage < 0;
  const facts = `แบบ ${plan.code} ภาพจำลองจากข้อมูลแบบ ขนาดห้องเป็นค่าประมาณ แปลนจริงอยู่ในเล่มพิมพ์เขียว`;

  const introText = (
    <div className="max-w-[560px]">
      <h1 className="text-[34px] font-bold leading-[1.25] tracking-tight sm:text-[46px] xl:text-[56px]">
        เห็นบ้านทั้งหลัง<br />ก่อนลงเสาเข็มต้นแรก
      </h1>
      <p className="mt-3 max-w-[460px] text-[16px] leading-7 text-ink-3 lg:mt-5 lg:text-[18px] lg:leading-8">
        เลือกจาก {total} แบบ เดินชมได้ทุกห้อง พร้อมเล่มยื่นขออนุญาตที่วิศวกรเซ็นรับรองและ BOQ เริ่มต้น {minPrice}
      </p>
      <div className="pointer-events-auto mt-5 flex flex-wrap gap-2.5 lg:mt-7">
        <Link href="/plans" className="btn btn-primary">ดูแบบบ้าน</Link>
        {playing && <button type="button" onClick={() => goTo(1)} className="btn border-ink bg-white hover:bg-ink hover:text-white"><Icon name="view_in_ar" /> เข้าไปในบ้าน</button>}
      </div>
    </div>
  );

  // reduced motion: words first, then the finished house to explore, nothing on top of it
  if (mode === "still") return (
    <section aria-label="ชมบ้านแบบ 3 มิติ">
      <div className="shell py-10 lg:py-14">{introText}</div>
      <div className="stage relative overflow-hidden bg-[#dde6f1]">
        <div className="absolute inset-0"><HouseExplorer plan={plan} wheelZoom={false} story={story} notice={facts} /></div>
      </div>
    </section>
  );

  return (
    <section ref={track} aria-label="ชมการสร้างบ้านแบบ 3 มิติ" className={mode === "wait" || playing ? "relative h-[430vh] lg:h-[520vh]" : "relative"}>
      <div className={`stage overflow-hidden bg-[#dde6f1] ${mode === "off" ? "relative" : "sticky"}`}>
        {mode === "off" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={plan.image} alt={plan.name_th} className="absolute inset-0 h-full w-full object-cover opacity-25" />
        ) : mode !== "wait" && (
          <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
            <HouseExplorer plan={plan} wheelZoom={false} story={story} notice={facts} />
          </div>
        )}

        {/* words beside the scene */}
        <div className={`pointer-events-none relative z-10 transition-opacity duration-500 ${done && playing ? "opacity-0" : ""}`} aria-hidden={done && playing}>
          <div className="shell pt-6 sm:pt-10 lg:flex lg:h-[calc(100svh-var(--header)-88px)] lg:items-center lg:pt-0">
            {intro ? (
              introText
            ) : (
              <div key={stage} className="max-w-[400px] animate-fade-up" aria-live="polite">
                <p className="font-display text-[44px] font-bold leading-none tabular-nums lg:text-[88px]">{Math.round(q * 100)}<span className="text-[0.45em]">%</span></p>
                <h2 className="mt-2 text-[26px] font-bold lg:mt-4 lg:text-[40px]">{STAGES[stage].name}</h2>
                <p className="mt-1 text-[16px] leading-7 lg:mt-3 lg:text-[18px] lg:leading-8 text-ink-3">{STAGES[stage].body}</p>
              </div>
            )}
          </div>
        </div>

        {playing && (
          <div className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-white/90 via-white/60 to-transparent pt-10 transition-[opacity,translate] duration-500 ${done ? "pointer-events-none translate-y-4 opacity-0" : ""}`} aria-hidden={done}>
            <div className="shell pb-4 lg:pb-6">
              {intro && <p className="mb-3 flex items-center gap-2 text-[15px] font-semibold"><Icon name="arrow_downward" className="motion-safe:animate-bounce" /> เลื่อนลงเพื่อเริ่มสร้างบ้าน</p>}
              <ol className="grid grid-cols-5 gap-1.5">
                {STAGES.map((s, i) => {
                  const end = STAGES[i + 1]?.at ?? 1;
                  const fill = Math.min(1, Math.max(0, (q - s.at) / (end - s.at)));
                  return (
                    <li key={s.name}>
                      <button type="button" tabIndex={done ? -1 : 0} onClick={() => goTo(i === 4 ? 1 : s.at + 0.02)} className={`block w-full pt-2 text-left text-[13px] font-semibold leading-tight lg:text-[15px] ${i === stage ? "text-ink" : "text-ink-3 hover:text-ink"}`}>
                        <span className="mb-2 block h-1 overflow-hidden bg-ink/20"><span className="block h-full origin-left bg-bronze" style={{ transform: `scaleX(${fill})` }} /></span>
                        {s.name}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
