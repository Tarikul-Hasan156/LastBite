import { notFound, redirect } from "next/navigation";
import LastBite from "@/components/lastbite";
import { initialPublicData } from "@/lib/public-server";
const routes = [
  "explore",
  "browse",
  "food",
  "forgot-password",
  "reset-password",
  "security",
  "history",
  "reviews",
  "saved",
  "orders",
  "ticket",
  "seller",
  "admin",
  "login",
  "register",
  "profile",
  "notifications",
  "how-it-works",
  "terms",
  "shops",
  "verify-email",
  "check-email",
];
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  params: Promise<{ locale: string; path?: string[] }>;
}) {
  const { locale, path = [] } = await params;
  const values = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (typeof value === "string") query.set(key, value);
  if (locale === "en") redirect("/" + path.join("/"));
  if (!routes.includes(locale)) notFound();
  return (
    <LastBite
      path={[locale, ...path]}
      initialData={await initialPublicData([locale, ...path], query.toString())}
    />
  );
}
