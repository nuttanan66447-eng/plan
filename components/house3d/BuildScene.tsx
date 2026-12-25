"use client";

import { useEffect, useMemo, useRef } from "react";
import { houseLayout } from "@/lib/house-layout";
import type { Plan } from "@/lib/types";
import { HouseEngine } from "./engine";

const nothing = () => {};

/** The house going up, as a picture only: the page moves it with `setBuild`, visitors just scroll past. */
export default function BuildScene({ plan, onReady, onFail }: { plan: Plan; onReady: (engine: HouseEngine | null) => void; onFail: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => houseLayout(plan), [plan]);

  useEffect(() => {
    if (!mount.current) return;
    let engine: HouseEngine;
    try {
      engine = new HouseEngine(mount.current, plan, layout, { onPick: nothing, onHover: nothing, onTouch: nothing, onFrame: nothing }, { story: true });
    } catch (err) {
      console.error("3D view unavailable", err);
      onFail();
      return;
    }
    onReady(engine);
    return () => {
      onReady(null);
      engine.dispose();
    };
  }, [plan, layout, onReady, onFail]);

  return <div ref={mount} className="pointer-events-none absolute inset-0" role="img" aria-label={`ภาพ 3 มิติการสร้างบ้านแบบ ${plan.code}`} />;
}
