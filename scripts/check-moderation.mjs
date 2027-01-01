import { adminAccessToken } from "../lib/firebase/server.ts";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
if (process.env.VERCEL_ENV === "production") {
  const base = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL.replace(/\/$/, "");
  if (base !== "https://erprise-app-default-rtdb.firebaseio.com")
    throw Error("Unexpected database target");
  const headers = { Authorization: "Bearer " + (await adminAccessToken()) };
  const endpoint = base + "/.settings/rules.json";
  async function read() {
    const res = await fetch(endpoint, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error("Moderation rules check HTTP " + res.status);
    return (await res.json()).rules;
  }
  const original = await read(),
    proposed = JSON.parse(await readFile("database.rules.json", "utf8")).rules;
  const isProtected = (r) =>
    r[".read"] === false &&
    r[".write"] === false &&
    Object.keys(proposed).every((k) => isDeepStrictEqual(r[k], proposed[k]));
  if (!isProtected(original))
    throw Error(
      "Moderation rules have changed. Review the live Firebase rules before release.",
    );
  console.log(
    "Moderation policy verified against the live database. Root read/write denied. Participant access and staff-only fields enforced.",
  );
}
