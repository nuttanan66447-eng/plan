import Image from "next/image";
import Link from "next/link";
import { baht, num, STYLE_TH } from "@/lib/format";
import type { Plan } from "@/lib/types";
import { CompareToggle } from "./CompareControls";
import { ThaiTitle } from "./ThaiTitle";

export function PlanCard({ plan, priority = false }: { plan: Plan; priority?: boolean }) {
  return (
    <article className="card card-hover group relative flex flex-col">
      <div className="relative aspect-[4/3] overflow-hidden bg-wash-2">
        <Image
          src={plan.image}
          alt=""
          fill
          priority={priority}
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 420px"
          className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
        />
        <CompareToggle code={plan.code} area={plan.area_sqm} className="absolute right-3 top-3 z-10" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-[14px] text-muted">{STYLE_TH[plan.style]} • {plan.code}</p>
        <h3 className="mt-1 text-[19px] font-bold leading-snug">
          {/* the whole card is the link; the compare button sits above it */}
          <Link href={`/plans/${plan.code}`} className="after:absolute after:inset-0"><ThaiTitle>{plan.name_th}</ThaiTitle></Link>
        </h3>
        <p className="mt-2 text-[15px] text-ink-3">{plan.bedrooms} นอน • {plan.bathrooms} น้ำ • {plan.storeys} ชั้น • {num(plan.area_sqm)} ตร.ม.</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <p className="text-[14px] leading-snug text-muted">ค่าก่อสร้างประมาณ<b className="block text-[16px] text-ink">{num(plan.build_cost_min, 1)}-{num(plan.build_cost_max, 1)} ล้าน</b></p>
          <p className="text-right text-[14px] leading-snug text-muted">ราคาชุดแบบ<b className="block font-display text-[24px] leading-tight text-bronze-dark">{baht(plan.price)}</b></p>
        </div>
      </div>
    </article>
  );
}
