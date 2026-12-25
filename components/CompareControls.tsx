"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { COMPARE_MAX, useCompare } from "@/lib/compare";
import { Icon } from "./Icon";

export function CompareToggle({ code, area, className = "" }: { code: string; area: number; className?: string }) {
  const { has, toggle } = useCompare();
  const on = has(code);
  return (
    <button
      type="button"
      onClick={() => toggle({ code, area })}
      aria-pressed={on}
      className={`btn btn-sm ${on ? "btn-primary" : "border-hairline bg-white hover:border-ink"} ${className}`}
    >
      <Icon name={on ? "check" : "compare_arrows"} /> {on ? "เลือกแล้ว" : "เทียบ"}
    </button>
  );
}

export function CompareBar() {
  const { items, remove, clear } = useCompare();
  const pathname = usePathname();
  if (!items.length || pathname.startsWith("/compare") || pathname.startsWith("/admin")) return null;
  const href = `/compare?codes=${items.map((i) => i.code).join(",")}`;
  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--dock)+20px)] z-40 bg-ink text-white shadow-[0_18px_44px_-12px_rgba(30,35,42,.55)] sm:left-auto sm:right-6 sm:w-[560px] animate-fade-up">
      <div className="flex items-center gap-4 border-white/10 px-4 py-2.5 sm:border-b">
        <p className="flex items-center gap-2 text-[14px] font-semibold">
          <Icon name="compare_arrows" className="text-bronze" /> เทียบแบบบ้าน ({items.length}/{COMPARE_MAX})
        </p>
        <button onClick={clear} className="ml-auto min-h-10 text-[15px] text-white/75 hover:text-white">ล้าง</button>
        {/* phones get one slim row so the page stays readable */}
        {items.length > 1 && <Link href={href} className="btn btn-bronze btn-sm sm:hidden">เทียบเลย</Link>}
      </div>
      <div className="hidden flex-wrap items-center gap-2 px-4 py-3 sm:flex">
        {items.map((i) => (
          <span key={i.code} className="flex items-center gap-2 border border-white/20 px-2.5 py-1 text-[13px]">
            <span className="h-1.5 w-1.5 bg-bronze" />
            {i.code} <span className="text-white/50">{i.area} ตร.ม.</span>
            <button onClick={() => remove(i.code)} aria-label={`นำ ${i.code} ออก`} className="text-white/60 hover:text-white">
              <Icon name="close" />
            </button>
          </span>
        ))}
        <Link
          href={href}
          className={`btn btn-bronze btn-sm ml-auto ${items.length < 2 ? "pointer-events-none opacity-50" : ""}`}
          aria-disabled={items.length < 2}
        >
          เทียบเลย <Icon name="arrow_forward" />
        </Link>
      </div>
      {items.length < 2 && <p className="px-4 pb-3 text-[14px] text-white/75">เลือกอีกอย่างน้อย 1 แบบเพื่อเทียบกัน</p>}
    </div>
  );
}
