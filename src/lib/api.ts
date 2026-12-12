import { useCallback, useEffect, useState } from "react";
import type { Config } from "../../netlify/lib/config.mts";
import type { Item } from "../../netlify/lib/register.mts";
import type { currentReport } from "../../netlify/lib/report.mts";
import type { Update } from "../../netlify/lib/schema.mts";
import type { Sheet } from "../../netlify/lib/sheet.mts";

export type Report = Awaited<ReturnType<typeof currentReport>>;
export type Forecast = NonNullable<Report["forecast"]>;
export type CatalogItem = Omit<Item, "base"> & { last7: number };
export type ShopState = { config: Config; catalog: CatalogItem[]; importedDays: number };
export type HistoryData = { sheets: Sheet[]; baseline: { date: string; usual: number; sold: number }[] | null };
export type { Config, Sheet };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `The server answered ${res.status}. Try again in a moment.`);
  return body as T;
}

export const api = {
  report: () => request<Report>("/api/report"),
  shop: () => request<ShopState>("/api/shop"),
  history: () => request<HistoryData>("/api/history"),
  updateShop: (update: Update) =>
    request<ShopState>("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    }),
};

export function useData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    load().then(
      (data) => setState({ data, loading: false }),
      (e: Error) => setState((s) => ({ ...s, error: e.message, loading: false })),
    );
  }, [load]);
  useEffect(reload, [reload]);
  return { ...state, reload };
}
