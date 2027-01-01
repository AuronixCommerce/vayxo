import { readFile } from "node:fs/promises";
import { createHash, createPrivateKey, sign } from "node:crypto";
const origin = process.env.VAYROX_MEDIA_ORIGIN,
  key = process.env.VAYROX_MEDIA_SIGNING_KEY;
if (process.env.VERCEL_ENV === "production" && origin && key) {
  const bytes = await readFile("public/vayrox.png");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const path = "brand/" + hash + ".png",
    url = new URL("/" + path, origin);
  const options = { signal: AbortSignal.timeout(24000), redirect: "error" };
  const headers = { Origin: "https://www.vayrox.online" };
  const expires = Math.floor(Date.now() / 1000) + 300;
  const sig = sign(
    null,
    Buffer.from([path, "image/png", bytes.length, expires].join("\n")),
    createPrivateKey({
      key: Buffer.from(key, "base64"),
      format: "der",
      type: "pkcs8",
    }),
  ).toString("base64");
  const ticket = new URL(url);
  ticket.search = new URLSearchParams({ exp: String(expires), sig });
  const preflight = await fetch(ticket, {
    ...options,
    method: "OPTIONS",
    headers: {
      ...headers,
      "Access-Control-Request-Method": "PUT",
      "Access-Control-Request-Headers": "content-type",
    },
  });
  if (preflight.headers.get("access-control-allow-origin") !== headers.Origin)
    throw Error("R2 CORS check failed " + preflight.status);
  const probe = await fetch(url, {
    ...options,
    method: "PUT",
    headers: { ...headers, "Content-Type": "image/png" },
    body: bytes,
  });
  if (probe.status !== 403)
    throw Error("R2 unsigned request check failed " + probe.status);
  const save = await fetch(ticket, {
    ...options,
    method: "PUT",
    headers: { ...headers, "Content-Type": "image/png" },
    body: bytes,
  });
  if (![201, 412].includes(save.status))
    throw Error("R2 publish failed " + save.status);
  const result = await fetch(url, options);
  if (
    !result.ok ||
    createHash("sha256")
      .update(new Uint8Array(await result.arrayBuffer()))
      .digest("hex") !== hash
  )
    throw Error("R2 readback failed");
  console.log(
    "VAYROX R2 verified: CORS, unsigned rejection, signed logo PUT " +
      save.status +
      ", byte-identical GET.",
  );
}
