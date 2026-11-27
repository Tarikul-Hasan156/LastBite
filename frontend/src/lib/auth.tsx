"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
export type SessionUser = {
  reference?: string;
  email?: string;
  id: number;
  name: string;
  role: "consumer" | "seller" | "admin";
  email_verified: boolean;
  seller_verification?: string;
  verified: boolean;
};
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
let csrf: string | null = null;
let csrfFlight: Promise<string> | null = null;
async function csrfToken() {
  if (csrf) return csrf;
  if (!csrfFlight)
    csrfFlight = fetch("/api/v1/auth/csrf", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok)
          throw new ApiError(
            r.status,
            "UNAVAILABLE",
            "Authentication is temporarily unavailable.",
          );
        const data = await r.json();
        csrf = data.csrf_token;
        return csrf as string;
      })
      .finally(() => {
        csrfFlight = null;
      });
  return csrfFlight;
}
export async function authRequest<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  attempt = 0,
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  const headers: Record<string, string> = { ...extraHeaders };
  if (method !== "GET") {
    headers["X-CSRF-Token"] = await csrfToken();
    if (!(body instanceof FormData))
      headers["Content-Type"] = "application/json";
  }
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      503,
      "UNAVAILABLE",
      "Unable to connect. Please try again.",
    );
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "UNAVAILABLE",
      "Authentication is temporarily unavailable.",
    );
  }
  if (!response.ok) {
    if (data.error?.code === "CSRF_REJECTED") {
      csrf = null;
      if (attempt === 0)
        return authRequest<T>(path, body, method, 1, extraHeaders);
    }
    throw new ApiError(
      response.status,
      data.error?.code || "REQUEST_FAILED",
      data.error?.message || "The request could not be completed.",
    );
  }
  return data;
}
let refreshFlight: Promise<{ user: SessionUser }> | null = null;
export async function currentSession() {
  try {
    return await authRequest<{ user: SessionUser }>("/me");
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    if (!refreshFlight)
      refreshFlight = authRequest<{ user: SessionUser }>(
        "/auth/refresh",
        {},
      ).finally(() => {
        refreshFlight = null;
      });
    return refreshFlight;
  }
}
const Context = createContext<{
  user: SessionUser | null;
  loading: boolean;
  reload: () => Promise<void>;
  login: (
    identifier: string,
    password: string,
    admin: boolean,
  ) => Promise<SessionUser>;
  logout: () => Promise<void>;
}>({
  user: null,
  loading: true,
  reload: async () => {},
  login: async () => {
    throw Error("Authentication unavailable");
  },
  logout: async () => {},
});
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      const data = await currentSession();
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
    const refresh = () => {
      void reload();
    };
    window.addEventListener("focus", refresh);
    const channel = new BroadcastChannel("lastbite-auth");
    channel.onmessage = refresh;
    return () => {
      window.removeEventListener("focus", refresh);
      channel.close();
    };
  }, [reload]);
  const broadcast = () => {
    const c = new BroadcastChannel("lastbite-auth");
    c.postMessage("changed");
    c.close();
  };
  return (
    <Context.Provider
      value={{
        user,
        loading,
        reload,
        login: async (identifier, password, admin) => {
          const data = await authRequest<{ user: SessionUser }>(
            admin ? "/admin/auth/login" : "/auth/login",
            { identifier, password },
          );
          setUser(data.user);
          broadcast();
          return data.user;
        },
        logout: async () => {
          await authRequest("/auth/logout", {});
          setUser(null);
          broadcast();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
