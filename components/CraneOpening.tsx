import type { ReactNode, Ref } from "react";
import { Icon } from "./Icon";

/** The hook block and its two slings, as wide as whatever hangs below it. */
export function Hook({ className = "", body = "var(--color-bronze)" }: { className?: string; body?: string }) {
  return (
    <svg viewBox="0 0 100 96" className={className} aria-hidden="true">
      <path d="M36 0h28l5 9v22l-9 9H40l-9-9V9z" fill={body} />
      <path d="M31 14h38M31 26h38" stroke="var(--color-ink)" strokeWidth="4" />
      <path d="M50 40v7m0 0c9 0 11 12 2 14-6 1-9-3-9-7" fill="none" stroke="var(--color-ink)" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 60 3 96M50 60l47 36" stroke="var(--color-ink)" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * First screen of the home page: a crane lowers the B into NATBUILD. The page sets `--p` (0 to 1) on the root
 * while scrolling; the crane then carries the B down and the panel steps away from the plot behind it.
 */
export function CraneOpening({ ref, children }: { ref: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={ref} className="crane-open">
      <div className="crane-tower" aria-hidden="true" />
      <div className="crane-yard">
        <div className="crane-word" role="img" aria-label="NATBUILD">
          <span className="crane-rest">NAT</span>
          <span className="crane-load">
            <span className="crane-swing">
              <span className="crane-cable" />
              <Hook className="crane-hook" />
              <span className="crane-box">B</span>
            </span>
          </span>
          <span className="crane-rest text-bronze">UILD</span>
        </div>
        <p className="crane-rest crane-tag" aria-hidden="true">DESIGN <i /> BUILD <i /> INSPECT</p>
        <div className="crane-copy shell">
          {children}
          <p className="flex items-center gap-2 text-[15px] font-semibold"><Icon name="arrow_downward" className="motion-safe:animate-bounce" /> เลื่อนลงเพื่อเริ่มสร้างบ้าน</p>
        </div>
      </div>
      <div className="crane-jib" aria-hidden="true" />
    </div>
  );
}
