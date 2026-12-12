export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

export const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "neutral");

export const timeNY = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

export const dayLabel = (date: string, style: "short" | "long" | "narrow" = "short") =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });

export const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export const hourLabel = (h: number) => (h === 12 ? "12p" : h > 12 ? `${h - 12}p` : `${h}a`);
export const hourLong = (h: number) => (h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`);

// Some school calendar entries arrive with HTML entities such as &ndash;.
export const decode = (s: string) =>
  s.replace(/&ndash;/g, "–").replace(/&mdash;/g, "—").replace(/&amp;/g, "&").replace(/&#39;/g, "'");

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 });

/** "Fri, Dec 18, 8:00 AM" in New York. */
export const whenNY = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

/** "22 min ago", "3 h ago", "4 days ago". */
export const ago = (iso: string, now = Date.now()) => {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
};

export const sourceLabel: Record<string, string> = {
  social_story: "story",
  social_post: "post",
  forum: "forum",
  web: "web",
  yelp: "Yelp",
  direct: "direct",
};

/** "found in a story", "found on the web", ... */
export const foundWhere: Record<string, string> = {
  social_story: "in a story",
  social_post: "in a post",
  forum: "on a forum",
  web: "on the web",
  yelp: "on Yelp",
  direct: "as a direct request",
};
