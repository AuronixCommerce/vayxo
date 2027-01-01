import { createHash, createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
export const runtime = "nodejs";
const enc = (v: string) =>
  encodeURIComponent(v).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const hmac = (key: Buffer | string, v: string) =>
  createHmac("sha256", key).update(v).digest();
async function verifiedUser(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""),
    apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!token || !apiKey) return null;
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
        cache: "no-store",
      },
    );
    if (!r.ok) return null;
    const data = await r.json(),
      account = data.users?.[0];
    return account?.localId && account?.emailVerified
      ? String(account.localId)
      : null;
  } catch {
    return null;
  }
}
export async function POST(req: Request) {
  const uid = await verifiedUser(req);
  if (!uid)
    return NextResponse.json(
      { error: "Sign in with a verified VAYROX account to upload images." },
      { status: 401 },
    );
  const body = await req.json().catch(() => ({})),
    type = String(body?.type || ""),
    size = Number(body?.size || 0),
    allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  if (!allowed.has(type))
    return NextResponse.json(
      { error: "Only JPG, PNG, WEBP, and GIF images are allowed." },
      { status: 400 },
    );
  if (!Number.isFinite(size) || size <= 0 || size > 8 * 1024 * 1024)
    return NextResponse.json(
      { error: "Image must be 8 MB or smaller." },
      { status: 400 },
    );
  const endpoint = process.env.S3_ENDPOINT,
    bucket = process.env.S3_BUCKET,
    accessKey = process.env.S3_ACCESS_KEY_ID,
    secret = process.env.S3_SECRET_ACCESS_KEY,
    region = process.env.S3_REGION || "auto",
    publicBase = process.env.S3_PUBLIC_URL;
  if (!endpoint || !bucket || !accessKey || !secret || !publicBase)
    return NextResponse.json(
      { error: "Use the project storage service.", fallback: "firebase" },
      { status: 503 },
    );
  const ext = (
      {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
      } as Record<string, string>
    )[type],
    key = `posts/${uid}/${randomUUID()}.${ext}`,
    endpointUrl = new URL(endpoint),
    basePath = endpointUrl.pathname.replace(/\/$/, ""),
    canonicalUri =
      `${basePath}/${enc(bucket)}/${key.split("/").map(enc).join("/")}`.replace(
        /^([^/])/,
        "/$1",
      ),
    now = new Date(),
    amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ""),
    dateStamp = amzDate.slice(0, 8),
    scope = `${dateStamp}/${region}/s3/aws4_request`,
    params: Record<string, string> = {
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Content-Sha256": "UNSIGNED-PAYLOAD",
      "X-Amz-Credential": `${accessKey}/${scope}`,
      "X-Amz-Date": amzDate,
      "X-Amz-Expires": "300",
      "X-Amz-SignedHeaders": "content-type;host",
    },
    canonicalQuery = Object.keys(params)
      .sort()
      .map((k) => `${enc(k)}=${enc(params[k])}`)
      .join("&"),
    canonicalHeaders = `content-type:${type}\nhost:${endpointUrl.host}\n`,
    canonicalRequest = `PUT\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\ncontent-type;host\nUNSIGNED-PAYLOAD`,
    stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${hash(canonicalRequest)}`,
    kDate = hmac(`AWS4${secret}`, dateStamp),
    kRegion = hmac(kDate, region),
    kService = hmac(kRegion, "s3"),
    kSigning = hmac(kService, "aws4_request"),
    signature = createHmac("sha256", kSigning)
      .update(stringToSign)
      .digest("hex"),
    uploadUrl = `${endpointUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
    publicUrl = `${publicBase.replace(/\/$/, "")}/${key.split("/").map(enc).join("/")}`;
  return NextResponse.json({ uploadUrl, publicUrl, key, expiresIn: 300 });
}
