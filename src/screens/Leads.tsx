// Leads (docs/feature-leads.md). Upcoming events near the business that will need food, each with an offer
// email to the organiser. Nothing is sent until the owner approves it and sends it from their own email.
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Calendar03Icon, Call02Icon, CheckmarkCircle02Icon, Copy01Icon, Link01Icon, Location01Icon, Mail01Icon, PencilEdit02Icon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loaded, Panel, Pill, SandboxTag, inputClass } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type LeadEmail, type LeadForBusiness, type LeadKind, type LeadRun, type LeadsResponse } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TabIntro } from "@/components/TabIntro";

const KIND: Record<LeadKind, string> = {
  hackathon: "Hackathon", conference: "Conference", race: "Race", sports: "Tournament", school: "School", office: "Office", community: "Community", other: "Event",
};
const dayRange = (start?: string, end?: string) => {
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
  if (!start) return "Date not on the page";
  return end && day(end) !== day(start) ? `${day(start)} – ${day(end)}` : day(start);
};
/** "Facebook" for a lead found in a Facebook post or event (read from Google's listing). */
const fromSocial = (url: string) => {
  const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
  const sites: [RegExp, string][] = [[/facebook\.com|fb\.(com|me)/, "Facebook"], [/instagram\.com/, "Instagram"], [/linkedin\.com/, "LinkedIn"], [/(^|\.)(x|twitter)\.com/, "X"], [/threads\.(net|com)/, "Threads"], [/tiktok\.com/, "TikTok"], [/nextdoor\.com/, "Nextdoor"]];
  return sites.find(([re]) => re.test(host))?.[1];
};
/** Opens the owner's own email with the draft filled in. */
const mailto = (e: Pick<LeadEmail, "to" | "subject" | "body">) => `mailto:${e.to ?? ""}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`;
/** A run that started over 20 minutes ago and never finished has died (background functions stop at 15). */
const isRunning = (run?: { running?: boolean; at: string }) => Boolean(run?.running && Date.now() - Date.parse(run.at) < 20 * 60_000);

/** Upcoming events near the business that will need food. A tab of the Inbox. */
export function LeadsTab() {
  const leads = useBusinessData(api.leads);
  const business = useBusinessData(api.business);
  const [searching, setSearching] = useState(false);

  const search = async () => {
    setSearching(true);
    try {
      await api.searchLeads();
      toast.success("Searching for events. Watch String read them below.");
      setTimeout(leads.reload, 3_000);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <TabIntro
        text="Events near you that will need food, each with a drafted offer to the organiser. You approve and send it from your email."
        action={<Button size="lg" disabled={searching} onClick={search}>{searching ? "Starting…" : "Find leads now"}</Button>}
      />
      <Loaded state={leads}>
        {(data) => (
          <Loaded state={business}>
            {(b) => <LeadsBody data={data} business={b} onChange={leads.reload} onBusinessChange={business.reload} />}
          </Loaded>
        )}
      </Loaded>
    </div>
  );
}

function LeadsBody({ data, business, onChange, onBusinessChange }: { data: LeadsResponse; business: Business; onChange: () => void; onBusinessChange: () => void }) {
  const running = isRunning(data.lastRun);
  // While a search runs, refresh every 3 seconds so its log and new leads appear without reloading.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(onChange, 3_000);
    return () => clearInterval(id);
  }, [running, onChange]);

  const groups: [string, LeadForBusiness[]][] = [
    ["Needs you", data.leads.filter((l) => (l.match.email?.status ?? "drafted") === "drafted")],
    ["Ready to send", data.leads.filter((l) => l.match.email?.status === "approved")],
    ["Sent", data.leads.filter((l) => l.match.email?.status === "sent")],
    ["Declined", data.leads.filter((l) => l.match.email?.status === "declined")],
  ];
  const run = data.lastRun;

  return (
    <>
      <AddLink businessId={business.id} onAdded={onChange} />
      <LeadDistance business={business} onChange={() => { onChange(); onBusinessChange(); }} />
      <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        {data.leads.some((l) => l.lead.sandbox) && <><SandboxTag /> Demo leads are made up and carry this tag.</>}
        {running ? (
          <span>Searching event pages…</span>
        ) : run?.at ? (
          <span>
            Last searched {ago(run.at)}
            {run.sandbox
              ? " (no String key, so nothing new was searched)"
              : `: ${run.candidates} results${run.listings ? `, ${run.listings} event lists opened` : ""}${run.social ? `, ${run.social} social posts` : ""}, ${run.saved} new ${run.saved === 1 ? "lead" : "leads"}${run.noContact ? `, ${run.noContact} dropped with no email or phone` : ""}`}
            {run.error ? `, failed (${run.error})` : ""}.
          </span>
        ) : (
          <span>String searches event pages every morning.</span>
        )}
      </p>

      {run?.steps?.length && !run.sandbox ? <SearchLog run={run} running={running} /> : null}

      {data.leads.length === 0 ? (
        <Panel className="flex flex-col items-start gap-1 p-6">
          <p className="m-0 font-semibold">No leads yet</p>
          <p className="m-0 text-sm text-ink-muted">Paste an event's link above, or find leads now. Leads appear when an event near you lists a meal you make.</p>
        </Panel>
      ) : (
        groups
          .filter(([, items]) => items.length)
          .map(([title, items]) => (
            <section key={title} className="flex flex-col gap-3">
              <h2 className="label m-0 text-xs">{title} · {items.length}</h2>
              {items.map((item) => <LeadCard key={item.lead.id} item={item} business={business} onChange={onChange} />)}
            </section>
          ))
      )}
    </>
  );
}

const DISTANCES = [3, 5, 10, 15, 25, 50];
/** Default when the owner hasn't chosen: keep in step with LEAD_RADIUS in netlify/lib/leads.mts. */
const DEFAULT_DISTANCE = 15;

/** How far away an event may be and still show here. Events past the delivery radius carry a warning. */
function LeadDistance({ business, onChange }: { business: Business; onChange: () => void }) {
  const [miles, setMiles] = useState(business.leadRadiusMiles ?? DEFAULT_DISTANCE);
  const [busy, setBusy] = useState(false);
  const choices = [...new Set([...DISTANCES, miles])].sort((a, b) => a - b);
  const choose = async (next: number) => {
    const before = miles;
    setMiles(next);
    setBusy(true);
    try {
      await api.decideLead({ action: "radius", businessId: business.id, miles: next });
      toast.success(`Showing events within ${next} mi`);
      onChange();
    } catch (e) {
      setMiles(before);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel as="div" className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4 text-sm">
      <HugeiconsIcon icon={Location01Icon} size={18} className="text-ink-muted" />
      <label htmlFor="lead-distance" className="font-semibold">Show events within</label>
      <select
        id="lead-distance"
        value={miles}
        disabled={busy}
        onChange={(e) => choose(Number(e.target.value))}
        className={cn(inputClass, "w-auto min-w-24")}
      >
        {choices.map((m) => <option key={m} value={m}>{m} mi</option>)}
      </select>
      <span className="text-ink-muted">
        of {business.location.label}. You deliver within {business.deliveryRadiusMiles} mi; events further away say so, so you can offer pickup or a delivery fee.
      </span>
    </Panel>
  );
}

/** What String is doing: each agent's browser tab live while a search runs, and the steps they took. */
function SearchLog({ run, running }: { run: LeadRun; running: boolean }) {
  const steps = [...(run.steps ?? [])].reverse();
  const agents = running ? (run.agents ?? []).filter((a) => a.watchUrl && (!a.watchUntil || Date.parse(a.watchUntil) > Date.now())) : [];
  const tag = (n?: number) => (n ? <span className="mr-1.5 rounded bg-neutral-bg px-1.5 py-0.5 text-xs font-semibold text-ink-muted">Agent {n}</span> : null);
  const list = (
    <ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
      {steps.map((step, i) => (
        <li key={`${step.at}-${i}`} className="flex flex-col">
          <span>{tag(step.agent)}{step.text}</span>
          {step.url && (
            <a href={step.url} target="_blank" rel="noreferrer" className="truncate text-xs text-ink-muted underline-offset-2 hover:underline">
              {step.url.replace(/^https?:\/\/(www\.)?/, "")}
            </a>
          )}
        </li>
      ))}
    </ol>
  );

  if (!running) {
    return (
      <Panel as="div" className="p-4">
        <details>
          <summary className="cursor-pointer text-sm font-semibold">
            What String did on the last search · {steps.length} steps{run.repeats ? ` · ${run.repeats} repeat pages not opened again` : ""}
          </summary>
          <div className="mt-3 max-h-80 overflow-y-auto">{list}</div>
        </details>
      </Panel>
    );
  }
  return (
    <Panel className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-up opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-up" />
        </span>
        <p className="m-0 font-semibold">{agents.length ? `Live: ${agents.length} String ${agents.length === 1 ? "agent" : "agents"} at work` : "String is searching"}</p>
      </div>
      {agents.length > 0 && (
        <div className={cn("grid gap-3", agents.length > 1 && "md:grid-cols-2", agents.length > 2 && "xl:grid-cols-3")}>
          {agents.map((a) => {
            const doing = steps.find((s) => s.agent === a.n);
            return (
              <figure key={a.n} className="m-0 flex min-w-0 flex-col gap-1.5">
                <iframe src={a.watchUrl} title={`String agent ${a.n}, live`} className="aspect-[1280/860] w-full rounded-md border border-line bg-neutral-bg" />
                <figcaption className="truncate text-xs text-ink-muted">{tag(a.n)}{doing?.text ?? "Waiting for work"}</figcaption>
              </figure>
            );
          })}
        </div>
      )}
      <div className="max-h-72 overflow-y-auto">{list}</div>
      <p className="m-0 text-xs text-ink-muted">Watch only: each agent reads the pages it opens here, and no page is opened twice. Nothing is sent to anyone.</p>
    </Panel>
  );
}

function AddLink({ businessId, onAdded }: { businessId: string; onAdded: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    try {
      await api.decideLead({ action: "add", businessId, url: url.trim() });
      toast.success("Read the page and drafted an email. Check it below.");
      setUrl("");
      onAdded();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel as="div" className="p-4">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1.5 text-sm">
          <span className="font-medium">Know an event? Paste its link</span>
          <input
            type="url"
            inputMode="url"
            placeholder="https://hack.nyueeg.org/"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={inputClass}
            aria-describedby="add-lead-hint"
          />
        </label>
        <Button type="submit" size="lg" disabled={busy || !url.trim()}>
          <HugeiconsIcon icon={Link01Icon} className="size-4" /> {busy ? "Reading the page…" : "Add lead"}
        </Button>
      </form>
      <p id="add-lead-hint" className="m-0 mt-1.5 text-xs text-ink-muted">Proof reads the date, place, headcount, meals and the public contact email from the page.</p>
    </Panel>
  );
}

function LeadCard({ item, business, onChange }: { item: LeadForBusiness; business: Business; onChange: () => void }) {
  const { lead, match } = item;
  const email = match.email;
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [to, setTo] = useState(email?.to ?? "");
  const [subject, setSubject] = useState(email?.subject ?? "");
  const [body, setBody] = useState(email?.body ?? "");
  const menu = new Map(business.menu.map((m) => [m.id, m]));
  const status = email?.status ?? "drafted";

  const act = async (action: "approve" | "decline" | "sent" | "edit" | "link") => {
    setBusy(true);
    try {
      await api.decideLead(action === "edit" ? { action, businessId: business.id, leadId: lead.id, subject, body, to } : { action, businessId: business.id, leadId: lead.id });
      if (action === "approve") toast.success(email?.to ? "Approved. Whop emailed them the invoice; now send your email too." : lead.contactPhone ? "Approved. Call them, and use the email as your notes." : "Approved. Copy it and send it through their page.");
      if (action === "sent") toast.success("Marked as sent.");
      if (action === "link") toast.success("Order link added. Whop emailed them the invoice; now send your email too.");
      if (action === "decline") toast("Declined. Nothing was sent.");
      setEditing(false);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel as="div" className={cn("flex flex-col gap-3 p-4 md:p-5", status === "declined" && "opacity-60")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <a href={lead.url} target="_blank" rel="noopener noreferrer" className="text-lg font-semibold">{lead.name}</a>
            {fromSocial(lead.url) && <Pill>From {fromSocial(lead.url)}</Pill>}
            <Pill tone="neutral">{KIND[lead.kind]}</Pill>
            {lead.sandbox && <SandboxTag />}
          </div>
          <p className="m-0 text-sm text-ink-muted">{lead.summary}</p>
        </div>
        <Pill tone={status === "drafted" ? "needs" : status === "declined" ? "neutral" : "done"}>
          {status === "drafted" ? "Draft" : status === "approved" ? "Approved" : status === "sent" ? "Sent" : "Declined"}
        </Pill>
      </div>

      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm">
        <li className="flex items-center gap-1.5"><HugeiconsIcon icon={Calendar03Icon} className="size-4 text-ink-muted" /> {dayRange(lead.startsAt, lead.endsAt)}</li>
        {lead.place && <li className="flex items-center gap-1.5"><HugeiconsIcon icon={Location01Icon} className="size-4 text-ink-muted" /> {lead.place}</li>}
        {lead.headcount && <li className="flex items-center gap-1.5"><HugeiconsIcon icon={UserGroupIcon} className="size-4 text-ink-muted" /> about {lead.headcount} people</li>}
        <li className="flex items-center gap-1.5"><HugeiconsIcon icon={Mail01Icon} className="size-4 text-ink-muted" /> {lead.contactEmail ?? "No email found"}</li>
        {lead.contactPhone && (
          <li className="flex items-center gap-1.5"><HugeiconsIcon icon={Call02Icon} className="size-4 text-ink-muted" /> <a href={`tel:${lead.contactPhone.replace(/\D/g, "")}`}>{lead.contactPhone}</a></li>
        )}
      </ul>
      {lead.contactSource && (
        <p className="m-0 text-xs text-ink-muted">
          Contact found on the {lead.contactSource.how}:{" "}
          <a href={lead.contactSource.url} target="_blank" rel="noopener noreferrer" className="break-all">{lead.contactSource.url.replace(/^https?:\/\/(www\.)?/, "")}</a>. Check it before you send.
        </p>
      )}
      {lead.meals.length > 0 && (
        <p className="m-0 text-sm"><span className="text-ink-muted">Meals on the schedule: </span>{lead.meals.map((m) => (m.at ? `${m.label}, ${whenNY(m.at)}` : m.label)).join(" · ")}</p>
      )}

      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink-muted">
        {match.reasons.map((r) => (
          <li key={r} className="flex items-center gap-1.5"><HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 shrink-0 text-down" /> {r[0].toUpperCase() + r.slice(1)}</li>
        ))}
        {match.warnings?.map((w) => (
          <li key={w} className="flex items-start gap-1.5 text-foreground"><HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0 text-up" /> {w}</li>
        ))}
      </ul>

      {email && (
        <div className="flex flex-col gap-2">
          {editing ? (
            <div className="flex flex-col gap-2">
              <label className="flex flex-col gap-1 text-sm"><span className="font-medium">To</span>
                <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="organiser@example.com" className={inputClass} />
              </label>
              <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Subject</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Email</span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={12}
                  className="w-full resize-y rounded-[12px] border border-input bg-background p-3 text-[15px] leading-[1.5] text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                />
              </label>
            </div>
          ) : (
            <div className="rounded-[14px] bg-surface-1 px-3.5 py-3 text-[15px] leading-[1.5]">
              <p className="m-0 text-sm text-ink-muted">To: {email.to ?? (lead.contactPhone ? `no email found: call ${lead.contactPhone}` : "no email found (send it through their page)")}</p>
              <p className="m-0 font-semibold">{email.subject}</p>
              <p className="m-0 mt-2 max-w-[52ch] whitespace-pre-line">{email.body}</p>
            </div>
          )}
          {email.items.length > 0 && (
            <p className="m-0 text-xs text-ink-muted">
              Quote: {email.items.map((i) => `${i.quantity} × ${menu.get(i.menuItemId)?.name ?? i.menuItemId}`).join(" · ")} · <span className="num">{money(email.totalCents)}</span>
            </p>
          )}
          {lead.sandbox || business.sandbox ? (
            <p className="m-0 flex items-start gap-1.5 text-sm">
              <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0 text-up" />
              {lead.sandbox ? "This event is made up: don't send it." : `${business.name}'s menu and prices are sandbox placeholders. Check them before you send this.`}
            </p>
          ) : null}
        </div>
      )}

      {email && status === "drafted" && (
        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button size="lg" disabled={busy || !subject.trim() || !body.trim()} onClick={() => act("edit")}>Save email</Button>
              <Button variant="ghost" disabled={busy} onClick={() => { setEditing(false); setTo(email.to ?? ""); setSubject(email.subject); setBody(email.body); }}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="lg" disabled={busy} onClick={() => act("approve")}>
                <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5" /> Approve email
              </Button>
              <Button variant="glass" disabled={busy} onClick={() => setEditing(true)}>
                <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" /> Edit
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => act("decline")}>Decline</Button>
            </>
          )}
        </div>
      )}

      {email && status === "approved" && (
        <div className="flex flex-wrap items-center gap-2">
          {email.to ? (
            <Button size="lg" asChild>
              <a href={mailto(email)}><HugeiconsIcon icon={Mail01Icon} className="size-5" /> Open in email</a>
            </Button>
          ) : lead.contactPhone ? (
            <Button size="lg" asChild>
              <a href={`tel:${lead.contactPhone.replace(/\D/g, "")}`}><HugeiconsIcon icon={Call02Icon} className="size-5" /> Call {lead.contactPhone}</a>
            </Button>
          ) : (
            <Button size="lg" onClick={() => window.open(lead.url, "_blank", "noopener")}>Open their page</Button>
          )}
          <Button
            variant="glass"
            onClick={() => {
              navigator.clipboard?.writeText(`${email.subject}\n\n${email.body}`);
              toast.success("Email copied.");
            }}
          >
            <HugeiconsIcon icon={Copy01Icon} className="size-4" /> Copy
          </Button>
          {email.to && !email.payUrl && <Button variant="glass" disabled={busy} onClick={() => act("link")}>Add order link</Button>}
          <Button variant="glass" disabled={busy} onClick={() => act("sent")}>I sent it</Button>
          <Button variant="ghost" disabled={busy} onClick={() => act("decline")}>Decline</Button>
        </div>
      )}

      {email?.status === "sent" && email.sentAt && <p className="m-0 text-sm text-ink-muted">Sent {ago(email.sentAt)}{email.to ? ` to ${email.to}` : ""}. Replies come to your own inbox.</p>}
    </Panel>
  );
}
