import { notFound, redirect } from "next/navigation";
import LastBite from "@/components/lastbite";
const routes = [
  "food",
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
}: {
  params: Promise<{ locale: string; path?: string[] }>;
}) {
  const { locale, path = [] } = await params;
  if (locale === "en") redirect("/" + path.join("/"));
  if (!routes.includes(locale)) notFound();
  return <LastBite path={[locale, ...path]} />;
}
