import { PhoneHeader } from "@/components/Shell";

// Empty page for each route until its screen is built (design/brief-catering-requests.md).
export function Placeholder({ title, about }: { title: string; about: string }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-3.5 pt-3.5 md:px-5 md:pt-5">
      <PhoneHeader type="Bakery" />
      <h1 className="display m-0 text-[32px] leading-[1.1] font-normal md:text-[38px]">{title}</h1>
      <p className="m-0 max-w-[60ch] text-sm text-ink-muted">{about}</p>
      <p className="label m-0 text-[10.5px]">Not built yet</p>
    </div>
  );
}
