// Track A owns this file. Background function (up to 15 min): searches one source.
// Called at /.netlify/functions/search-background with a JSON body { source: SourceKind }.

// To build (Track A): searchSource (string.mts) → toRequest (extract.mts) → skip URLs already
// saved → putItem("requests", …) with status "found" → record counts per source.
export default async (req: Request) => {
  const { source } = await req.json().catch(() => ({ source: undefined }));
  console.log(`search-background (${source ?? "no source"}): not built yet`);
};
