"use server";

import { revalidatePath } from "next/cache";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { requireAdmin } from "../guard";

const MAX_GALLERY = 12; // same limit as the plan editor

export interface StudioMedia {
  model?: string;
  panorama?: string;
  cover?: string;
  gallery?: string[];
}
export type AttachResult = { error: string } | { code: string };

/** Attaches files made in the studio (already uploaded to Storage) to a plan; everything else on the plan is kept. */
export async function attachToPlan(planId: string, media: StudioMedia): Promise<AttachResult> {
  const { sb, isAdmin } = await requireAdmin();
  if (!isAdmin) return { error: "บัญชีนี้ไม่มีสิทธิ์แก้ไขแบบบ้าน" };
  const added = [...(media.cover ? [media.cover] : []), ...(media.gallery ?? [])];
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/plan-images/`;
  const urls = [...added, media.model, media.panorama].filter((u) => u != null);
  if (!urls.length || urls.some((u) => typeof u !== "string" || !u.startsWith(prefix))) return { error: "ข้อมูลไฟล์ไม่ถูกต้อง" };

  const { data: plan, error: readErr } = await sb.from("plans").select("code,gallery").eq("id", planId).maybeSingle();
  if (readErr || !plan) return { error: "ไม่พบแบบบ้านนี้" };

  const patch: Record<string, unknown> = {};
  if (media.model) Object.assign(patch, { model_url: media.model, model_config: null }); // cuts and labels belong to the previous file
  if (media.panorama) patch.panorama = media.panorama;
  if (media.cover) patch.image = media.cover;
  if (added.length) {
    const gallery = [...((plan.gallery as string[] | null) ?? []), ...added];
    if (gallery.length > MAX_GALLERY) return { error: `แบบนี้จะมีรูปเกิน ${MAX_GALLERY} รูป ลบรูปเดิมในหน้าแก้ไขแบบก่อน หรือเลือกส่งน้อยลง` };
    patch.gallery = gallery;
  }
  const { data: saved, error } = await sb.from("plans").update(patch).eq("id", planId).select("id").maybeSingle();
  if (error || !saved) return { error: "บันทึกไม่สำเร็จ" + (error ? `: ${error.message}` : "") };
  revalidatePath("/", "layout");
  return { code: plan.code };
}
