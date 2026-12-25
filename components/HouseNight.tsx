"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FloorPhoto } from "@/lib/photo-floors";
import { Icon } from "./Icon";

export interface NightFloor { area: string; rooms: string; names: string }
export interface NightHouse { code: string; name: string; image: string; price: string; build: string; photo: FloorPhoto; floors: NightFloor[] }

/**
 * The finished house at dusk: point at a storey and it lights up, then go in. Fills its (positioned) parent;
 * `show` fades it in over whatever is behind.
 */
export function HouseNight({ house, show = 1, load = true }: { house: NightHouse; show?: number; load?: boolean }) {
  const { photo, floors } = house;
  const router = useRouter();
  const [floor, setFloor] = useState(floors.length - 1);
  const [inside, setInside] = useState(false);
  const [pan, setPan] = useState(0);
  const drag = useRef<{ from: number; pan: number } | null>(null);
  const timer = useRef(0);
  // night falls first, then the lights of the house come on
  const lit = Math.min(1, Math.max(0, (show - 0.35) / 0.65));
  const live = show > 0.5;
  const spot = photo.floors[floor], info = floors[floor];

  useEffect(() => { if (!live) setInside(false); }, [live]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const enter = () => {
    const href = `/plans/${house.code}?floor=${floor + 1}`;
    if (!spot.interior && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return router.push(href);
    setPan(0);
    setInside(true);
    if (!spot.interior) timer.current = window.setTimeout(() => router.push(href), 1000);
  };

  const points = (o: [number, number][]) => o.map((p) => p.join(",")).join(" ");
  const left = (Math.min(...spot.outline.map((p) => p[0])) / photo.width) * 100;
  const middle = (spot.entry[1] / photo.height) * 100;

  return (
    <div className="house-night absolute inset-0 overflow-hidden text-white" style={{ backgroundColor: `rgb(20 27 39 / ${Math.min(1, show / 0.45)})`, visibility: show > 0 ? "visible" : "hidden" }} inert={!live}>
      <div className="house-night-photo" style={{ transformOrigin: `${(spot.entry[0] / photo.width) * 100}% ${middle}%`, transform: inside ? "scale(6)" : `scale(${1 + (1 - show) * 0.06})`, opacity: inside ? 0 : lit }} data-inside={inside}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {load && <img src={house.image} alt={`${house.name} ช่วงพลบค่ำ`} className="absolute inset-0 h-full w-full" />}
        <svg viewBox={`0 0 ${photo.width} ${photo.height}`} className="absolute inset-0 h-full w-full">
          <defs>
            <filter id="night-soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="5" /></filter>
            {/* the same photo with its lights turned up */}
            <filter id="night-warm" colorInterpolationFilters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="1.65" /><feFuncG type="linear" slope="1.4" /><feFuncB type="linear" slope="1.16" /></feComponentTransfer></filter>
            {photo.floors.map((f, i) => (
              <mask key={i} id={`night-lit-${i}`}><polygon points={points(f.outline)} fill="#fff" filter="url(#night-soft)" /></mask>
            ))}
            {photo.floors.map((f, i) => (
              <mask key={i} id={`night-rest-${i}`}><rect width={photo.width} height={photo.height} fill="#fff" /><polygon points={points(f.outline)} fill="#000" filter="url(#night-soft)" /></mask>
            ))}
          </defs>
          {photo.floors.map((f, i) => (
            <g key={i} className="transition-opacity duration-500" style={{ opacity: i === floor ? 1 : 0 }}>
              <rect width={photo.width} height={photo.height} fill="#0b1322" opacity="0.42" mask={`url(#night-rest-${i})`} />
              {load && <g mask={`url(#night-lit-${i})`}><image href={house.image} width={photo.width} height={photo.height} filter="url(#night-warm)" /></g>}
              <polygon points={points(f.outline)} fill="none" stroke="#ffdc93" strokeWidth="1.6" strokeLinejoin="round" opacity="0.85" />
            </g>
          ))}
          {photo.floors.map((f, i) => (
            <polygon key={i} points={points(f.outline)} fill="transparent" className="cursor-pointer" onPointerEnter={(e) => e.pointerType === "mouse" && setFloor(i)} onClick={() => setFloor(i)} />
          ))}
        </svg>
        <p className="house-night-tag" style={{ left: `${left}%`, top: `${middle}%` }} aria-hidden="true"><span>ชั้น {floor + 1}</span></p>
      </div>

      {/* the inside, reached through the window */}
      {spot.interior && (
        <div className={`absolute inset-0 transition-[opacity,scale] duration-[900ms] ease-out ${inside ? "opacity-100 delay-500" : "pointer-events-none scale-110 opacity-0"}`} inert={!inside}>
          {load && live && (
            <div role="img" aria-label={`ภาพตัวอย่างภายในชั้น ${floor + 1}`} className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
              style={{ backgroundImage: `url(${spot.interior})`, backgroundSize: "auto 104%", backgroundRepeat: "repeat-x", backgroundPosition: `calc(50% + ${pan}px) 50%` }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { from: e.clientX, pan }; }}
              onPointerMove={(e) => drag.current && setPan(drag.current.pan + e.clientX - drag.current.from)}
              onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0d131d]/90 to-transparent pb-5 pt-24 lg:pb-8">
            <div className="shell flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[26px] font-bold lg:text-[36px]">ภายในชั้น {floor + 1}</p>
                <p className="mt-1 text-[15px] text-white/80 lg:text-[17px]">ภาพตัวอย่างการตกแต่ง ลากซ้ายขวาเพื่อดูรอบห้อง</p>
              </div>
              <div className="pointer-events-auto flex flex-wrap gap-2.5">
                <button type="button" onClick={() => setInside(false)} className="house-night-btn border border-white/40 bg-white/10 backdrop-blur-md hover:bg-white/20"><Icon name="arrow_back" /> ออกมาดูทั้งหลัง</button>
                <Link href={`/plans/${house.code}?floor=${floor + 1}`} className="house-night-btn house-night-gold">เดินดูทุกห้องแบบ 3 มิติ <Icon name="arrow_forward" /></Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={`house-night-card transition-[opacity,translate] duration-500 ${inside || show < 0.8 ? "pointer-events-none translate-x-6 opacity-0" : ""}`} inert={inside}>
        <h2 className="text-[22px] font-bold lg:text-[28px]">เลือกชั้นที่อยากดู</h2>
        <p className="mt-0.5 text-[14px] text-white/75 lg:text-[15px]">{house.name}</p>
        <p className="house-night-tall mt-5 hidden items-baseline gap-3 lg:flex" aria-live="polite"><span className="text-[17px] text-white/75">ชั้น</span><span className="font-display text-[44px] font-semibold leading-none text-[#ffdc93] lg:text-[72px]">{floor + 1}</span></p>
        <dl className="mt-3 space-y-1 border-t border-white/20 pt-3 text-[15px] lg:mt-5 lg:space-y-2.5 lg:pt-5 lg:text-[16px]">
          {[["พื้นที่", info.area], ["ห้อง", info.rooms], ["มีอะไรบ้าง", info.names], ["ค่าก่อสร้างทั้งหลัง", house.build], ["ราคาชุดแบบ", house.price]].map(([k, v], i) => (
            <div key={k} className={`justify-between gap-6 ${i === 2 || i === 3 ? "house-night-tall hidden lg:flex" : "flex"}`}><dt className="shrink-0 text-white/75">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
          ))}
        </dl>
        {floors.length > 1 && (
          <label className="mt-3 block lg:mt-5">
            <span className="sr-only">เลือกชั้น</span>
            <input type="range" min={1} max={floors.length} value={floor + 1} onChange={(e) => setFloor(Number(e.target.value) - 1)} aria-valuetext={`ชั้น ${floor + 1}`} className="h-6 w-full accent-[#ffcf6e]" />
            <span className="flex justify-between text-[14px] text-white/75"><span>ชั้น 1</span><span className="hidden lg:inline">ชี้ที่บ้านหรือเลื่อนเพื่อเลือก</span><span>ชั้น {floors.length}</span></span>
          </label>
        )}
        <button type="button" onClick={enter} className="house-night-btn house-night-gold mt-3 w-full justify-between lg:mt-5">เข้าไปดูชั้น {floor + 1} <Icon name="arrow_forward" /></button>
      </div>
    </div>
  );
}
