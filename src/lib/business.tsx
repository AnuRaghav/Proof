// Which business the owner app is showing. No sign-in yet, so the app has a switcher;
// the choice is kept in localStorage. Shared file: tracks may add to it.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, useData, type BusinessList, type Session } from "@/lib/api";

type Summary = BusinessList["businesses"][number];
type Ctx = {
  businessId: string | null;
  business: Summary | null;
  businesses: Summary[];
  setBusinessId: (id: string) => void;
  refresh: () => Promise<void>;
  /** Sign in with Whop: off (enabled false) until the site has a Whop OAuth app. */
  session: Session | null;
  signOut: () => Promise<void>;
  error?: string;
};

const BusinessContext = createContext<Ctx>({ businessId: null, business: null, businesses: [], setBusinessId: () => {}, refresh: async () => {}, session: null, signOut: async () => {} });
const KEY = "proof.business";

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [businesses, setBusinesses] = useState<Summary[]>([]);
  const [businessId, setId] = useState<string | null>(() => localStorage.getItem(KEY));
  const [error, setError] = useState<string>();

  /** Reloads the list, e.g. after a business is created or renamed. */
  const refresh = useCallback(
    () =>
      api.businesses().then(
        ({ businesses }) => {
          setBusinesses(businesses);
          // Keep the saved choice if it still exists, otherwise the first business.
          setId((id) => (id && businesses.some((b) => b.id === id) ? id : (businesses[0]?.id ?? null)));
        },
        (e: Error) => setError(e.message),
      ),
    [],
  );
  useEffect(() => void refresh(), [refresh]);

  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => void api.session().then(setSession, () => setSession({ enabled: false })), []);
  const signOut = useCallback(async () => {
    setSession(await api.signOut());
    await refresh();
  }, [refresh]);

  const setBusinessId = useCallback((id: string) => {
    localStorage.setItem(KEY, id);
    setId(id);
  }, []);

  const business = businesses.find((b) => b.id === businessId) ?? null;
  return <BusinessContext.Provider value={{ businessId: business?.id ?? null, business, businesses, setBusinessId, refresh, session, signOut, error }}>{children}</BusinessContext.Provider>;
}

export const useBusiness = () => useContext(BusinessContext);

/** useData for the business being shown. Pass a stable function, such as api.requests. */
export function useBusinessData<T>(load: (businessId: string) => Promise<T>) {
  const { businessId } = useBusiness();
  const fn = useCallback(() => (businessId ? load(businessId) : new Promise<T>(() => {})), [businessId, load]);
  return useData(fn);
}
