"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { uploadImage, uploadModel, uploadPanorama } from "@/lib/upload";
import { attachToPlan, type StudioMedia } from "./actions";

export interface StudioPlan {
  id: string;
  code: string;
  name_th: string;
  gallery: string[] | null;
  panorama: string | null;
  model_url: string | null;
  is_published: boolean;
}
type Use = "model" | "panorama" | "cover" | "gallery" | "skip";
interface Item { id: number; name: string; blob: Blob; url: string | null; use: Use; uploaded?: { use: Use; planId: string; url: string } }

const IMAGE_USES: [Use, string][] = [["gallery", "รูปเพิ่มเติม"], ["cover", "รูปหลัก"], ["panorama", "ภาพ 360°"], ["skip", "ไม่ส่ง"]];
const SINGLE: Use[] = ["model", "panorama", "cover"]; // a plan holds one of each

/** The studio in a frame, plus a tray of everything saved from it that can be sent to a plan. */
export function StudioSender({ plans }: { plans: StudioPlan[] }) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const nextId = useRef(1);
  const [items, setItems] = useState<Item[]>([]);
  const [planId, setPlanId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== "studio-files") return;
      const files = (e.data.files as { name: string; blob: Blob }[]).filter((f) => f.blob instanceof Blob);
      if (!files.length) return;
      setDone(null);
      setItems((old) => {
        const list = [...old];
        for (const f of files) {
          const glb = /\.glb$/i.test(f.name);
          let use: Use = glb ? "model" : /-360\.jpg$/i.test(f.name) ? "panorama" : "gallery";
          // the newest model replaces the previous one; further 360° photos wait until chosen
          if (use === "model") for (const x of list) if (x.use === "model") x.use = "skip";
          if (use === "panorama" && list.some((x) => x.use === "panorama")) use = "skip";
          list.push({ id: nextId.current++, name: f.name, blob: f.blob, url: glb ? null : URL.createObjectURL(f.blob), use });
        }
        return list;
      });
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, []);

  const setUse = (id: number, use: Use) =>
    setItems((l) => l.map((x) => (x.id === id ? { ...x, use } : SINGLE.includes(use) && x.use === use ? { ...x, use: use === "cover" ? "gallery" : "skip" } : x)));
  const drop = (it: Item) => {
    if (it.url) URL.revokeObjectURL(it.url);
    setItems((l) => l.filter((x) => x.id !== it.id));
  };

  const plan = plans.find((p) => p.id === planId);
  const sending = items.filter((x) => x.use !== "skip");
  const replaced = [plan?.model_url && sending.some((x) => x.use === "model") && "โมเดล 3D", plan?.panorama && sending.some((x) => x.use === "panorama") && "ภาพ 360°"].filter(Boolean);

  const send = async () => {
    if (!plan || !sending.length) return;
    setErr(null);
    setDone(null);
    try {
      const media: StudioMedia = {};
      for (const [i, it] of sending.entries()) {
        setBusy(`กำลังอัปโหลด ${i + 1}/${sending.length}...`);
        // a retry after an error reuses what was already uploaded
        let url = it.uploaded?.use === it.use && it.uploaded.planId === plan.id ? it.uploaded.url : null;
        if (!url) {
          url = await (it.use === "model" ? uploadModel : it.use === "panorama" ? uploadPanorama : uploadImage)(it.blob, plan.code);
          it.uploaded = { use: it.use, planId: plan.id, url };
        }
        if (it.use === "gallery") (media.gallery ??= []).push(url);
        else media[it.use as "model" | "panorama" | "cover"] = url;
      }
      setBusy("กำลังบันทึกเข้าแบบบ้าน...");
      const r = await attachToPlan(plan.id, media);
      if ("error" in r) return setErr(r.error);
      sending.forEach((x) => x.url && URL.revokeObjectURL(x.url));
      setItems((l) => l.filter((x) => !sending.includes(x)));
      setDone(r.code);
      router.refresh();
    } catch (e) {
      setErr(`ส่งไม่สำเร็จ: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col">
      <section className="order-2 border-t border-hairline bg-white lg:order-1 lg:border-b lg:border-t-0" aria-label="ส่งเข้าแบบบ้าน">
        <div className="shell py-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-64">
              <h1 className="text-[16px] font-bold">ส่งเข้าแบบบ้าน</h1>
              <p className="text-[12.5px] text-muted">
                {items.length ? `เลือกแล้ว ${sending.length} จาก ${items.length} ไฟล์` : "ไฟล์ GLB ภาพเรนเดอร์ และภาพ 360° ที่กดบันทึกในสตูดิโอ จะมารอส่งตรงนี้"}
              </p>
            </div>
            <div className="field min-w-0 basis-72">
              <label htmlFor="studio-plan" className="field-label">แบบบ้าน</label>
              <select id="studio-plan" className="input" value={planId} disabled={!!busy} onChange={(e) => setPlanId(e.target.value)}>
                <option value="">เลือกรหัสแบบ</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.code} {p.name_th}{p.is_published ? "" : " (ซ่อนอยู่)"}</option>)}
              </select>
            </div>
            <button type="button" className="btn btn-bronze" disabled={!plan || !sending.length || !!busy} onClick={send}>
              <Icon name="upload" /> {busy ?? "ส่งเข้าแบบบ้าน"}
            </button>
          </div>

          {items.length > 0 && (
            <ul className="mt-4 flex gap-3 overflow-x-auto pb-1">
              {items.map((it) => (
                <li key={it.id} className={`w-44 shrink-0 border border-hairline p-2 ${it.use === "skip" ? "opacity-60" : ""}`}>
                  <div className="grid h-20 place-items-center bg-wash">
                    {it.url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={it.url} alt="" className="h-20 w-full object-cover" />
                      : <Icon name="view_in_ar" className="text-[32px] text-muted" />}
                  </div>
                  <p className="mt-1.5 truncate text-[12px]" title={it.name}>{it.name}</p>
                  <p className="text-[11px] text-subtle">{(it.blob.size / 1048576).toFixed(1)} MB</p>
                  <div className="mt-1.5 flex gap-1">
                    <select aria-label={`ใช้ ${it.name} เป็น`} className="input min-w-0 flex-1 !px-1.5 !py-1 text-[12px]" value={it.use} disabled={!!busy} onChange={(e) => setUse(it.id, e.target.value as Use)}>
                      {(it.url ? IMAGE_USES : ([["model", "โมเดล 3D"], ["skip", "ไม่ส่ง"]] as [Use, string][])).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <button type="button" aria-label={`เอา ${it.name} ออก`} disabled={!!busy} className="border border-hairline px-1.5" onClick={() => drop(it)}><Icon name="close" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {plan && sending.length > 0 && !busy && (
            <p className="mt-3 text-[12.5px] text-bronze-dark">
              {plan.is_published ? `หน้า ${plan.code} บนเว็บจะเปลี่ยนทันทีหลังส่ง` : `${plan.code} ยังซ่อนอยู่ ลูกค้าจะยังไม่เห็น`}
              {replaced.length > 0 && ` และจะแทนที่${replaced.join("กับ")}เดิม`}
            </p>
          )}
          {err && <p className="mt-3 text-[13px] text-danger" role="alert">{err}</p>}
          {done && (
            <p className="mt-3 text-[13px] text-success" role="status">
              ส่งเข้า {done} แล้ว <Link href={`/plans/${done}`} target="_blank" className="underline">ดูหน้าแบบ</Link>
            </p>
          )}
        </div>
      </section>
      <iframe ref={frame} src="/studio-app.html?staff=1" title="สตูดิโอแปลงแบบบ้าน" className="order-1 block h-[calc(100dvh-110px)] min-h-[560px] w-full border-0 bg-white lg:order-2" />
    </div>
  );
}
