import LastBite from "@/components/lastbite";
import { initialPublicData } from "@/lib/public-server";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const values = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (typeof value === "string") query.set(key, value);
  return (
    <LastBite
      path={[]}
      initialData={await initialPublicData([], query.toString())}
    />
  );
}
