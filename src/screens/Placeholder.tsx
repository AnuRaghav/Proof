import { PhoneHeader } from "@/components/Shell";

// Empty page for each route while the side-markets screens are designed (design/brief-side-markets.md).
export function Placeholder({ title }: { title: string }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-3.5 pt-3.5 md:px-5 md:pt-5">
      <PhoneHeader type="Bakery" />
      <h1 className="display m-0 text-[32px] leading-[1.1] font-normal md:text-[38px]">{title}</h1>
      <p className="m-0 text-sm text-ink-muted">Coming in the side-markets redesign.</p>
    </div>
  );
}
