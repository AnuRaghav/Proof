// Typed reads and writes over Netlify Blobs, with zod schemas for every model type.
// Server only: imports @netlify/blobs. The browser imports types from model.mts instead.
// Shared file: tracks may add to it, not rename or remove (BUILD_PLAN.md, "Contracts").
import { getStore } from "@netlify/blobs";
import { z } from "zod";
import type { Ad, Business, CateringRequest, Draft, Lead, Match, MenuItem, Order, OrderThread, Outcome, Activity } from "./model.mts";

const id = z.string().min(1);
const when = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Not a date-time");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const cents = z.number().int().nonnegative();

export const SourceKindSchema = z.enum(["social_post", "social_story", "forum", "web", "yelp", "direct"]);

export const MenuItemSchema = z.object({
  id,
  name: z.string().min(1),
  priceCents: cents,
  serves: z.number().int().positive(),
  noticeHours: z.number().nonnegative(),
  diets: z.array(z.string()),
});

export const PromoCodeSchema = z.object({
  channel: z.enum(["leads", "posts"]),
  code: z.string().min(1),
  percentOff: z.number().int().min(1).max(100),
  whopId: z.string().optional(),
});

export const BusinessSchema = z.object({
  id,
  name: z.string().min(1),
  cuisines: z.array(z.string()),
  location: z.object({ lat: z.number(), lng: z.number(), label: z.string() }),
  deliveryRadiusMiles: z.number().nonnegative(),
  leadRadiusMiles: z.number().positive().max(100).optional(),
  menu: z.array(MenuItemSchema),
  minOrderCents: cents,
  minNoticeHours: z.number().nonnegative(),
  blockedDates: z.array(date),
  whopCompanyId: z.string().optional(),
  ownerWhopUserIds: z.array(z.string().min(1)).optional(),
  deposit: z.object({ percent: z.number().int().min(1).max(99), fromCents: cents }).optional(),
  promoCodes: z.array(PromoCodeSchema).optional(),
  ownerPhone: z.string().optional(),
  socials: z.object({ instagram: z.string(), facebook: z.string(), x: z.string(), threads: z.string() }).partial().optional(),
  autopilot: z
    .object({
      on: z.boolean(),
      maxOrderCents: z.number().int().min(0).max(10_000_000),
      approveReplies: z.boolean(),
      confirmOrders: z.boolean(),
      answerQuestions: z.boolean(),
      onSince: when.optional(),
    })
    .optional(),
  sandbox: z.boolean(),
});

const lineItems = z.array(z.object({ menuItemId: id, quantity: z.number().int().positive() }));

export const DraftSchema = z.object({
  id: id.optional(),
  message: z.string(),
  items: lineItems,
  totalCents: cents,
  paymentUrl: z.string().optional(),
  status: z.enum(["drafted", "approved", "sent", "declined"]),
  approvedBy: z.enum(["app", "text", "autopilot"]).optional(),
  decidedAt: when.optional(),
});

export const MatchSchema = z.object({
  businessId: id,
  score: z.number().min(0).max(1),
  reasons: z.array(z.string()),
  warnings: z.array(z.string()).optional(),
  draft: DraftSchema.optional(),
});

export const CateringRequestSchema = z.object({
  id,
  source: SourceKindSchema,
  url: z.string(),
  postedAt: when,
  foundAt: when,
  text: z.string(),
  screenshotUrl: z.string().optional(),
  wants: z.object({
    food: z.string().optional(),
    headcount: z.number().int().positive().optional(),
    eventAt: when.optional(),
    place: z.string().optional(),
    diets: z.array(z.string()),
    budgetCents: cents.optional(),
  }),
  score: z.number().min(0).max(1),
  status: z.enum(["found", "matched", "skipped", "expired"]),
  matches: z.array(MatchSchema),
  fromPage: z.object({ adId: id.optional() }).optional(),
  sandbox: z.boolean().optional(),
});

export const OrderSchema = z.object({
  id,
  requestId: id,
  businessId: id,
  items: lineItems,
  totalCents: cents,
  eventAt: when,
  fulfilment: z.enum(["pickup", "delivery"]),
  whopPaymentId: z.string(),
  whopUserId: z.string().optional(),
  whopMemberId: z.string().optional(),
  buyerPhone: z.string().optional(),
  buyerUserId: z.string().optional(),
  buyerTextedAt: when.optional(),
  whopPaymentMethodId: z.string().optional(),
  status: z.enum(["paid", "ready", "done", "refunded"]),
  deposit: z
    .object({
      cents,
      balance: z.object({
        cents,
        status: z.enum(["due", "scheduled", "sent", "paid", "past_due", "void"]),
        invoiceId: z.string().optional(),
        chargeAt: when.optional(),
        dueAt: when.optional(),
        payUrl: z.string().optional(),
        paidAt: when.optional(),
        paymentId: z.string().optional(),
      }),
    })
    .optional(),
  refundedCents: cents.optional(),
  dispute: z
    .object({ id: z.string(), status: z.string(), reason: z.string().optional(), amountCents: cents, evidenceDueAt: when.optional(), inquiry: z.boolean().optional() })
    .optional(),
  promo: z.object({ code: z.string(), channel: z.enum(["leads", "posts"]) }).optional(),
  source: SourceKindSchema,
  paidAt: when.optional(),
  adId: id.optional(),
  sandbox: z.boolean().optional(),
});

export const OutcomeSchema = z.object({
  id,
  requestId: id,
  businessId: id,
  source: SourceKindSchema,
  result: z.enum(["paid", "declined", "expired", "no_reply"]),
  totalCents: cents.optional(),
  at: when,
  sandbox: z.boolean().optional(),
});

export const AdSchema = z.object({
  id,
  businessId: id,
  platform: z.enum(["instagram", "facebook", "x", "threads"]),
  weekOf: date,
  text: z.string().min(1),
  items: lineItems,
  why: z.array(z.string()),
  orderUrl: z.string(),
  status: z.enum(["drafted", "approved", "posted", "skipped"]),
  createdAt: when,
  decidedAt: when.optional(),
  postedAt: when.optional(),
  postUrl: z.string().optional(),
  sandbox: z.boolean().optional(),
});

export const ActivitySchema = z.object({
  id,
  businessId: id,
  at: when,
  kind: z.enum(["approved", "held", "confirmed", "answered", "handed_off"]),
  text: z.string().min(1),
  href: z.string().optional(),
  needsYou: z.boolean().optional(),
  resolved: z.boolean().optional(),
  sandbox: z.boolean().optional(),
});

export const LeadSchema = z.object({
  id,
  kind: z.enum(["hackathon", "conference", "race", "sports", "school", "office", "community", "other"]),
  name: z.string().min(1),
  url: z.string(),
  foundAt: when,
  foundBy: z.enum(["search", "link"]),
  startsAt: when.optional(),
  endsAt: when.optional(),
  place: z.string().optional(),
  headcount: z.number().int().positive().optional(),
  meals: z.array(z.object({ label: z.string().min(1), at: when.optional() })),
  organizer: z.string().optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().optional(),
  contactSource: z.object({ url: z.string(), how: z.enum(["event page", "organiser's page", "organiser's website", "web search"]), checkedAt: when }).optional(),
  summary: z.string(),
  score: z.number().min(0).max(1),
  status: z.enum(["found", "matched", "skipped", "expired"]),
  matches: z.array(
    z.object({
      businessId: id,
      score: z.number().min(0).max(1),
      reasons: z.array(z.string()),
      warnings: z.array(z.string()).optional(),
      email: z
        .object({
          to: z.string().email().optional(),
          subject: z.string(),
          body: z.string(),
          items: lineItems,
          totalCents: cents,
          status: z.enum(["drafted", "approved", "sent", "declined"]),
          decidedAt: when.optional(),
          sentAt: when.optional(),
          payUrl: z.string().optional(),
          draftId: id.optional(),
        })
        .optional(),
    }),
  ),
  sandbox: z.boolean().optional(),
});

export const OrderThreadSchema = z.object({
  id,
  businessId: id,
  messages: z.array(z.object({ from: z.enum(["owner", "buyer"]), text: z.string().min(1).max(5000), at: when })),
  sandbox: z.literal(true),
});

/**
 * Setup edits: any Business field except id and sandbox. Owners and Whop promo ids are set by the server
 * (sign-in, and making the codes in Whop), so Setup sends `firstOrderPercentOff` instead of codes.
 */
export const BusinessUpdateSchema = BusinessSchema.omit({ id: true, sandbox: true, ownerWhopUserIds: true, promoCodes: true })
  .extend({ deposit: BusinessSchema.shape.deposit.nullable(), firstOrderPercentOff: z.number().int().min(0).max(50).optional() })
  .partial()
  .strict();

// Fails to compile if a schema and its model type drift apart.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameTypes: [
  Same<z.infer<typeof MenuItemSchema>, MenuItem>,
  Same<z.infer<typeof BusinessSchema>, Business>,
  Same<z.infer<typeof DraftSchema>, Draft>,
  Same<z.infer<typeof MatchSchema>, Match>,
  Same<z.infer<typeof CateringRequestSchema>, CateringRequest>,
  Same<z.infer<typeof OrderSchema>, Order>,
  Same<z.infer<typeof OutcomeSchema>, Outcome>,
  Same<z.infer<typeof AdSchema>, Ad>,
  Same<z.infer<typeof LeadSchema>, Lead>,
  Same<z.infer<typeof OrderThreadSchema>, OrderThread>,
] = [true, true, true, true, true, true, true, true, true, true];
void sameTypes;

const schemas = {
  businesses: BusinessSchema,
  requests: CateringRequestSchema,
  orders: OrderSchema,
  outcomes: OutcomeSchema,
  ads: AdSchema,
  leads: LeadSchema,
  messages: OrderThreadSchema,
  activity: ActivitySchema,
};

export type StoreName = keyof typeof schemas;
export type StoredType = { businesses: Business; requests: CateringRequest; orders: Order; outcomes: Outcome; ads: Ad; leads: Lead; messages: OrderThread; activity: Activity };

const blobs = (name: StoreName) => getStore({ name, consistency: "strong" });

/** One item by id, or null if there is none. Throws if what is stored doesn't fit the schema. */
export async function getItem<N extends StoreName>(name: N, id: string): Promise<StoredType[N] | null> {
  const raw = await blobs(name).get(id, { type: "json" });
  return raw == null ? null : (schemas[name].parse(raw) as StoredType[N]);
}

/** Every item in a store. Fine for demo-sized stores; add paging before real volume. */
export async function listItems<N extends StoreName>(name: N): Promise<StoredType[N][]> {
  const { blobs: entries } = await blobs(name).list();
  const items: (StoredType[N] | null)[] = await Promise.all(entries.map((entry) => getItem(name, entry.key)));
  return items.filter((item) => item !== null) as StoredType[N][];
}

/** Validates, then saves under item.id. */
export async function putItem<N extends StoreName>(name: N, item: StoredType[N]): Promise<StoredType[N]> {
  const valid = schemas[name].parse(item) as StoredType[N];
  await blobs(name).setJSON(valid.id, valid);
  return valid;
}

export async function deleteItem(name: StoreName, id: string) {
  await blobs(name).delete(id);
}

/** Removes everything in a store (used by re-seeding). */
export async function clearStore(name: StoreName) {
  const { blobs: entries } = await blobs(name).list();
  await Promise.all(entries.map((entry) => blobs(name).delete(entry.key)));
}

/** The request holding the draft with this id, and the match it sits in. */
export async function findDraft(draftId: string): Promise<{ request: CateringRequest; match: Match & { draft: Draft } } | null> {
  for (const request of await listItems("requests")) {
    const match = request.matches.find((m) => m.draft?.id === draftId);
    if (match?.draft) return { request, match: match as Match & { draft: Draft } };
  }
  return null;
}

// ---- Post screenshots (binary, so outside the JSON stores above) ----

const shots = () => getStore({ name: "shots", consistency: "strong" });

/** Saves a request's post screenshot under the request id. */
export async function putShot(requestId: string, bytes: Uint8Array, contentType: string) {
  await shots().set(requestId, new Blob([new Uint8Array(bytes)], { type: contentType }), { metadata: { contentType } });
}

/** A request's post screenshot, or null. */
export async function getShot(requestId: string): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  const found = await shots().getWithMetadata(requestId, { type: "arrayBuffer" });
  return found ? { data: found.data, contentType: String(found.metadata.contentType ?? "image/jpeg") } : null;
}
