// The post behind a request, as evidence for the owner: String's real screenshot when there is one,
// otherwise the post's own words. Never a mock-up of the platform.
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon, Camera01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CateringRequest } from "@/lib/api";
import { ago, foundWhere } from "@/lib/format";
import { cn } from "@/lib/utils";

type Post = Pick<CateringRequest, "id" | "source" | "text" | "postedAt" | "url" | "screenshotUrl" | "sandbox">;

const host = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Made-up sandbox posts have no page to open; real ones, sandbox or not, do. */
const isMadeUp = (url: string) => url.includes("sandbox.proof.example");

export function PostShot({ post, onCaptured, className }: { post: Post; onCaptured?: () => void; className?: string }) {
  const [busy, setBusy] = useState(false);

  const capture = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/shot?request=${encodeURIComponent(post.id)}`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? `The server answered ${res.status}.`);
      onCaptured?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <figure className={cn("m-0 flex flex-col gap-2", className)}>
      {post.screenshotUrl ? (
        <a href={post.screenshotUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[12px] border border-line bg-white">
          <img src={post.screenshotUrl} alt={`Screenshot of the post on ${host(post.url)}: ${post.text}`} className="block max-h-[420px] w-full object-cover object-top" loading="lazy" />
        </a>
      ) : (
        <blockquote className="m-0">
          <p className="m-0 text-[17px] leading-[1.45] [text-wrap:pretty]">“{post.text}”</p>
        </blockquote>
      )}
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span>
          Found {foundWhere[post.source]}{isMadeUp(post.url) ? "" : ` · ${host(post.url)}`} · {ago(post.postedAt)}
        </span>
        {isMadeUp(post.url) ? (
          <span>Made-up sandbox post, nothing to open</span>
        ) : (
          <a href={post.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-3 text-[13px] text-foreground transition-colors hover:bg-accent">
            Open the original post <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3.5" />
          </a>
        )}
        {!post.screenshotUrl && !post.sandbox && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={capture}>
            <HugeiconsIcon icon={Camera01Icon} /> {busy ? "Taking screenshot…" : "Take screenshot"}
          </Button>
        )}
      </figcaption>
    </figure>
  );
}
