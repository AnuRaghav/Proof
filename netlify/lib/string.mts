// String returns HTTP 200 even when the target site failed, so both statuses are checked.
export async function stringFetch(url: string): Promise<any> {
  const key = process.env.STRING_API_KEY;
  const res = await fetch("https://request.usestring.ai/v1/fetch", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key && { Authorization: `Bearer ${key}` }),
    },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`String ${res.status}: ${await res.text()}`);
  const page = await res.json();
  if (page.statusCode !== 200) throw new Error(`${url} returned ${page.statusCode}`);
  return page.data;
}
