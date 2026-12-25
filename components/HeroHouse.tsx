"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Plan } from "@/lib/types";
import { Icon } from "./Icon";

const Model3D = dynamic(() => import("./Model3D"), { ssr: false });

/**
 * Walk-through house on the home page. The photo is shown first; the 3D scene loads once the page has
 * settled on larger screens, and on request on phones (it is a heavier download).
 */
export function HeroHouse({ plan }: { plan: Plan }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (net?.saveData || !window.matchMedia("(min-width: 1024px)").matches) return;
    const t = window.setTimeout(() => setLive(true), 1500);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="relative aspect-[3/4] overflow-hidden bg-wash-2 sm:aspect-[4/3]">
      <Image src={plan.image} alt={plan.name_en} fill priority sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
      {live ? <Model3D plan={plan} wheelZoom={false} /> : (
        <button type="button" onClick={() => setLive(true)} className="group absolute inset-0 grid place-items-center bg-ink/20 lg:bg-transparent">
          <span className="flex items-center gap-2 bg-bronze px-5 py-3.5 text-[15px] font-bold text-ink shadow-[4px_4px_0_0_rgba(30,35,42,.45)] group-hover:bg-ink group-hover:text-white">
            <Icon name="view_in_ar" /> เดินชมบ้านหลังนี้แบบ 3 มิติ
          </span>
        </button>
      )}
    </div>
  );
}
