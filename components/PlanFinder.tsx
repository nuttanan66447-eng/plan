"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlanIndex } from "@/lib/data";
import { BUDGET_RANGE } from "@/lib/format";
import { Icon } from "./Icon";

/** Three quick questions that lead to the matching plans, with the number of matches shown before clicking. */
export function PlanFinder({ plans }: { plans: PlanIndex[] }) {
  const [storeys, setStoreys] = useState<number | null>(null);
  const [beds, setBeds] = useState<number | null>(null);
  const [budget, setBudget] = useState<keyof typeof BUDGET_RANGE | null>(null);

  const match = plans.filter((p) =>
    (!storeys || Math.min(p.storeys, 3) === storeys) &&
    (!beds || (beds === 5 ? p.bedrooms >= 5 : p.bedrooms === beds)) &&
    (!budget || (p.build_cost_min >= BUDGET_RANGE[budget].min && p.build_cost_min < BUDGET_RANGE[budget].max)));
  const query = new URLSearchParams();
  if (storeys) query.set("storeys", String(storeys));
  if (beds) query.set("beds", String(beds));
  if (budget) query.set("budget", budget);

  const group = <T extends string | number>(label: string, value: T | null, set: (v: T | null) => void, options: [T, string][]) => (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[15px] font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => set(value === v ? null : v)}
            className={`h-11 min-w-12 border px-3.5 text-[15px] font-semibold transition-colors ${value === v ? "border-ink bg-ink text-white" : "border-line-strong bg-white hover:border-ink"}`}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
  const usedStoreys = [...new Set(plans.map((p) => Math.min(p.storeys, 3)))].sort();

  return (
    <div className="card grid gap-x-10 gap-y-6 p-5 md:p-7 xl:grid-cols-[auto_auto_1fr_auto] xl:items-end">
      {group("บ้านกี่ชั้น", storeys, setStoreys, usedStoreys.map((n) => [n, n === 3 ? "3 ชั้นขึ้นไป" : `${n} ชั้น`]))}
      {group("กี่ห้องนอน", beds, setBeds, [[2, "2"], [3, "3"], [4, "4"], [5, "5+"]])}
      {group("งบค่าก่อสร้าง", budget, setBudget, (Object.keys(BUDGET_RANGE) as (keyof typeof BUDGET_RANGE)[]).map((k) => [k, BUDGET_RANGE[k].label]))}
      <div aria-live="polite">
        {match.length ? (
          <Link href={`/plans${query.size ? `?${query}` : ""}`} className="btn btn-bronze h-12 w-full whitespace-nowrap xl:w-auto">ดู {match.length} แบบที่ตรง <Icon name="arrow_forward" /></Link>
        ) : (
          <Link href="/custom-design" className="btn btn-outline h-12 w-full whitespace-nowrap xl:w-auto">ยังไม่มีแบบที่ตรง ให้เราออกแบบให้</Link>
        )}
      </div>
    </div>
  );
}
