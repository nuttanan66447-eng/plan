export const SITE = {
  name: "NATBUILD",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://natbuild.vercel.app",
  phone: "080-406-6447",
  phoneHref: "tel:0804066447",
  email: "contact@natbuild.co.th",
  line: "@natbuild",
  lineHref: "https://line.me/R/ti/p/@natbuild",
  engineer: "ณัฐธนัน มะธิปิไข",
  license: "ภย.72134",
  address: "ถ.แจ้งสนิท ต.เหนือเมือง อ.เมืองร้อยเอ็ด จ.ร้อยเอ็ด 45000",
  hours: "จันทร์ - เสาร์: 09:00 - 18:00 น.",
};

/** `more` items sit under "อื่นๆ" on wide screens so the main menu stays short. */
export const NAV: { href: string; label: string; more?: boolean }[] = [
  { href: "/plans", label: "แบบบ้าน" },
  { href: "/custom-design", label: "ออกแบบบ้านใหม่" },
  { href: "/turnkey", label: "รับเหมาและตรวจบ้าน" },
  { href: "/portfolio", label: "ผลงาน" },
  { href: "/boq", label: "BOQ และใบอนุญาต", more: true },
  { href: "/courses", label: "คอร์สเรียน", more: true },
  { href: "/shop", label: "ร้านค้า", more: true },
  { href: "/about", label: "เกี่ยวกับเรา", more: true },
  { href: "/track", label: "ติดตามคำสั่งซื้อ", more: true },
];
