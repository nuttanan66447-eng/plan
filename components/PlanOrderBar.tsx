"use client";

import { useEffect, useState } from "react";
import { SITE } from "@/lib/site";
import { Icon } from "./Icon";

/** Phone-only price and order button that follows the visitor down a plan page until the order form is reached. */
export function PlanOrderBar({ price }: { price: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const form = document.getElementById("order");
    if (!form) return;
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting));
    io.observe(form);
    return () => io.disconnect();
  }, []);
  return (
    <div className={`fixed inset-x-0 bottom-0 z-40 flex h-[68px] items-center gap-2.5 border-t border-hairline bg-white px-4 transition-transform duration-300 lg:hidden ${hidden ? "invisible translate-y-full" : ""}`}>
      <p className="mr-auto leading-tight"><span className="block text-[12px] text-muted">ราคาชุดแบบ</span><b className="font-display text-[22px]">{price}</b></p>
      <a href={SITE.phoneHref} aria-label={`โทร ${SITE.phone}`} className="grid h-12 w-12 place-items-center border border-line-strong text-[22px]"><Icon name="call" /></a>
      <a href="#order" className="btn btn-bronze h-12">สั่งซื้อแบบ</a>
    </div>
  );
}
