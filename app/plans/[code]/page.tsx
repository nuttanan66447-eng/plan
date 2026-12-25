import { ThaiTitle } from "@/components/ThaiTitle";
import type { Plan } from "@/lib/types";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompareToggle } from "@/components/CompareControls";
import { FloorPlan } from "@/components/FloorPlan";
import { Icon } from "@/components/Icon";
import { Field, LeadForm } from "@/components/LeadForm";
import { OrderForm } from "@/components/OrderForm";
import { PlanOrderBar } from "@/components/PlanOrderBar";
import { PlanForms } from "@/components/PlanForms";
import { Panorama } from "@/components/Panorama";
import { PlanCard } from "@/components/PlanCard";
import { PlanViewer } from "@/components/PlanViewer";
import { Tabs } from "@/components/Tabs";
import { RatingSummary, ReviewCards } from "@/components/ReviewList";
import { ReviewForm } from "@/components/ReviewForm";
import { allPlanCodes, getPlan, listPlans, listReviews, projectsForPlan } from "@/lib/data";
import { baht, FEATURE_LABEL, num, STYLE_TH } from "@/lib/format";

export const revalidate = 300;

export async function generateStaticParams() {
  return (await allPlanCodes()).map((p) => ({ code: p.code }));
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const plan = await getPlan((await params).code);
  if (!plan) return { title: "ไม่พบแบบบ้าน" };
  return {
    title: `${plan.code} ${plan.name_en} — ${plan.name_th}`,
    description: `${plan.name_th} ${plan.area_sqm} ตร.ม. ${plan.bedrooms} ห้องนอน ${plan.bathrooms} ห้องน้ำ ${plan.storeys} ชั้น ราคาชุดแบบ ${baht(plan.price)} พร้อม BOQ และไฟล์ 3D BIM`,
    openGraph: { images: [plan.image] },
  };
}

const DELIVERABLES = [
  ["print", "เล่มพิมพ์เขียวแบบก่อสร้าง A3 จำนวน 5 ชุด", "ครบงานสถาปัตย์ โครงสร้าง ระบบไฟฟ้า ประปา สุขาภิบาล พร้อมยื่นขออนุญาต"],
  ["assignment_turned_in", "เล่มรายการคำนวณโครงสร้างวิศวกร", "พร้อมเอกสารลงนามรับรองจากวุฒิวิศวกร (วศ.) และสามัญสถาปนิก (สถ.)"],
  ["table_view", "เอกสารรายการถอดแบบวัสดุและค่าแรง (BOQ)", "ไฟล์ Excel และ PDF ปรับใช้ประมูลงานผู้รับเหมาและยื่นกู้ธนาคารได้ 100%"],
  ["deployed_code", "ไฟล์ดิจิทัล BIM, SketchUp (.skp) และ AutoCAD (.dwg)", "เมื่อเลือกแพ็กเกจไฟล์ดิจิทัล ดาวน์โหลดได้ที่หน้า “ติดตามคำสั่งซื้อ” หลังชำระเงิน พร้อมไฟล์ 3D Render"],
];

interface Tile { img: string | null; label: string; floor?: number; contain?: boolean }

/** Exterior, section, every floor plan (drawn from the plan's data when none was uploaded), then the admin's extra sheets. */
function previewTiles(plan: Plan): Tile[] {
  const tiles: Tile[] = [
    { img: plan.gallery.find((g) => g !== plan.panorama && g !== plan.section_image) ?? plan.image, label: "ภายนอก" },
    ...(plan.section_image ? [{ img: plan.section_image, label: "ภาพตัด" }] : []),
    ...Array.from({ length: plan.storeys }, (_, f) => {
      const img = plan.floorplan_images?.[f] || null;
      return { img, label: `แปลนชั้น ${f + 1}${img ? "" : " (จำลอง)"}`, floor: f, contain: true };
    }),
    ...(plan.sheet_images ?? []).map((s) => ({ img: s.url, label: s.label, contain: true })),
  ];
  return tiles.slice(0, 12);
}

export default async function PlanPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const plan = await getPlan(decodeURIComponent(code));
  if (!plan) notFound();

  const [built, similar, reviews] = await Promise.all([projectsForPlan(plan.code), listPlans({ style: plan.style }), listReviews(plan.code)]);
  const others = similar.plans.filter((p) => p.code !== plan.code).slice(0, 3);
  const save = plan.price_original ? Math.round((1 - plan.price / plan.price_original) * 100) : 0;
  const pages = (plan.pages_arch ?? 0) + (plan.pages_struct ?? 0) + (plan.pages_mep ?? 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${plan.code} ${plan.name_en}`,
    description: plan.description,
    image: plan.image,
    sku: plan.code,
    brand: { "@type": "Brand", name: "NATBUILD" },
    offers: { "@type": "Offer", priceCurrency: "THB", price: plan.price, availability: "https://schema.org/InStock" },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="py-6 lg:py-8">
        <div className="shell">
          <nav aria-label="breadcrumb" className="text-[15px] text-muted">
            <Link href="/plans" className="inline-flex items-center gap-1 hover:text-ink"><Icon name="arrow_back" /> แบบบ้านทั้งหมด</Link>
          </nav>
          <h1 className="mt-3 text-[28px] font-bold leading-tight md:text-[40px]"><ThaiTitle>{plan.name_th}</ThaiTitle></h1>
          <p className="mt-1 text-[16px] text-muted md:text-[17px]">{plan.code} • สไตล์{STYLE_TH[plan.style]} • {num(plan.area_sqm)} ตร.ม. • {plan.bedrooms} นอน {plan.bathrooms} น้ำ</p>
        </div>
        <div className="shell mt-5 grid gap-6 lg:grid-cols-[1fr_380px] lg:grid-rows-[auto_1fr] lg:items-start">
          <div className="min-w-0"><PlanViewer plan={plan} /></div>

          <div className="min-w-0 max-lg:order-1">
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[22px] font-bold">ภาพและแปลน</h2>
              {plan.sample_pdf && (
                <a href={plan.sample_pdf} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[16px] font-semibold text-bronze-dark hover:underline">
                  <Icon name="picture_as_pdf" /> ดูตัวอย่างเล่มแบบ (PDF)
                </a>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {previewTiles(plan).map((t, i) => {
                const body = (
                  <>
                    <div className="relative aspect-[4/3] overflow-hidden bg-white">
                      {t.img ? <Image src={t.img} alt={t.label} fill sizes="(max-width: 768px) 50vw, 220px" className={t.contain ? "object-contain p-1" : "object-cover"} /> : <FloorPlan plan={plan} floor={t.floor ?? 0} />}
                    </div>
                    <p className="px-3 py-2.5 text-[15px] font-medium">{t.label}</p>
                  </>
                );
                return t.img
                  ? <a key={i} href={t.img} target="_blank" rel="noopener noreferrer" className="card card-hover block">{body}</a>
                  : <div key={i} className="card">{body}</div>;
              })}
            </div>

            <h2 className="mt-10 text-[22px] font-bold">สิ่งที่ได้ในชุดแบบ{pages > 0 && ` (${pages} แผ่น)`}</h2>
            <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {DELIVERABLES.map(([i, t, d]) => (
                <li key={t} className="flex gap-3"><Icon name={i} className="mt-0.5 shrink-0 text-[24px] text-bronze-dark" /><span><b className="block text-[16px] leading-snug">{t}</b><span className="mt-1 block text-[15px] leading-6 text-muted">{d}</span></span></li>
              ))}
            </ul>
          </div>

          <aside className="card p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-[calc(var(--header)+16px)]">
            <p className="text-[15px] text-muted">ราคาชุดแบบ รวมรายการคำนวณและ BOQ</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <p className="font-display text-[38px] font-extrabold leading-tight">{baht(plan.price)}</p>
              {plan.price_original && <p className="text-[15px]"><span className="text-subtle line-through">{baht(plan.price_original)}</span> <b className="text-bronze-dark">ลด {save}%</b></p>}
            </div>
            <div className="mt-4 grid gap-2">
              <a href="#order" className="btn btn-bronze">สั่งซื้อแบบนี้</a>
              <a href="#consult" className="btn btn-outline">ปรึกษาปรับแปลนฟรี 30 นาที</a>
            </div>
            <dl className="mt-5 divide-y divide-hairline border-t border-hairline">
              {[
                ["พื้นที่ใช้สอย", `${num(plan.area_sqm)} ตร.ม.`, plan.floor_areas.length > 1 ? plan.floor_areas.map((a, i) => `ชั้น ${i + 1} ${num(a)}`).join(" • ") : ""],
                ["ห้อง", `${plan.bedrooms} นอน ${plan.bathrooms} น้ำ`, plan.parking ? `จอดรถ ${plan.parking} คัน` : ""],
                ["ที่ดินขั้นต่ำ", plan.land_width ? `${plan.land_width} x ${plan.land_depth} ม.` : "-", plan.min_land_sqwa ? `${num(plan.min_land_sqwa)} ตร.ว. ขึ้นไป` : ""],
                ["ค่าก่อสร้างประมาณ", `${num(plan.build_cost_min, 1)}-${num(plan.build_cost_max, 1)} ล้าน`, ""],
              ].map(([l, v, s]) => (
                <div key={l} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-[15px] text-muted">{l}</dt><dd className="text-right text-[16px] font-bold">{v}{s && <span className="block text-[14px] font-normal text-muted">{s}</span>}</dd></div>
              ))}
            </dl>
            {plan.features.length > 0 && (
              <ul className="space-y-1.5 border-t border-hairline pt-3 text-[15px]">
                {plan.features.map((f) => <li key={f} className="flex items-center gap-2"><Icon name={FEATURE_LABEL[f]?.icon ?? "check"} className="text-[19px] text-bronze-dark" />{FEATURE_LABEL[f]?.label ?? f}</li>)}
              </ul>
            )}
            <div className="mt-4"><CompareToggle code={plan.code} area={plan.area_sqm} className="w-full" /></div>
          </aside>
        </div>
      </section>

      <section className="pb-10">
        <div className="shell">
          <div className="card p-6 md:p-8">
            <Tabs tabs={[
              { label: "โครงสร้างและงานระบบ", content: (
                <div className="grid gap-8 md:grid-cols-3">
                  {[["foundation", "งานฐานรากและเสาโครงสร้าง", "รองรับทั้งระบบเสาเข็มตอก คอนกรีตอัดแรง I-22 หรือเสาเข็มเจาะขนาด 0.35 ม. สำหรับพื้นที่ดินอ่อน คอนกรีตกำลังอัดทรงกระบอกไม่ต่ำกว่า 240 ksc เหล็กข้ออ้อยมาตรฐาน มอก. SD40"],
                    ["roofing", "โครงหลังคาและระบบกันความร้อน", "โครงสร้างเหล็กรูปพรรณกัลวาไนซ์ปลอดสนิม ชนิด High-Tensile เกรด G450 ออกแบบรองรับแรงลมปะทะสูงสุด 120 กม./ชม. พร้อมฟอยล์สะท้อนรังสีความร้อนและช่องระบายอากาศใต้สันหลังคา"],
                    ["bolt", "ระบบวิศวกรรมไฟฟ้า & สมาร์ทโฮม", "ระบบไฟ 1 เฟส หรือ 3 เฟส 30/100A รองรับการติดตั้ง EV Charger 22kW และท่อร้อยสายโซลาร์เซลล์ (Rooftop PV Ready) พร้อมระบบตู้คอนซูเมอร์แยกเบรกเกอร์กันดูด (RCBO) ทุกจุดเปียกชื้น"]].map(([i, t, d]) => (
                    <div key={t}><h3 className="flex items-center gap-2 text-[17px] font-bold"><Icon name={i} className="text-bronze-dark" />{t}</h3><p className="mt-2 text-[14.5px] text-muted">{d}</p></div>
                  ))}
                </div>) },
              { label: "ขั้นตอนขออนุญาต", content: (
                <ol className="grid gap-4 md:grid-cols-4">
                  {[["รับเล่มแบบครบชุด", "เล่มพิมพ์เขียว 5 ชุด + เอกสารวิศวกร-สถาปนิก"], ["เตรียมเอกสารบุคคล", "โฉนด สำเนาบัตรประชาชน ทะเบียนบ้าน"], ["ยื่นเรื่องที่ อบต./เทศบาล", "เจ้าหน้าที่ตรวจแบบและพื้นที่ภายใน 45 วัน"], ["รับใบ อ.1 ก่อสร้าง", "เริ่มก่อสร้างได้ทันที • NATBUILD แก้ไขแบบฟรีหากถูกตีกลับ"]].map(([t, d], i) => (
                    <li key={t} className="border border-hairline p-4"><span className="font-display text-[26px] font-bold text-bronze">{String(i + 1).padStart(2, "0")}</span><b className="mt-1 block text-[15px]">{t}</b><span className="text-[14px] text-muted">{d}</span></li>
                  ))}
                </ol>) },
              { label: "การปรับแบบและลิขสิทธิ์", content: (
                <div className="prose-th max-w-3xl text-[15px] text-muted">
                  <p>ลูกค้าสามารถขอปรับกลับด้านผัง (Mirror) ย้ายทิศทางตามที่ดิน และขยายระยะเสาไม่เกิน 10% ได้ฟรี การปรับเปลี่ยนฟังก์ชันห้องหรือเพิ่มพื้นที่มากกว่านี้คิดค่าบริการตามขอบเขตงาน เริ่มต้น 3,000 บาท</p>
                  <p>สิทธิ์การใช้แบบเป็นแบบ 1 ชุด ต่อการก่อสร้าง 1 หลัง ห้ามนำไปทำซ้ำหรือจำหน่ายต่อ ไฟล์ BIM/CAD ใช้สำหรับการก่อสร้างและประสานงานผู้รับเหมาของโครงการเท่านั้น</p>
                </div>) },
            ]} />
            {plan.description && <p className="mt-8 border-t border-hairline pt-6 text-[15px] leading-7 text-ink-3">{plan.description}</p>}
          </div>
        </div>
      </section>

      {plan.panorama && (
        <section className="pb-10">
          <div className="shell">
            <h2 className="mt-2 text-[24px] font-bold">ทัวร์ภายในเสมือนจริง 360°</h2>
            <div className="mt-4"><Panorama src={plan.panorama} label={`ภาพ 360 องศาภายใน ${plan.code}`} points={["ห้องโถง Living", "โถงบันได Double Volume", "ห้องครัว & ทานอาหาร", "ทางออกสวน"]} /></div>
          </div>
        </section>
      )}

      <section id="order" className="scroll-mt-4 border-y border-hairline bg-white py-12">
        <span id="consult" className="block scroll-mt-4" aria-hidden="true" />
        <div className="shell">
          <PlanForms
            order={
              <>
                <h2 className="mt-2 text-[26px] font-bold">สั่งซื้อชุดแบบ {plan.code}</h2>
                <p className="mt-2 text-[14.5px] text-muted">กรอกข้อมูลเพื่อยืนยันคำสั่งซื้อ ทีมงานจะติดต่อกลับพร้อมรายละเอียดการชำระเงิน (โอน/บัตรเครดิต/ผ่อน 0%) และนัดหมายปรับผังที่ดิน</p>
                <div className="mt-5"><OrderForm code={plan.code} price={plan.price} area={plan.area_sqm} /></div>
              </>
            }
            consult={
              <>
                <h2 className="mt-2 text-[26px] font-bold">นัดปรึกษาสถาปนิกปรับแปลนฟรี 30 นาที</h2>
                <p className="mt-2 text-[14.5px] text-muted">ส่งขนาดที่ดินและความต้องการ สถาปนิกจะประเมินความเป็นไปได้ในการปรับแบบให้ฟรี ผ่าน Zoom / LINE หรือที่สำนักงาน</p>
                <LeadForm type="consult" hidden={{ plan_code: plan.code }} submitLabel="ยืนยันนัดหมายปรึกษา" className="mt-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field name="name" label="ชื่อ-นามสกุล" required autoComplete="name" />
                    <Field name="phone" label="เบอร์โทรศัพท์" type="tel" required autoComplete="tel" />
                    <Field name="land_width" label="หน้ากว้างที่ดิน (ม.)" type="number" step="0.1" min="0" />
                    <Field name="land_depth" label="ความลึกที่ดิน (ม.)" type="number" step="0.1" min="0" />
                    <Field name="preferred_date" label="วันที่สะดวก" type="date" />
                    <Field name="preferred_slot" as="select" label="ช่วงเวลา" options={["10:00 - 11:30 น.", "13:30 - 15:00 น.", "16:30 - 18:00 น."]} />
                    <Field name="message" as="textarea" label="สิ่งที่ต้องการปรับ" className="sm:col-span-2" placeholder="เช่น ต้องการเพิ่มห้องนอนชั้นล่างสำหรับผู้สูงอายุ" />
                  </div>
                </LeadForm>
              </>
            }
          />
        </div>
      </section>

      {built.length > 0 && (
        <section className="py-12">
          <div className="shell">
            <h2 className="mt-2 text-[24px] font-bold">บ้านที่สร้างจริงจากแบบนี้</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {built.map((b) => (
                <Link key={b.id} href="/portfolio" className="card card-hover grid grid-cols-[160px_1fr] md:grid-cols-[220px_1fr]">
                  <div className="relative min-h-[140px]"><Image src={b.image} alt={b.title} fill sizes="220px" className="object-cover" /></div>
                  <div className="p-4"><p className="label-tech text-bronze-dark">{b.code} • {b.district}</p><p className="mt-1 font-bold">{b.title}</p>
                    <p className="mt-1 line-clamp-2 text-[14px] text-muted">“{b.quote}”</p><p className="mt-2 text-[13px] font-semibold">งบก่อสร้างจริง {b.budget_million} ลบ.</p></div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="reviews" className="scroll-mt-28 border-t border-hairline bg-white py-12">
        <div className="shell">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="mt-2 text-[24px] font-bold">รีวิวจากลูกค้าที่ใช้แบบ {plan.code}</h2>
            </div>
            <RatingSummary reviews={reviews} />
          </div>
          {reviews.length ? <div className="mt-5"><ReviewCards reviews={reviews} /></div>
            : <p className="mt-4 text-[14.5px] text-muted">ยังไม่มีรีวิวสำหรับแบบนี้ — เป็นคนแรกที่รีวิว</p>}
          <details className="card group mt-6">
            <summary className="flex cursor-pointer list-none items-center justify-between p-5 text-[16px] font-bold">
              <span className="flex items-center gap-2"><Icon name="rate_review" className="text-bronze-dark" /> เขียนรีวิวแบบ {plan.code}</span>
              <Icon name="expand_more" className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-hairline p-5"><ReviewForm planCode={plan.code} /></div>
          </details>
        </div>
      </section>

      {others.length > 0 && (
        <section className="pb-14 pt-4">
          <div className="shell">
            <h2 className="text-[22px] font-bold">แบบบ้านสไตล์เดียวกันที่คุณอาจสนใจ</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{others.map((p) => <PlanCard key={p.id} plan={p} />)}</div>
          </div>
        </section>
      )}
      <PlanOrderBar price={baht(plan.price)} />
    </>
  );
}
