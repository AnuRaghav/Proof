// Advertising (docs/feature-advertising.md). Zach owns this file. Posts Proof drafted for the business's own
// accounts. The owner approves each one and posts it themselves (Copy and open): nothing posts automatically.
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Copy01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { toast } from "sonner";
import { Loaded, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Ad, type AdPlatform, type AdsResponse, type Business } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TabIntro } from "@/components/TabIntro";

const PLATFORM: Record<AdPlatform, string> = { instagram: "Instagram", facebook: "Facebook", x: "X", threads: "Threads" };
const shownWhy = (ad: Ad) => ad.why.filter((w) => !w.startsWith("theme: "));
const weekLabel = (monday: string) => `Week of ${new Date(`${monday}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;

/** Where "Copy and open" goes: X and Threads take the text in the link; the others open the account. */
function openUrl(ad: Ad, business: Business): string {
  const own = business.socials?.[ad.platform];
  const profile = (base: string) => (own ? (own.startsWith("http") ? own : `${base}${own.replace(/^@/, "")}`) : base);
  if (ad.platform === "x") return `https://x.com/intent/post?text=${encodeURIComponent(ad.text)}`;
  if (ad.platform === "threads") return `https://www.threads.net/intent/post?text=${encodeURIComponent(ad.text)}`;
  if (ad.platform === "facebook") return profile("https://www.facebook.com/");
  return profile("https://www.instagram.com/");
}

/** Posts for the business's own accounts and local groups. A tab of the Inbox. */
export function PostsTab() {
  const ads = useBusinessData(api.ads);
  const business = useBusinessData(api.business);
  const { businessId } = useBusiness();
  const [planning, setPlanning] = useState(false);

  const plan = async () => {
    if (!businessId) return;
    setPlanning(true);
    try {
      const res = await api.decideAd({ businessId, action: "plan" });
      ads.reload();
      toast(res.ads.some((a) => a.status === "drafted") ? "This week's posts are drafted." : "This week is already planned.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <TabIntro
        text="Posts saying you cater, for your own accounts and local groups, drafted from what people near you are asking for. Nothing is posted until you approve it and post it yourself."
        action={
          <Button size="lg" disabled={planning || !businessId} onClick={plan}>
            {planning ? "Drafting…" : "Draft this week's posts"}
          </Button>
        }
      />
      <Loaded state={ads}>
        {(loaded) => (
          <Loaded state={business}>
            {(b) => <PromoteBody data={loaded} business={b} onChange={ads.reload} />}
          </Loaded>
        )}
      </Loaded>
    </div>
  );
}

function PromoteBody({ data, business, onChange }: { data: AdsResponse; business: Business; onChange: () => void }) {
  const weeks = [...new Set(data.ads.map((a) => a.weekOf))];
  const { results } = data;
  return (
    <>
      <Panel className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
        <p className="m-0 text-sm">
          <span className="text-ink-muted">Last 30 days: </span>
          <span className="num">{results.posted}</span> posted · <span className="num">{results.orders}</span> {results.orders === 1 ? "order" : "orders"} from posts ·{" "}
          <span className="num">{money(results.revenueCents)}</span>
        </p>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-ink-muted">Your order page, for your bio:</span>
          <Button
            variant="glass"
            onClick={() => {
              navigator.clipboard?.writeText(data.orderPageUrl);
              toast.success("Order page link copied.");
            }}
          >
            <HugeiconsIcon icon={Copy01Icon} className="size-4" /> Copy link
          </Button>
        </div>
      </Panel>

      {!business.socials || Object.values(business.socials).every((v) => !v) ? (
        <p className="m-0 text-sm text-ink-muted">
          Posts are drafted for Instagram and Facebook. Add your accounts in <a href="#/setup">Setup</a> to choose where they go and so Proof doesn't repeat what you already posted.
        </p>
      ) : null}

      {weeks.length === 0 ? (
        <Panel className="flex flex-col items-start gap-1 p-6">
          <p className="m-0 font-semibold">No posts yet</p>
          <p className="m-0 text-sm text-ink-muted">Proof drafts posts every Monday morning. Draft this week's now with the button above.</p>
        </Panel>
      ) : (
        weeks.map((week) => (
          <section key={week} className="flex flex-col gap-3">
            <h2 className="label m-0 text-xs">{weekLabel(week)}</h2>
            {data.ads.filter((a) => a.weekOf === week).map((ad) => <AdCard key={ad.id} ad={ad} business={business} onChange={onChange} />)}
          </section>
        ))
      )}
    </>
  );
}

function AdCard({ ad, business, onChange }: { ad: Ad; business: Business; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(ad.text);
  const menu = new Map(business.menu.map((m) => [m.id, m]));

  const act = async (action: "approve" | "skip" | "posted" | "edit") => {
    setBusy(true);
    try {
      await api.decideAd(action === "edit" ? { businessId: business.id, adId: ad.id, action, text: text.trim() } : { businessId: business.id, adId: ad.id, action });
      if (action === "approve") toast.success("Approved. Copy it and post it on " + PLATFORM[ad.platform] + ".");
      if (action === "posted") toast.success("Marked as posted.");
      if (action === "skip") toast("Skipped. Nothing was posted.");
      setEditing(false);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel as="div" className={cn("flex flex-col gap-3 p-4 md:p-5", ad.status === "skipped" && "opacity-60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{PLATFORM[ad.platform]}</span>
          {ad.sandbox && <SandboxTag />}
        </div>
        <Pill tone={ad.status === "drafted" ? "needs" : ad.status === "skipped" ? "neutral" : "done"}>
          {ad.status === "drafted" ? "Draft" : ad.status[0].toUpperCase() + ad.status.slice(1)}
        </Pill>
      </div>

      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink-muted">
        {shownWhy(ad).map((w) => (
          <li key={w} className="flex items-center gap-1.5">
            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 shrink-0 text-down" /> {w[0].toUpperCase() + w.slice(1)}
          </li>
        ))}
      </ul>

      {editing ? (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          aria-label="Edit the post"
          className="w-full resize-y rounded-[12px] border border-input bg-background p-3 text-[15px] leading-[1.5] text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        />
      ) : (
        <p className="m-0 max-w-[65ch] whitespace-pre-line rounded-[14px] bg-surface-1 px-3.5 py-3 text-[15px] leading-[1.5]">{ad.text}</p>
      )}
      <p className="m-0 text-xs text-ink-muted">Offers: {ad.items.map((i) => menu.get(i.menuItemId)?.name ?? i.menuItemId).join(" · ")}</p>

      {ad.sandbox && ad.status !== "skipped" && ad.status !== "posted" && (
        <p className="m-0 flex items-start gap-1.5 text-sm">
          <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0 text-up" />
          {business.name}'s menu and prices are sandbox placeholders. Check them before you post this.
        </p>
      )}

      {ad.status === "drafted" && (
        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button size="lg" disabled={busy || !text.trim()} onClick={() => act("edit")}>Save post</Button>
              <Button variant="ghost" disabled={busy} onClick={() => { setEditing(false); setText(ad.text); }}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="lg" disabled={busy} onClick={() => act("approve")}>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5" /> Approve post
              </Button>
              <Button variant="glass" disabled={busy} onClick={() => setEditing(true)}>
                <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" /> Edit
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => act("skip")}>Skip</Button>
            </>
          )}
        </div>
      )}

      {ad.status === "approved" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="lg"
            onClick={() => {
              navigator.clipboard?.writeText(ad.text);
              toast.success(ad.platform === "instagram" ? "Post copied. Put your order page link in your bio." : "Post copied.");
              window.open(openUrl(ad, business), "_blank", "noopener");
            }}
          >
            <HugeiconsIcon icon={Copy01Icon} className="size-5" /> Copy and open {PLATFORM[ad.platform]}
          </Button>
          <Button variant="glass" disabled={busy} onClick={() => act("posted")}>I posted it</Button>
          <Button variant="ghost" disabled={busy} onClick={() => act("skip")}>Skip</Button>
        </div>
      )}

      {ad.status === "approved" && <ShareInGroups text={ad.text} />}

      {ad.status === "posted" && ad.postedAt && <p className="m-0 text-sm text-ink-muted">Posted {ago(ad.postedAt)}.</p>}
    </Panel>
  );
}

/** Local groups where neighbours ask for food. The owner posts by hand: groups ban automated posting. */
const GROUPS = [
  { label: "Facebook groups", url: () => "https://www.facebook.com/groups/feed/" },
  { label: "r/Westchester", url: (text: string) => `https://www.reddit.com/r/Westchester/submit?type=TEXT&title=${encodeURIComponent(text.split("\n")[0].slice(0, 280))}&text=${encodeURIComponent(text)}` },
];

function ShareInGroups({ text }: { text: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-ink-muted">Also share it in a local group:</span>
      {GROUPS.map((g) => (
        <Button
          key={g.label}
          variant="ghost"
          size="sm"
          onClick={() => {
            navigator.clipboard?.writeText(text);
            toast.success("Post copied. Check the group's rules on business posts before you share it.");
            window.open(g.url(text), "_blank", "noopener");
          }}
        >
          <HugeiconsIcon icon={Copy01Icon} /> {g.label}
        </Button>
      ))}
    </div>
  );
}
