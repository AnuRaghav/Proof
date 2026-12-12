// Track C owns this file. Basic Phase 0 version (read only): add editing per the brief (Catering menu).
import { Loaded, Page, Panel, SandboxTag } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { money } from "@/lib/format";

export function Menu() {
  const business = useBusinessData(api.business);
  return (
    <Page title="Catering menu" about="Trays and packages with price, serves, notice needed and diets.">
      <Loaded state={business}>
        {(b) => (
          <>
            <Panel className="overflow-x-auto p-1">
              <table className="w-full text-left text-sm">
                <thead className="label text-[10.5px]">
                  <tr><th className="p-3 font-normal">Item</th><th className="p-3 font-normal">Price</th><th className="p-3 font-normal">Serves</th><th className="p-3 font-normal">Notice</th><th className="p-3 font-normal">Diets</th></tr>
                </thead>
                <tbody>
                  {b.menu.map((m) => (
                    <tr key={m.id} className="border-t border-line">
                      <td className="p-3">{m.name}</td>
                      <td className="num p-3">{money(m.priceCents)}</td>
                      <td className="num p-3">{m.serves}</td>
                      <td className="num p-3">{m.noticeHours} h</td>
                      <td className="p-3 text-ink-muted">{m.diets.join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <Panel className="flex flex-wrap gap-x-6 gap-y-2 p-4 text-sm">
              <span>Minimum order <span className="num">{money(b.minOrderCents)}</span></span>
              <span>Delivers within <span className="num">{b.deliveryRadiusMiles} mi</span></span>
              <span>Notice <span className="num">{b.minNoticeHours} h</span></span>
              <span>Blocked: {b.blockedDates.join(", ") || "none"}</span>
              {b.sandbox && <SandboxTag />}
            </Panel>
          </>
        )}
      </Loaded>
    </Page>
  );
}
