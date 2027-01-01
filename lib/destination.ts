export function returnPath(value: string | null) {
  if (!value || !/^\/(?!\/)/.test(value) || /[\\\u0000-\u001f]/.test(value))
    return "/home";
  try {
    const url = new URL(value, "https://www.vayrox.online");
    if (
      url.origin !== "https://www.vayrox.online" ||
      /^\/(?:login|signup|verify-email|api|offline)(?:\/|$)/i.test(
        url.pathname,
      ) ||
      url.pathname === "/" ||
      url.pathname.startsWith("//")
    )
      return "/home";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/home";
  }
}
