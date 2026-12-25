export function safeReturnPath(
  next: string | null,
  role: "consumer" | "seller" | "admin",
  origin: string,
) {
  const home =
    role === "admin" ? "/admin" : role === "seller" ? "/seller" : "/";
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    /[\u0000-\u0020\u007f\\]/.test(next)
  )
    return home;
  try {
    const url = new URL(next, origin);
    const decoded = decodeURIComponent(url.pathname);
    if (
      url.origin !== origin ||
      decoded.startsWith("//") ||
      /[\u0000-\u0020\u007f\\]/.test(decoded)
    )
      return home;
    const section = url.pathname.split("/")[1];
    if (
      [
        "login",
        "register",
        "verify-email",
        "check-email",
        "forgot-password",
        "reset-password",
      ].includes(section) ||
      url.pathname.startsWith("/admin/login")
    )
      return home;
    if (
      (role === "admin" && section !== "admin") ||
      (role === "seller" &&
        !["seller", "profile", "security", "notifications"].includes(
          section,
        )) ||
      (role === "consumer" && ["admin", "seller"].includes(section))
    )
      return home;
    return url.pathname + url.search;
  } catch {
    return home;
  }
}
