import { Fragment } from "react";

// browsers split these loanwords in the middle when a line is full
const WHOLE = /(คอนเทมโพรารี่|คอนเทมโพรารี|ทรอปิคอล|คอร์ตยาร์ด|คอร์ทกลางบ้าน|โมเดิร์น|นอร์ดิก|มินิมอล|แจแปนดิ|พูลวิลล่า|โถงสูง|สระว่ายน้ำ|ห้องนอน)/;

/** Thai house name that only wraps between words. */
export function ThaiTitle({ children }: { children: string }) {
  return children.split(WHOLE).map((part, i) =>
    i % 2 ? <Fragment key={i}><wbr /><span className="whitespace-nowrap">{part}</span><wbr /></Fragment> : part,
  );
}
