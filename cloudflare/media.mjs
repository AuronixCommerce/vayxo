// Bind MEDIA to the private R2 bucket vayrox-media. VERIFY_KEY is a public SPKI key.
const origins = new Set(["https://www.vayrox.online", "https://vayrox.online"]);
const types = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};
const decode = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
function matches(data, ext) {
  const first = String.fromCharCode(...data.slice(0, 12));
  if (ext === "webp")
    return first.startsWith("RIFF") && first.slice(8) === "WEBP";
  if (ext === "gif") return /^GIF8[79]a/.test(first);
  if (ext === "png") return first.startsWith("\x89PNG\r\n\x1a\n");
  return data[0] === 255 && data[1] === 216 && data[2] === 255;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      key = url.pathname.slice(1);
    const origin = req.headers.get("Origin"),
      method = req.method;
    const cors = { Vary: "Origin", "X-Content-Type-Options": "nosniff" };
    if (origins.has(origin)) cors["Access-Control-Allow-Origin"] = origin;
    const reply = (status) => new Response(null, { status, headers: cors });
    if (
      !/^(?:posts\/[a-f0-9-]{36}\.(?:jpg|webp|png|gif)|brand\/[a-f0-9]{64}\.png)$/.test(
        key,
      )
    )
      return reply(404);
    const ext = key.split(".").pop(),
      mime = types[ext];
    if (method === "GET" || method === "HEAD") {
      const obj =
        method === "HEAD"
          ? await env.MEDIA.head(key)
          : await env.MEDIA.get(key);
      if (!obj) return reply(404);
      const headers = {
        ...cors,
        "Content-Type": mime,
        "Content-Length": String(obj.size),
        "Cache-Control": "public, max-age=86400, immutable",
        ETag: obj.httpEtag,
        "Content-Security-Policy": "default-src 'none'; sandbox",
      };
      return new Response(method === "GET" ? obj.body : null, { headers });
    }
    if (origin && !origins.has(origin)) return reply(403);
    if (method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "Access-Control-Allow-Methods": "PUT, GET, HEAD",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600",
        },
      });
    if (method !== "PUT") return reply(405);
    const exp = Number(url.searchParams.get("exp")),
      now = Math.floor(Date.now() / 1000);
    const size = Number(req.headers.get("Content-Length"));
    if (!Number.isSafeInteger(size) || size < 12 || size > 8388608)
      return reply(413);
    if (req.headers.get("Content-Type") !== mime) return reply(415);
    if (!Number.isSafeInteger(exp) || exp < now || exp > now + 330)
      return reply(403);
    try {
      const verifier = await crypto.subtle.importKey(
        "spki",
        decode(env.VERIFY_KEY),
        "Ed25519",
        false,
        ["verify"],
      );
      const sig = decode(url.searchParams.get("sig") || "");
      const data = new TextEncoder().encode([key, mime, size, exp].join("\n"));
      if (!(await crypto.subtle.verify("Ed25519", verifier, sig, data)))
        return reply(403);
    } catch {
      return reply(403);
    }
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length !== size || !matches(bytes, ext)) return reply(415);
    if (key.startsWith("brand/")) {
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      if (key !== "brand/" + hash + ".png") return reply(400);
    }
    const saved = await env.MEDIA.put(key, bytes, {
      httpMetadata: { contentType: mime },
      onlyIf: { etagDoesNotMatch: "*" },
    });
    return reply(saved ? 201 : 412);
  },
};
