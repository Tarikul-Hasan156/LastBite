"use client";
import { createContext, useContext, type ReactNode } from "react";
export type PublicSeed = Record<string, unknown>;
const PublicData = createContext<PublicSeed>({});
export function PublicDataProvider({
  data,
  children,
}: {
  data: PublicSeed;
  children: ReactNode;
}) {
  return <PublicData.Provider value={data}>{children}</PublicData.Provider>;
}
export function usePublicSeed<T>(path: string | null) {
  return useContext(PublicData)[path || ""] as T | undefined;
}
