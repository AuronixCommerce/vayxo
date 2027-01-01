import { createSign } from "node:crypto";
type VerifiedUser={uid:string;token:string};
let cachedAccessToken = "",
  cachedAccessTokenExpiry = 0;
const b64 = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");
export async function verifiedUser(req: Request): Promise<VerifiedUser | null> {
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
        signal:AbortSignal.timeout(9000), cache: "no-store",
      },
    );
    if (!r.ok) return null;
    const data = await r.json(),
      account = data.users?.[0];
    return account?.localId && account?.emailVerified && !account?.disabled
      ? { uid: String(account.localId), token }
      : null;
  } catch {
    return null;
  }
}
export async function adminAccessToken() {
  const now = Date.now();
  if (cachedAccessToken && cachedAccessTokenExpiry - now > 60_000)
    return cachedAccessToken;
  const email = process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !privateKey)
    throw new Error("Firebase Admin credentials are not configured");
  const issued = Math.floor(now / 1000),
    header = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    payload = b64(
      JSON.stringify({
        iss: email,
        sub: email,
        aud: "https://oauth2.googleapis.com/token",
        iat: issued,
        exp: issued + 3600,
        scope:
          "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
      }),
    ),
    unsigned = `${header}.${payload}`,
    signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(privateKey).toString("base64url")}`,
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal:AbortSignal.timeout(9000), cache: "no-store",
    });
  if (!response.ok) throw new Error("Unable to authenticate Firebase Admin");
  const data = await response.json();
  cachedAccessToken = String(data.access_token || "");
  cachedAccessTokenExpiry =
    now + Math.max(60, Number(data.expires_in) || 3600) * 1000;
  if (!cachedAccessToken)
    throw new Error("Firebase Admin access token missing");
  return cachedAccessToken;
}
