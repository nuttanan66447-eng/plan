"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV, SITE } from "@/lib/site";
import { Icon } from "./Icon";
import { Logo } from "./Logo";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const moreBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
    setMore(false);
    setSearchOpen(false);
  }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);
  useEffect(() => {
    if (!more && !open) return;
    const outside = (e: PointerEvent) => !moreBox.current?.contains(e.target as Node) && setMore(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMore(false);
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [more, open]);

  const isActive = (href: string) => pathname.startsWith(href);
  const search = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    setSearchOpen(false);
    router.push(q.trim() ? `/plans?q=${encodeURIComponent(q.trim())}` : "/plans");
  };
  const main = NAV.filter((n) => !n.more), extra = NAV.filter((n) => n.more);
  const link = (on: boolean) => `relative flex h-full items-center gap-1 whitespace-nowrap px-3.5 text-[16px] font-medium transition-colors xl:px-4 ${on ? "text-bronze-dark" : "text-ink hover:text-bronze-dark"}`;

  return (
    <header className="sticky top-0 z-50">
      <div className="bg-ink text-on-ink">
        <div className="shell flex h-8 items-center justify-between gap-4 text-[13px] lg:h-9 lg:text-[14px]">
          <a href={SITE.phoneHref} className="flex items-center gap-1.5 whitespace-nowrap hover:text-white"><Icon name="call" className="text-bronze" /> {SITE.phone}</a>
          <p className="mr-auto hidden text-white/70 md:block">{SITE.hours}</p>
          <Link href="/track" className="hidden items-center gap-1.5 hover:text-white md:flex"><Icon name="local_shipping" className="text-bronze" /> ติดตามคำสั่งซื้อ</Link>
          <Link href="/admin" className="flex items-center gap-1.5 whitespace-nowrap hover:text-white"><Icon name="badge" className="text-bronze" /> สำหรับเจ้าหน้าที่</Link>
        </div>
      </div>

      <div className="relative border-b border-hairline bg-white">
        <div className="shell flex h-16 items-center gap-4 lg:h-[72px]">
          <Logo />
          <nav className="ml-auto hidden h-full lg:flex" aria-label="เมนูหลัก">
            {main.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={link(isActive(n.href))}>
                {n.label}
                {isActive(n.href) && <span className="absolute inset-x-3.5 bottom-0 h-[3px] bg-bronze" />}
              </Link>
            ))}
            <div ref={moreBox} className="relative">
              <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className={link(extra.some((n) => isActive(n.href)))}>
                อื่นๆ <Icon name="expand_more" className={`transition-transform ${more ? "rotate-180" : ""}`} />
              </button>
              {more && (
                <div className="absolute right-0 top-full w-60 border border-hairline bg-white py-2 shadow-[0_18px_40px_-16px_rgba(30,35,42,.35)] animate-fade-up">
                  {extra.map((n) => <Link key={n.href} href={n.href} onClick={() => setMore(false)} className={`block px-5 py-2.5 text-[16px] hover:bg-wash ${isActive(n.href) ? "font-semibold text-bronze-dark" : ""}`}>{n.label}</Link>)}
                </div>
              )}
            </div>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
            <button type="button" onClick={() => setSearchOpen((v) => !v)} aria-expanded={searchOpen} aria-label={searchOpen ? "ปิดการค้นหา" : "ค้นหาแบบบ้าน"} className="hidden h-11 w-11 place-items-center hover:bg-wash lg:grid">
              <Icon name={searchOpen ? "close" : "search"} className="text-[23px]" />
            </button>
            <Link href="/custom-design#booking" className="btn btn-bronze btn-sm hidden sm:inline-flex">ปรึกษาฟรี</Link>
            <button type="button" className="grid h-11 w-11 place-items-center border border-line-strong lg:hidden" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}>
              <Icon name={open ? "close" : "menu"} className="text-[24px]" />
            </button>
          </div>
        </div>
        {searchOpen && (
          <div className="absolute inset-x-0 top-full hidden border-b border-hairline bg-white shadow-[0_18px_40px_-20px_rgba(30,35,42,.35)] lg:block">
            <form onSubmit={search} className="shell flex items-center gap-3 py-3" role="search">
              <Icon name="search" className="text-[22px] text-muted" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="พิมพ์ชื่อหรือรหัสแบบบ้าน เช่น มินิมอล, AP-MODERN" aria-label="ค้นหาแบบบ้าน" className="flex-1 bg-transparent py-2 text-[17px] outline-none" />
              <button className="btn btn-primary btn-sm">ค้นหา</button>
            </form>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-x-0 bottom-0 top-[var(--header)] z-40 overflow-y-auto bg-white pb-20 lg:hidden">
          <div className="shell pt-4">
            <form onSubmit={search} className="flex border border-line-strong" role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาแบบบ้าน" aria-label="ค้นหาแบบบ้าน" className="min-w-0 flex-1 bg-transparent px-4 py-3 text-[16px] outline-none" />
              <button className="grid w-12 place-items-center bg-ink text-white" aria-label="ค้นหา"><Icon name="search" className="text-[22px]" /></button>
            </form>
          </div>
          <nav className="shell mt-2" aria-label="เมนูมือถือ">
            {main.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={`flex items-center justify-between border-b border-hairline py-4 text-[19px] font-semibold ${isActive(n.href) ? "text-bronze-dark" : ""}`}>
                {n.label} <Icon name="chevron_right" className="text-muted" />
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-x-4 py-3">
              {extra.map((n) => <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={`py-2.5 text-[16px] ${isActive(n.href) ? "font-semibold text-bronze-dark" : "text-ink-3"}`}>{n.label}</Link>)}
            </div>
          </nav>
          <div className="shell"><Link href="/custom-design#booking" onClick={() => setOpen(false)} className="btn btn-bronze w-full">ปรึกษาสถาปนิกฟรี</Link></div>
        </div>
      )}
    </header>
  );
}
