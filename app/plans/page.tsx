import type { Metadata } from "next";
import Link from "next/link";
import { ActiveFilters, CatalogFilters, CatalogToolbar, SortSelect } from "@/components/CatalogFilters";
import { Icon } from "@/components/Icon";
import { PlanCard } from "@/components/PlanCard";
import { listPlans, PAGE_SIZE, planStats, type PlanFilters } from "@/lib/data";
import type { PlanStyle } from "@/lib/types";
import { STYLE_KEYS } from "@/lib/format";

export const metadata: Metadata = {
  title: "คลังแบบบ้าน 3D BIM พร้อมยื่นขออนุญาต",
  description: "ค้นหาแบบบ้านมาตรฐานพร้อมยื่นขออนุญาต กรองตามจำนวนชั้น พื้นที่ใช้สอย ห้องนอน ขนาดที่ดิน และงบประมาณ พร้อมโมเดล 3D และ BOQ",
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const STYLES: PlanStyle[] = STYLE_KEYS;
const SORTS = ["popular", "price_asc", "price_desc", "area_asc", "area_desc", "newest"] as const;

export default async function PlansPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const params = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)])) as Record<string, string | undefined>;

  const filters: PlanFilters = {
    q: params.q?.slice(0, 60),
    storeys: params.storeys?.split(",").map(Number).filter((n) => n >= 1 && n <= 3),
    style: STYLES.includes(params.style as PlanStyle) ? (params.style as PlanStyle) : undefined,
    areaMax: Number(params.area) || undefined,
    beds: Number(params.beds) || undefined,
    land: (["s", "m", "l"] as const).find((x) => x === params.land),
    budget: (["compact", "popular", "luxury", "mansion"] as const).find((x) => x === params.budget),
    features: params.features?.split(",").filter((f) => ["tour360", "dollhouse", "universal", "pool", "narrow"].includes(f)),
    sort: SORTS.find((s) => s === params.sort),
    page: Math.max(1, Number(params.page) || 1),
  };

  const [{ plans, total }, stats] = await Promise.all([listPlans(filters), planStats()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page!, pages);
  const pageHref = (p: number) => {
    const n = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "page") as [string, string][]);
    if (p > 1) n.set("page", String(p));
    return `/plans${n.size ? `?${n}` : ""}`;
  };

  return (
    <>
      <section className="border-b border-hairline bg-wash">
        <div className="shell py-8">
          <h1 className="text-[32px] font-bold leading-tight md:text-[44px]">แบบบ้านพร้อมสร้าง</h1>
          <p className="mt-2 text-[17px] text-muted">ทุกแบบเดินชม 3 มิติได้ และมีเล่มยื่นขออนุญาตพร้อม BOQ ในชุด</p>
          <div className="mt-5"><CatalogToolbar params={params} total={stats.total} /></div>
        </div>
      </section>

      <section className="py-10">
        <div className="shell grid gap-6 lg:grid-cols-[270px_1fr]">
          <div className="lg:self-start">
            <CatalogFilters params={params} counts={stats.byStoreys} />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[18px] font-bold" aria-live="polite">{total} แบบ</p>
              <SortSelect params={params} />
            </div>
            <ActiveFilters params={params} />

            {plans.length ? (
              <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {plans.map((p, i) => <PlanCard key={p.id} plan={p} priority={i < 2} />)}
              </div>
            ) : (
              <div className="card mt-5 flex flex-col items-center gap-3 p-12 text-center">
                <Icon name="search_off" className="text-[40px] text-subtle" />
                <p className="text-[17px] font-bold">ไม่พบแบบบ้านที่ตรงกับเงื่อนไข</p>
                <p className="max-w-md text-[14.5px] text-muted">ลองปรับตัวกรอง หรือให้สถาปนิกออกแบบบ้านเฉพาะสำหรับที่ดินและงบประมาณของคุณ</p>
                <div className="mt-2 flex gap-2">
                  <Link href="/plans" className="btn btn-outline btn-sm">ล้างตัวกรอง</Link>
                  <Link href="/custom-design" className="btn btn-primary btn-sm">ออกแบบเฉพาะ</Link>
                </div>
              </div>
            )}

            {pages > 1 && <nav className="mt-8 flex flex-col items-center justify-between gap-4 md:flex-row" aria-label="แบ่งหน้า">
              <p className="text-[13px] text-muted">
                แสดงแบบบ้านที่ {total ? (page - 1) * PAGE_SIZE + 1 : 0} - {Math.min(page * PAGE_SIZE, total)} จากทั้งหมด {total} แบบ
              </p>
                <div className="flex">
                  <Link href={pageHref(page - 1)} aria-disabled={page === 1} className={`grid h-10 place-items-center border border-hairline bg-white px-3 text-[14px] ${page === 1 ? "pointer-events-none text-subtle" : "hover:border-ink"}`}>← ก่อนหน้า</Link>
                  {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                    <Link key={p} href={pageHref(p)} aria-current={p === page ? "page" : undefined}
                      className={`-ml-px grid h-10 w-10 place-items-center border text-[14px] ${p === page ? "border-ink bg-ink font-bold text-white" : "border-hairline bg-white hover:border-ink"}`}>{p}</Link>
                  ))}
                  <Link href={pageHref(page + 1)} aria-disabled={page === pages} className={`-ml-px grid h-10 place-items-center border border-hairline bg-white px-3 text-[14px] ${page === pages ? "pointer-events-none text-subtle" : "hover:border-ink"}`}>ถัดไป →</Link>
                </div>
            </nav>}

            <div className="mt-10 flex flex-col items-start justify-between gap-4 bg-ink p-6 text-white md:flex-row md:items-center md:p-8">
              <p><b className="block text-[20px]">ชอบแบบไหน แต่อยากปรับให้พอดีที่ดิน</b><span className="text-[16px] text-white/75">ย่อ ขยาย หรือกลับด้านผังได้ ปรึกษาสถาปนิกฟรี 30 นาที</span></p>
              <Link href="/custom-design#booking" className="btn btn-bronze shrink-0">นัดปรึกษาฟรี</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
