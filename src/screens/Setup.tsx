// Track C owns this file. Basic Phase 0 version (read only): build the step flow per the brief (Setup).
import { Loaded, Page, Panel, SandboxTag } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { money } from "@/lib/format";

export function Setup() {
  const business = useBusinessData(api.business);
  return (
    <Page title="Setup" about="What the business makes, where it delivers, its minimums, notice, blocked dates and payouts through Whop.">
      <Loaded state={business}>
        {(b) => (
          <Panel as="div" className="flex flex-col gap-2 p-4 text-sm">
            <div className="flex items-center gap-2"><strong>{b.name}</strong>{b.sandbox && <SandboxTag />}</div>
            <span>Makes: {b.cuisines.join(", ")}</span>
            <span>Location: {b.location.label}, delivers within {b.deliveryRadiusMiles} mi</span>
            <span>Minimum order {money(b.minOrderCents)} · at least {b.minNoticeHours} h notice</span>
            <span>Blocked dates: {b.blockedDates.join(", ") || "none"}</span>
            <span>Whop: {b.whopCompanyId ? "connected" : "not connected"}</span>
            <span>Text alerts: {b.ownerPhone ? b.ownerPhone : "no phone set"}</span>
          </Panel>
        )}
      </Loaded>
    </Page>
  );
}
