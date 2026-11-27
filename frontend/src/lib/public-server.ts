import "server-only";
import { discoveryParams } from "./discovery-query";
import type { PublicSeed } from "./public-data";
export async function initialPublicData(
  path: string[],
  query = "",
): Promise<PublicSeed> {
  const data: PublicSeed = {
    __renderYear: new Date().getFullYear(),
    ...(path.length === 0 || path[0] === "explore" || path[0] === "browse"
      ? { __discoveryQuery: query }
      : {}),
  };
  const routes =
    path.length === 0 || path[0] === "explore" || path[0] === "browse"
      ? ["/posts?" + discoveryParams(query).toString()]
      : path[0] === "food" && /^\d+$/.test(path[1] || "")
        ? ["/posts/" + path[1]]
        : [];
  const origin = process.env.API_ORIGIN || "http://127.0.0.1:8080";
  await Promise.all(
    routes.map(async (route) => {
      try {
        // No cookies, authorization or user-supplied host are forwarded to the API.
        const response = await fetch(origin + "/api/v1" + route, {
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) return;
        const value = await response.json();
        if (
          value.post &&
          (value.post.status !== "live" ||
            value.post.remaining_quantity < 1 ||
            Date.parse(value.post.pickup_end) <= Date.now())
        )
          return;
        data[route] = value;
      } catch {
        /* Client revalidation provides the existing safe retry/error state. */
      }
    }),
  );
  return data;
}
