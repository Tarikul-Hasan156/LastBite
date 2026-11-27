"use client";
import { AuthProvider, useAuth } from "./auth";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  foods as initialFoods,
  type Food,
  type Claim,
  type DemoUser,
} from "./data";
export const money = (n: number | string | null) =>
  n !== null && Number(n) !== 0 ? `৳${n}` : "Free";
export const pickup = (f: Food) =>
  f.pickupStart && f.pickupEnd
    ? f.pickupStart + " – " + f.pickupEnd
    : `${Math.floor(f.end - 1)}:${f.end % 1 ? "30" : "00"} – ${Math.floor(f.end)}:${f.end % 1 ? "30" : "00"}`;
export type State = {
  foods: Food[];
  claims: Claim[];
  user: DemoUser | null;
  saved: string[];
  theme: string;
};
const initial: State = {
  foods: initialFoods,
  claims: [],
  user: null,
  saved: [],
  theme: "system",
};
let cached: State | undefined;
const listeners = new Set<() => void>();
function getSnapshot(): State {
  if (!cached) {
    try {
      const raw = localStorage.getItem("lastbite-demo-v1");
      cached = raw ? { ...initial, ...JSON.parse(raw), user: null } : initial;
    } catch {
      cached = initial;
    }
  }
  return cached || initial;
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
function update(fn: (s: State) => State) {
  cached = { ...fn(getSnapshot()), user: null };
  try {
    localStorage.setItem("lastbite-demo-v1", JSON.stringify(cached));
  } catch {
    console.warn("The demo could not save to browser storage.");
  }
  listeners.forEach((fn) => fn());
}
const Context = createContext<{
  state: State;
  update: typeof update;
  ready: boolean;
  notify: (text: string) => void;
  toast: string;
}>({ state: initial, update, ready: false, notify: () => {}, toast: "" });
const subscribeMounted = () => () => {};
export function DemoProvider({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <DemoDataProvider>{children}</DemoDataProvider>
    </AuthProvider>
  );
}
function DemoDataProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const state = useSyncExternalStore(subscribe, getSnapshot, () => initial);
  const ready = useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false,
  );
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!ready) return;
    const m = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        state.theme === "system" ? (m.matches ? "dark" : "light") : state.theme;
    };
    apply();
    m.addEventListener("change", apply);
    return () => m.removeEventListener("change", apply);
  }, [state.theme, ready]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Context.Provider
      value={{
        state: { ...state, user: auth.user },
        update,
        ready: ready && !auth.loading,
        notify: setToast,
        toast,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useDemo = () => useContext(Context);
export function remaining(food: Food, claims: Claim[]) {
  return Math.max(
    0,
    food.quantity -
      claims
        .filter((c) => c.food.id === food.id && c.status !== "cancelled")
        .reduce((s, c) => s + c.quantity, 0),
  );
}
