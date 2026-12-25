export const discoveryFields = [
  "search",
  "category",
  "city",
  "area",
  "post_type",
  "max_price",
  "pickup_from",
  "pickup_to",
  "storage_type",
  "consume_within",
  "sort",
  "page",
] as const;
export function discoveryParams(raw: string) {
  const source = new URLSearchParams(raw),
    out = new URLSearchParams({
      limit: "20",
      page: source.get("page") || "1",
      sort: source.get("sort") || "",
    });
  for (const key of discoveryFields)
    if (source.get(key) && key !== "page" && key !== "sort")
      out.set(key, source.get(key)!);
  return out;
}
