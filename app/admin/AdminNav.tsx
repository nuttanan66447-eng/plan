import Link from "next/link";
import { Icon } from "@/components/Icon";
import { signOut } from "./actions";

export function AdminNav({ email, active }: { email: string; active: "leads" | "plans" | "projects" | "reviews" | "courses" | "products" | "studio" }) {
  return (
    <div className="border-b border-hairline bg-white">
      <div className="shell flex flex-wrap items-center gap-4 py-3">
        <p className="label-tech text-bronze-dark">Back Office</p>
        <nav className="flex flex-wrap gap-1">
          <Link href="/admin" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "leads" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="inbox" /> คำขอ / ลูกค้า</Link>
          <Link href="/admin/plans" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "plans" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="home_work" /> แบบบ้าน</Link>
          <Link href="/admin/studio" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "studio" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="view_in_ar" /> สตูดิโอ 3D</Link>
          <Link href="/admin/projects" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "projects" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="photo_library" /> ผลงาน</Link>
          <Link href="/admin/courses" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "courses" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="school" /> คอร์ส</Link>
          <Link href="/admin/products" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "products" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="storefront" /> สินค้า</Link>
          <Link href="/admin/reviews" className={`px-3 py-1.5 text-[13px] font-semibold ${active === "reviews" ? "bg-ink text-white" : "hover:bg-wash"}`}><Icon name="reviews" /> รีวิว</Link>
        </nav>
        <form action={signOut} className="ml-auto flex items-center gap-3 text-[12.5px] text-muted">
          {email}
          <button className="btn btn-ghost btn-sm"><Icon name="logout" /> ออกจากระบบ</button>
        </form>
      </div>
    </div>
  );
}
