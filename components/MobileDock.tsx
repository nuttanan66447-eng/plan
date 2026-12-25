"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE } from "@/lib/site";
import { Icon } from "./Icon";

/** Phone-only shortcuts, always within thumb reach. Plan pages show their own order bar instead. */
export function MobileDock() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || /^\/plans\/./.test(pathname)) return null;
  const item = "flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold";
  return (
    <nav aria-label="ทางลัด" className="fixed inset-x-0 bottom-0 z-40 grid h-[60px] grid-cols-4 border-t border-hairline bg-white lg:hidden">
      <Link href="/plans" className={`${item} ${pathname === "/plans" ? "text-bronze-dark" : ""}`}><Icon name="home_work" className="text-[22px]" />แบบบ้าน</Link>
      <Link href="/turnkey#request" className={item}><Icon name="request_quote" className="text-[22px]" />ขอราคา</Link>
      <a href={SITE.phoneHref} className={item}><Icon name="call" className="text-[22px]" />โทร</a>
      <a href={SITE.lineHref} target="_blank" rel="noopener noreferrer" className={item}><Icon name="chat" className="text-[22px]" />LINE</a>
    </nav>
  );
}
