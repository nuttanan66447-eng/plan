export function SectionHeading({ title, desc, dark = false, aside }: {
  title: React.ReactNode;
  desc?: React.ReactNode;
  dark?: boolean;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <h2 className={`text-[28px] font-bold leading-[1.3] md:text-[36px] ${dark ? "text-white" : ""}`}>{title}</h2>
        {desc && <p className={`mt-2 text-[16px] md:text-[17px] ${dark ? "text-white/75" : "text-muted"}`}>{desc}</p>}
      </div>
      {aside}
    </div>
  );
}
