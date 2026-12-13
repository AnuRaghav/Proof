// Sign in with Whop, in the sidebar and the phone header. Hidden until the site has a Whop OAuth app.
import { useEffect } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/lib/business";
import { cn } from "@/lib/utils";

/** Whop sends a failed sign-in back as #/?signin=<why>: say why once, then tidy the address. */
function useSignInProblem() {
  useEffect(() => {
    const m = window.location.hash.match(/[?&]signin=([^&]+)/);
    if (!m) return;
    toast.error(decodeURIComponent(m[1]));
    history.replaceState(null, "", window.location.hash.replace(/[?&]signin=[^&]+/, "") || "#/");
  }, []);
}

export function WhopAccount({ compact, className }: { compact?: boolean; className?: string }) {
  const { session, signOut } = useBusiness();
  useSignInProblem();
  if (!session?.enabled) return null;
  if (!session.user)
    return (
      <a href={`/api/auth/login?next=${encodeURIComponent(window.location.hash || "#/")}`} className={cn("flex min-h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-semibold text-on-ink no-underline", className)}>
        {compact ? "Sign in" : "Sign in with Whop"}
      </a>
    );
  const name = session.user.name ?? (session.user.username ? `@${session.user.username}` : "Signed in");
  return (
    <div className={cn("flex min-h-11 items-center gap-2 text-sm", className)}>
      {!compact && <span className="min-w-0 flex-1 truncate" title={`Signed in with Whop as ${name}`}>{name}</span>}
      <button type="button" className="min-h-11 rounded-full px-3 text-ink-muted hover:bg-accent hover:text-foreground" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
}
