// String Browser (docs.usestring.ai/string-browser): a cloud Chrome tab that String runs, with a live view
// anyone holding its watch link can open. The lead search reads pages in it so the owner can watch.
// Talks the Chrome DevTools Protocol over Node's own WebSocket: no Playwright needed for open-and-read.

const API = "https://browser.usestring.ai/v1";

type Session = { id: string; cdpUrl: string; watchUrl?: string; watchUrlExpiresAt?: string };
type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

export type BrowserPage = { url: string; html: string };
export type LiveBrowser = {
  id: string;
  /** Read-only live view of the tab, for an iframe. Lasts an hour or until the session ends. */
  watchUrl?: string;
  watchUntil?: string;
  /** Opens `url` in the watched tab and returns the page's HTML once it loads. One page at a time. */
  open(url: string): Promise<BrowserPage | null>;
  close(): Promise<void>;
};

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.STRING_API_KEY}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(`String Browser ${res.status}: ${body?.detail ?? body?.message ?? body?.error ?? res.statusText}`);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

/** A minimal CDP connection: send commands (to the browser or one attached tab) and wait for events. */
class Cdp {
  private next = 1;
  private pending = new Map<number, Pending>();
  private waiters: { method: string; sessionId?: string; done: (params: any) => void }[] = [];
  private ws: WebSocket;
  private closed = false;
  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      } else if (msg.method) {
        this.waiters = this.waiters.filter((w) => {
          if (w.method !== msg.method || (w.sessionId && w.sessionId !== msg.sessionId)) return true;
          w.done(msg.params);
          return false;
        });
      }
    });
    ws.addEventListener("close", () => {
      this.closed = true;
      for (const p of this.pending.values()) p.reject(new Error("String Browser closed the connection"));
      this.pending.clear();
    });
  }

  static open(url: string): Promise<Cdp> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const timer = setTimeout(() => { ws.close(); reject(new Error("String Browser didn't answer")); }, 30_000);
      ws.addEventListener("open", () => { clearTimeout(timer); resolve(new Cdp(ws)); }, { once: true });
      ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Couldn't connect to String Browser")); }, { once: true });
    });
  }

  send<T = any>(method: string, params: object = {}, sessionId?: string, timeoutMs = 30_000): Promise<T> {
    const id = this.next++;
    if (this.closed) return Promise.reject(new Error("String Browser closed the connection"));
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timed out`)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
    });
  }

  /** Resolves with the event's params, or null after `timeoutMs`. */
  event(method: string, sessionId: string | undefined, timeoutMs: number): Promise<any | null> {
    return new Promise((resolve) => {
      const waiter = { method, sessionId, done: (p: any) => { clearTimeout(timer); resolve(p); } };
      const timer = setTimeout(() => { this.waiters = this.waiters.filter((w) => w !== waiter); resolve(null); }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  close() {
    this.ws.close();
  }
}

/** How long one page may take to load before its HTML is read as it stands. */
const LOAD_WAIT = 15_000;

/**
 * Starts a String Browser session and attaches to its tab. `timeout` caps the session's life (String ends it
 * then, so a crashed run can't leave it running). Throws if String Browser can't start one.
 */
export async function openLiveBrowser(timeout = "14m"): Promise<LiveBrowser> {
  const session = await api<Session>("/sessions", { method: "POST", body: JSON.stringify({ timeout, idle: "2m" }) });
  const end = () => api(`/sessions/${session.id}`, { method: "DELETE" }).catch(() => {});
  let cdp: Cdp;
  let tab: string;
  try {
    cdp = await Cdp.open(session.cdpUrl);
    const { targetInfos } = await cdp.send<{ targetInfos: { targetId: string; type: string }[] }>("Target.getTargets");
    const page = targetInfos.find((t) => t.type === "page");
    const targetId = page?.targetId ?? (await cdp.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" })).targetId;
    ({ sessionId: tab } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true }));
    await cdp.send("Page.enable", {}, tab);
  } catch (e) {
    await end();
    throw e;
  }

  // One page at a time: the live view shows one tab, so opens wait their turn.
  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;
  const read = async (url: string): Promise<BrowserPage | null> => {
    if (closed) return null;
    const loaded = cdp.event("Page.loadEventFired", tab, LOAD_WAIT);
    const nav = await cdp.send<{ errorText?: string }>("Page.navigate", { url }, tab);
    if (nav.errorText) return null;
    await loaded;
    const { result } = await cdp.send<{ result: { value?: { url: string; html: string } } }>(
      "Runtime.evaluate",
      { expression: "({ url: location.href, html: document.documentElement.outerHTML })", returnByValue: true },
      tab,
    );
    return result.value?.html ? result.value : null;
  };

  return {
    id: session.id,
    watchUrl: session.watchUrl,
    watchUntil: session.watchUrlExpiresAt,
    open(url) {
      const turn = queue.then(() => read(url)).catch((e: Error) => {
        console.warn(`String Browser couldn't open ${url}:`, e.message);
        return null;
      });
      queue = turn;
      return turn;
    },
    async close() {
      closed = true;
      cdp.close();
      await end();
    },
  };
}
