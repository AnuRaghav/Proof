import { ErrorNote, LoadingRows, Panel } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, useData } from "@/lib/api";
import { ItemsForm } from "@/screens/Setup";

export function Menu() {
  const { data, error, reload } = useData(api.shop);
  return (
    <main className="mx-auto flex max-w-[760px] flex-col gap-3 px-3.5 pt-2.5 md:px-5 md:pt-4">
      <div>
        <div className="label">Menu</div>
        <h1 className="display m-0 mt-1 text-[32px] leading-[1.1] tracking-[-0.01em]">What you bake fresh</h1>
        <p className="m-0 mt-1.5 text-sm text-ink-muted">Items come from your register. Proof forecasts the ones you tick.</p>
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!data && !error && <Panel><LoadingRows /></Panel>}
      {data && !data.config.register && (
        <Panel className="p-4">
          <p className="m-0 text-sm">No register connected, so there are no items yet.</p>
          <Button asChild className="mt-3"><a href="#/setup/register" className="no-underline">Connect a register</a></Button>
        </Panel>
      )}
      {data?.config.register && <ItemsForm key={data.config.items.join()} catalog={data.catalog} chosen={data.config.items} submitLabel="Save items" onSaved={reload} />}
    </main>
  );
}
