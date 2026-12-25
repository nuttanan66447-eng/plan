import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PlanCard } from "@/components/PlanCard";
import { QuickEstimator } from "@/components/QuickEstimator";
import { SectionHeading } from "@/components/SectionHeading";
import { ThaiTitle } from "@/components/ThaiTitle";
import { featuredPlans, getPlan, planStats } from "@/lib/data";
import { baht, num, PLAN_STYLES } from "@/lib/format";
import { DESIGN_PACKAGES } from "@/lib/pricing";
import { SITE } from "@/lib/site";
import type { Plan } from "@/lib/types";

export const revalidate = 300;

const REASONS = [
  ["ตรวจจุดชนก่อนสร้าง", "ดูตำแหน่งคาน ท่อ และสายไฟในโมเดลก่อน ลดการทุบแก้หน้างาน"],
  ["BOQ แยกค่าวัสดุและค่าแรง", "ใช้เทียบใบเสนอราคาของผู้รับเหมาได้ทันที"],
  ["วางผังตามทิศแดดและลม", "บ้านเย็นขึ้น ลดภาระเครื่องปรับอากาศ"],
  ["แก้แบบให้ฟรีถ้ายื่นไม่ผ่าน", "ปรับแก้และยื่น อบต. หรือเทศบาลใหม่ให้โดยไม่มีค่าใช้จ่าย"],
];

const STEPS = [
  ["เลือกแบบและเดินชม 3 มิติ", "หมุนดูรอบบ้าน เปิดแปลนทีละชั้น และเข้าไปดูในแต่ละห้องก่อนตัดสินใจ"],
  ["ส่งโฉนดเพื่อปรับผัง", "สถาปนิกวางบ้านให้เข้ากับที่ดิน ทิศแดด ลม และระยะร่นตามกฎหมายท้องถิ่น"],
  ["รับเล่มแบบและ BOQ ถึงบ้าน", "พิมพ์เขียว A3 จำนวน 5 ชุด พร้อมลายเซ็นสถาปนิกและวิศวกร ส่งภายใน 3-5 วันทำการ"],
];

const designFrom = Math.min(...DESIGN_PACKAGES.map((p) => p.perSqm));
const SERVICES = [
  { href: "/custom-design", img: "/images/nordic-single.jpg", title: "ออกแบบบ้านใหม่", body: "เริ่มจากที่ดิน งบ และชีวิตประจำวันของคุณ", price: `แพ็กเกจเริ่มต้น ${num(designFrom)} บาท/ตร.ม.` },
  { href: "/turnkey", img: "/images/engineers-site.jpg", title: "รับเหมาสร้างบ้าน", body: "วิศวกรคุมงานเอง จ่ายเป็นงวดตามงานที่เสร็จจริง", price: "เริ่มต้น 13,500 บาท/ตร.ม." },
  { href: "/turnkey#pricing", img: "/images/inspector.jpg", title: "ตรวจบ้านก่อนรับโอน", body: "ตรวจ 2 รอบด้วยเครื่องมือวิศวกรรม พร้อมรายงาน", price: "เริ่มต้น 4,500 บาท" },
];

/** The house in the opening photo, as a card on the photo's edge. */
function HeroPlan({ plan }: { plan: Plan }) {
  return (
    <Link href={`/plans/${plan.code}`} className="group flex items-center justify-between gap-4 bg-white px-5 py-3.5 transition-colors hover:bg-ink hover:text-white md:px-8 lg:absolute lg:bottom-10 lg:left-0 lg:w-[460px] lg:-translate-x-14 lg:p-6 lg:shadow-[0_24px_60px_-24px_rgba(30,35,42,.5)]">
      <span className="min-w-0">
        <b className="block text-[17px] leading-snug lg:text-[20px]"><ThaiTitle>{plan.name_th}</ThaiTitle></b>
        <span className="mt-1 block text-[15px] text-muted group-hover:text-white/75">{num(plan.area_sqm)} ตร.ม. • {plan.bedrooms} นอน • {plan.bathrooms} น้ำ</span>
        <span className="mt-3 hidden items-center gap-2 text-[15px] font-semibold lg:flex"><Icon name="view_in_ar" className="text-bronze" /> เดินชม 3 มิติ <Icon name="arrow_forward" className="transition-transform group-hover:translate-x-1" /></span>
      </span>
      <span className="shrink-0 text-right text-[14px] text-muted group-hover:text-white/75">ราคาชุดแบบ<b className="block font-display text-[23px] leading-tight text-bronze-dark lg:text-[26px] group-hover:text-bronze-light">{baht(plan.price)}</b></span>
    </Link>
  );
}

export default async function Home() {
  const [plans, stats, hero] = await Promise.all([featuredPlans(4), planStats(), getPlan("AP-MODERN-04")]);
  const show = hero ?? plans[0];
  const picks = plans.filter((p) => p.code !== show?.code).slice(0, 3);

  return (
    <>
      <section className="bg-wash">
        <div className="flex flex-col-reverse lg:grid lg:min-h-[min(calc(100svh-var(--header)),800px)] lg:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]">
          <div className="flex flex-col justify-center px-5 pb-10 pt-7 md:px-8 lg:py-12 lg:pl-[max(3rem,calc((100vw-1360px)/2+3rem))] lg:pr-20">
            <h1 className="text-[34px] font-bold leading-[1.25] tracking-tight sm:text-[46px] lg:text-[clamp(38px,3.3vw,60px)]">
              <span className="block">แบบบ้านโมเดิร์น</span>
              <span className="block whitespace-nowrap text-bronze-dark">พร้อมยื่นขออนุญาต</span>
            </h1>
            <p className="mt-3 max-w-[440px] text-[17px] leading-7 lg:mt-5 lg:leading-8 text-muted lg:text-[18px]">
              ครบทั้งแบบสถาปัตย์ โครงสร้าง ไฟฟ้า ประปา และเล่ม BOQ เดินชมบ้าน 3 มิติได้ทุกห้องก่อนตัดสินใจ
            </p>
            <div className="mt-5 flex flex-wrap gap-3 lg:mt-7">
              <Link href="/plans" className="btn btn-primary">ดูแบบบ้านทั้งหมด <Icon name="arrow_forward" /></Link>
              <Link href="/custom-design" className="btn btn-outline">ออกแบบบ้านใหม่</Link>
            </div>
            <dl className="mt-10 grid max-w-[460px] grid-cols-3 gap-4 border-t border-line-strong pt-5">
              {[["48+", "บ้านที่สร้างจริง"], [String(stats.total), "แบบพร้อมสั่งซื้อ"], ["3-5 วัน", "ส่งเล่มถึงบ้าน"]].map(([v, l]) => (
                <div key={l} className="flex flex-col">
                  <dt className="order-2 text-[14px] text-muted">{l}</dt>
                  <dd className="whitespace-nowrap font-display text-[26px] font-bold leading-tight lg:text-[30px]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {show && (
            <div className="relative">
              <div className="relative aspect-[3/2] overflow-hidden bg-wash-3 sm:aspect-[16/9] lg:absolute lg:inset-0 lg:aspect-auto">
                <Image src={show.image} alt={show.name_th} fill priority sizes="(max-width: 1024px) 100vw, 54vw" className="hero-photo object-cover object-[52%_50%]" />
              </div>
              <HeroPlan plan={show} />
            </div>
          )}
        </div>
      </section>

      <section className="py-14 md:py-20">
        <div className="shell">
          <SectionHeading title="แบบบ้านแนะนำ" desc="ทุกแบบเดินชม 3 มิติได้ และปรับผังให้เข้ากับที่ดินของคุณ" aside={<Link href="/plans" className="btn btn-outline btn-sm shrink-0 self-start md:self-end">ดูครบทั้ง {stats.total} แบบ</Link>} />
          <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {picks.map((p) => <PlanCard key={p.id} plan={p} />)}
          </div>
          <nav aria-label="เลือกตามสไตล์" className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[16px]">
            <span className="text-muted">เลือกตามสไตล์</span>
            {PLAN_STYLES.filter((s) => stats.byStyle[s.key]).map((s) => (
              <Link key={s.key} href={`/plans?style=${s.key}`} className="py-1 font-semibold underline decoration-bronze decoration-2 underline-offset-[6px] hover:text-bronze-dark">{s.th}</Link>
            ))}
            <Link href="/plans?features=narrow" className="py-1 font-semibold underline decoration-bronze decoration-2 underline-offset-[6px] hover:text-bronze-dark">ที่ดินหน้าแคบ</Link>
          </nav>
        </div>
      </section>

      <section className="bg-white">
        <div className="grid lg:grid-cols-[minmax(0,54fr)_minmax(0,46fr)]">
          <div className="relative aspect-[4/3] sm:aspect-[16/9] lg:aspect-auto lg:min-h-[680px]">
            <Image src="/images/section-cutaway.jpg" alt="ภาพตัดบ้านสองชั้น เห็นห้องและโครงสร้างภายใน" fill sizes="(max-width: 1024px) 100vw, 54vw" className="object-cover" />
          </div>
          <div className="flex flex-col justify-center px-5 py-12 md:px-8 lg:py-16 lg:pl-20 lg:pr-[max(3rem,calc((100vw-1360px)/2+3rem))]">
            <h2 className="text-[28px] font-bold leading-[1.3] md:text-[36px]">แบบละเอียด <span className="inline-block">คุมงบก่อสร้างได้</span></h2>
            <dl className="mt-6 divide-y divide-hairline border-y border-hairline">
              {REASONS.map(([t, d]) => (
                <div key={t} className="py-4"><dt className="text-[18px] font-bold">{t}</dt><dd className="mt-0.5 text-[16px] text-muted">{d}</dd></div>
              ))}
            </dl>
            <Link href="/boq" className="btn btn-outline mt-7 self-start">ดูตัวอย่าง BOQ</Link>
          </div>
        </div>
      </section>

      <section className="bg-ink py-14 text-white md:py-20">
        <div className="shell">
          <SectionHeading dark title="สั่งแบบบ้านใน 3 ขั้นตอน" />
          <ol className="mt-8 grid gap-8 md:mt-10 md:grid-cols-3 md:gap-10">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-5 border-t border-white/25 pt-6 md:block">
                <span className="w-8 shrink-0 font-display text-[44px] font-bold leading-none text-bronze-light md:text-[56px]">{i + 1}</span>
                <div className="md:mt-5"><h3 className="text-[20px] font-bold">{t}</h3><p className="mt-2 text-[16px] text-white/75">{d}</p></div>
              </li>
            ))}
          </ol>
          <p className="mt-10 flex items-start gap-2.5 text-[16px] text-white/75"><Icon name="verified" className="mt-1 text-bronze-light" /> ควบคุมงานโดยวิศวกรโยธา {SITE.engineer} ({SITE.license})</p>
        </div>
      </section>

      <section className="py-14 md:py-20">
        <div className="shell">
          <SectionHeading title="ให้เราดูแลตั้งแต่แบบจนสร้างเสร็จ" desc="ทีมสถาปนิกและวิศวกรในร้อยเอ็ดและจังหวัดใกล้เคียง" />
          <div className="mt-8 grid gap-8 md:grid-cols-3 md:gap-6">
            {SERVICES.map((s) => (
              <Link key={s.title} href={s.href} className="group block">
                <div className="relative aspect-[3/2] overflow-hidden bg-wash-2"><Image src={s.img} alt="" fill sizes="(max-width: 768px) 100vw, 420px" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" /></div>
                <h3 className="mt-4 flex items-center gap-2 text-[21px] font-bold group-hover:text-bronze-dark">{s.title} <Icon name="arrow_forward" className="transition-transform group-hover:translate-x-1" /></h3>
                <p className="mt-1 text-[16px] text-muted">{s.body}</p>
                <p className="mt-2 text-[16px] font-semibold">{s.price}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-hairline bg-wash py-14 md:py-20">
        <div className="shell grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-[27px] font-bold leading-[1.3] md:text-[36px]"><span className="inline-block whitespace-nowrap">อยากออกแบบใหม่ทั้งหลัง</span> <span className="inline-block">ลองคิดราคาก่อนได้</span></h2>
            <p className="mt-4 max-w-[48ch] text-[17px] text-muted">ใส่ประเภทและขนาดบ้าน ราคาค่าเขียนแบบจะขึ้นทันที ใช้เวลาออกแบบ 30-45 วัน รวมแก้ไขแบบ 3 ครั้ง</p>
            <Link href="/custom-design" className="btn btn-outline mt-6">ดูแพ็กเกจออกแบบ</Link>
          </div>
          <QuickEstimator />
        </div>
      </section>
    </>
  );
}
