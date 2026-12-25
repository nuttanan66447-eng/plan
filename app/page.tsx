import Image from "next/image";
import Link from "next/link";
import { BuildStory } from "@/components/BuildStory";
import { Hook } from "@/components/CraneOpening";
import { Icon } from "@/components/Icon";
import { PlanCard } from "@/components/PlanCard";
import { PlanFinder } from "@/components/PlanFinder";
import { QuickEstimator } from "@/components/QuickEstimator";
import { SectionHeading } from "@/components/SectionHeading";
import { featuredPlans, getPlan, planIndex, type PlanIndex } from "@/lib/data";
import { baht, num, PLAN_STYLES } from "@/lib/format";
import { DESIGN_PACKAGES } from "@/lib/pricing";
import { houseLayout, roomCount } from "@/lib/house-layout";
import { floorPhoto } from "@/lib/photo-floors";
import type { NightHouse } from "@/components/HouseNight";
import type { Plan, PlanStyle } from "@/lib/types";

export const revalidate = 300;

const IN_THE_BOX = [
  ["เล่มพิมพ์เขียว A3 จำนวน 5 ชุด", "งานสถาปัตย์ โครงสร้าง ไฟฟ้า และสุขาภิบาล พร้อมยื่นขออนุญาต"],
  ["รายการคำนวณโครงสร้าง", "วิศวกรลงนามรับรอง รวมในราคาแล้ว"],
  ["เล่ม BOQ", "ปริมาณวัสดุและค่าแรงทุกหมวด ใช้เทียบราคาผู้รับเหมาได้ทันที"],
  ["แก้แบบให้ฟรีถ้ายื่นไม่ผ่าน", "ปรับแก้และยื่นใหม่ให้โดยไม่มีค่าใช้จ่ายเพิ่ม"],
];

const STEPS = [
  ["เลือกแบบและเดินชม", "หมุนดูรอบบ้าน เปิดแปลนทีละชั้น แล้วเข้าไปดูในแต่ละห้อง"],
  ["ส่งโฉนดให้เราปรับผัง", "สถาปนิกวางบ้านให้เข้ากับที่ดิน ทิศแดด ลม และระยะร่น"],
  ["รับเล่มแบบถึงบ้าน", "จัดส่งทั่วประเทศภายใน 3-5 วันทำการ ใช้ยื่นขออนุญาตได้เลย"],
];

const designFrom = Math.min(...DESIGN_PACKAGES.map((p) => p.perSqm));
const SERVICES = [
  { href: "/custom-design", img: "/images/section-cutaway.jpg", title: "ออกแบบบ้านใหม่", body: "เริ่มจากที่ดิน งบ และชีวิตประจำวันของคุณ", price: `เริ่มต้น ${num(designFrom)} บาท/ตร.ม.` },
  { href: "/turnkey", img: "/images/engineers-site.jpg", title: "รับเหมาสร้างบ้าน", body: "วิศวกรคุมงานเอง จ่ายเป็นงวดตามงานที่เสร็จจริง", price: "เริ่มต้น 13,500 บาท/ตร.ม." },
  { href: "/turnkey#pricing", img: "/images/inspector.jpg", title: "ตรวจบ้านก่อนรับโอน", body: "ตรวจ 2 รอบด้วยเครื่องมือวิศวกรรม พร้อมรายงาน", price: "เริ่มต้น 4,500 บาท" },
];

/** One photo per style, avoiding repeats where a style has another plan to show. */
function styleTiles(plans: PlanIndex[]) {
  const by = PLAN_STYLES.map((s) => ({ ...s, plans: plans.filter((p) => p.style === s.key) })).filter((s) => s.plans.length);
  const used = new Set<string>();
  const image = new Map<PlanStyle, string>();
  for (const s of [...by].sort((a, b) => new Set(a.plans.map((p) => p.image)).size - new Set(b.plans.map((p) => p.image)).size)) {
    const pick = s.plans.find((p) => !used.has(p.image)) ?? s.plans[0];
    used.add(pick.image);
    image.set(s.key, pick.image);
  }
  return by.map((s) => ({ key: s.key, th: s.th, count: s.plans.length, image: image.get(s.key)! }));
}

/** What the dusk scene at the end of the opening says about each storey, when the plan's photo has its storeys marked. */
function nightHouse(plan: Plan): NightHouse | null {
  const photo = floorPhoto(plan.image);
  const layout = houseLayout(plan);
  if (!photo || photo.floors.length !== layout.floors.length) return null;
  return {
    code: plan.code, name: plan.name_th, image: plan.image, photo, price: baht(plan.price),
    build: `${num(plan.build_cost_min, 1)}-${num(plan.build_cost_max, 1)} ล้าน`,
    floors: layout.floors.map((f) => ({
      area: `${num(f.area)} ตร.ม.`,
      rooms: roomCount(f),
      names: [...new Set(f.rooms.filter((r) => ["living", "kitchen", "dining", "family", "master", "wic", "carport", "balcony"].includes(r.kind)).map((r) => r.th))].slice(0, 3).join(", "),
    })),
  };
}

export default async function Home() {
  const [plans, index, hero] = await Promise.all([featuredPlans(3), planIndex(), getPlan("AP-MODERN-04")]);
  const show = hero ?? plans[0];
  const styles = styleTiles(index);
  const cheapest = index.length ? baht(Math.min(...index.map((p) => p.price))) : "";

  return (
    <>
      {show ? <BuildStory plan={show} total={index.length} minPrice={cheapest} night={nightHouse(show)} /> : (
        <section className="bg-wash py-16"><div className="shell"><h1 className="text-[34px] font-bold md:text-[52px]">เห็นบ้านทั้งหลัง ก่อนลงเสาเข็มต้นแรก</h1></div></section>
      )}

      <section id="find" className="bg-ink py-12 md:py-16">
        <div className="shell">
          <SectionHeading dark title="อยากได้บ้านแบบไหน" desc="ตอบเท่าที่รู้ก็ได้ แล้วดูแบบที่ตรงกับคุณ" />
          <div className="mt-6"><PlanFinder plans={index} /></div>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {styles.map((s) => (
              <li key={s.key}>
                <Link href={`/plans?style=${s.key}`} className="group relative block aspect-[4/3] overflow-hidden bg-ink-2 xl:aspect-[4/5]">
                  <Image src={s.image} alt="" fill sizes="(max-width: 640px) 50vw, 230px" className="object-cover transition-transform duration-700 group-hover:scale-[1.06]" />
                  <span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent" />
                  <span className="absolute inset-x-4 bottom-3 text-white"><b className="block text-[18px] leading-tight">{s.th}</b><span className="text-[14px] text-white/80">{s.count} แบบ</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="py-14 md:py-20">
        <div className="shell">
          <SectionHeading title="แบบที่คนเลือกมากที่สุด" aside={<Link href="/plans" className="btn btn-outline btn-sm self-start">ดูครบทั้ง {index.length} แบบ</Link>} />
          <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => <PlanCard key={p.id} plan={p} />)}
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="grid lg:grid-cols-2">
          <div className="relative min-h-[260px] sm:min-h-[380px] lg:min-h-[640px]">
            <Image src="/images/section-cutaway.jpg" alt="ภาพตัดบ้านสองชั้น เห็นห้องและโครงสร้างภายใน" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
          </div>
          <div className="flex items-center px-5 py-12 md:px-12 lg:py-16 xl:px-20">
            <div className="max-w-[560px]">
              <h2 className="text-[28px] font-bold leading-[1.3] md:text-[36px]">จ่ายครั้งเดียว <span className="inline-block">ได้ครบทุกเล่มที่ต้องใช้สร้างบ้าน</span></h2>
              <dl className="mt-6 divide-y divide-hairline border-y border-hairline">
                {IN_THE_BOX.map(([t, d]) => (
                  <div key={t} className="py-4"><dt className="text-[18px] font-bold">{t}</dt><dd className="text-[16px] text-muted">{d}</dd></div>
                ))}
              </dl>
              <Link href="/boq" className="btn btn-outline mt-7">ดูตัวอย่าง BOQ</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 md:py-20">
        <div className="shell">
          <SectionHeading title="สั่งแบบบ้านใน 3 ขั้นตอน" />
          <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-5 md:block">
                <span className="font-display text-[44px] font-bold leading-none text-bronze md:text-[64px]">{i + 1}</span>
                <div className="md:mt-4"><h3 className="text-[20px] font-bold">{t}</h3><p className="mt-1 text-[16px] text-muted">{d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-hairline bg-white py-14 md:py-20">
        <div className="shell">
          <SectionHeading title="ให้เราทำให้ตั้งแต่ต้นจนจบ" desc="ทีมสถาปนิกและวิศวกรในร้อยเอ็ดและจังหวัดใกล้เคียง" />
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

      <section className="py-14 md:py-20">
        <div className="shell grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-[28px] font-bold leading-[1.3] md:text-[36px]">อยากออกแบบใหม่ทั้งหลัง <span className="inline-block">ลองคิดราคาก่อนได้</span></h2>
            <p className="mt-4 max-w-[52ch] text-[17px] text-muted">ใส่ประเภทและขนาดบ้าน ราคาค่าเขียนแบบจะขึ้นทันที ถ้าสนใจฝากเบอร์ไว้ สถาปนิกจะโทรกลับไปคุยรายละเอียด</p>
            <Link href="/custom-design" className="btn btn-outline mt-6">ดูแพ็กเกจออกแบบ</Link>
          </div>
          <QuickEstimator />
        </div>
      </section>

      <section className="overflow-hidden bg-bronze">
        <div className="shell flex flex-col-reverse items-center gap-10 pb-14 md:flex-row md:justify-between md:pb-0">
          <div className="text-center md:py-20 md:text-left">
            <h2 className="text-[36px] font-bold leading-[1.2] md:text-[56px]">มีที่ดินแล้ว<br />ให้เราช่วยยกบ้านขึ้น</h2>
            <p className="mt-4 text-[17px] md:text-[19px]">เล่าขนาดที่ดินและงบให้ฟัง สถาปนิกจะโทรกลับไปคุย ไม่มีค่าใช้จ่าย</p>
          </div>
          <div className="crane-sign flex w-[250px] shrink-0 flex-col items-center md:mr-[6vw] md:w-[290px]">
            <span className="h-16 w-2.5 border-x-2 border-ink md:h-36" aria-hidden="true" />
            <Hook className="w-full" body="#fff" />
            <Link href="/custom-design#booking" className="btn w-full bg-ink !min-h-[72px] !text-[20px] text-white hover:bg-white hover:text-ink">นัดปรึกษาฟรี <Icon name="arrow_forward" /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
