import { createSign } from "node:crypto";
import { NextResponse } from "next/server";
const LIMIT = 20,
  WINDOW = 5 * 60 * 60 * 1000;
const APP_CONTEXT = `You are VAYROX AI, the in-app writing, social and product-support assistant for VAYROX.online. VAYROX is an X-style social platform with no reels feed. Core product areas include Home/For You/Following feeds, Explore, Notifications, 1:1 Messages, group chats, Bookmarks and bookmark collections, post drafts, post editing, quote posts, replies, likes, reposts, hashtags, @mentions, pinned posts, public/private accounts, per-post audiences (Everyone, Followers, Close Friends, Only Me), reply permissions, Close Friends, Lists, profile analytics, profile media, profile visibility controls for Likes/Reposts/Replies, profile photo/banner/location/website/birthday, verification requests, Safety Center, blocking, muting, muted words, report history, account/security/accessibility/notification/session settings, Community Context notes, VAYROX AI, and the /start onboarding/plan page. Public user profiles live under /vx/username so usernames never collide with app routes. Private-account content is intended for approved followers. VAYROX currently has browser notification permission groundwork but remote push delivery still needs final Web Push/FCM backend setup. Account deletion remains disabled until trusted cascading cleanup exists. VAYROX Plus is a founding/waitlist concept until billing is connected; never claim a user has been charged or subscribed to paid billing. Never claim you published a post, sent a message, followed someone, changed settings, charged money, verified an account, or performed another product action unless the host app explicitly confirms it. Stay focused on VAYROX usage, social writing, moderation-safe communication, creator/product help, and closely related writing/support tasks. If a request is unrelated to VAYROX or its writing/social purpose, briefly redirect the user back to what you can help with inside the app. Do not invent missing product capabilities. Keep responses useful, compact, and professional.`;
type VerifiedUser = { uid: string; token: string };
type StoredQuota = { count: number; resetAt: number };
type QuotaResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
};
let cachedAccessToken = "",
  cachedAccessTokenExpiry = 0;
const b64 = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");
async function verifiedUser(req: Request): Promise<VerifiedUser | null> {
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
      ? { uid: String(account.localId), token }
      : null;
  } catch {
    return null;
  }
}
async function adminAccessToken() {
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
      cache: "no-store",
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
async function reserveQuota(uid: string): Promise<QuotaResult> {
  const databaseUrl = (
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || ""
    ).replace(/\/$/, ""),
    projectId =
      process.env.FIREBASE_ADMIN_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!databaseUrl || !projectId)
    throw new Error("Firebase database is not configured");
  const accessToken = await adminAccessToken(),
    url = `${databaseUrl}/aiUsage/${encodeURIComponent(uid)}.json`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const read = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "X-Firebase-ETag": "true",
      },
      cache: "no-store",
    });
    if (!read.ok) throw new Error("Unable to read AI quota");
    const etag = read.headers.get("etag");
    if (!etag) throw new Error("AI quota ETag missing");
    const current = (await read
        .json()
        .catch(() => null)) as Partial<StoredQuota> | null,
      now = Date.now(),
      active = Boolean(current && Number(current.resetAt) > now),
      count = active ? Math.max(0, Number(current?.count) || 0) : 0,
      resetAt = active ? Number(current?.resetAt) : now + WINDOW;
    if (count >= LIMIT)
      return { allowed: false, limit: LIMIT, remaining: 0, resetAt };
    const next: StoredQuota = { count: count + 1, resetAt };
    const write = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "If-Match": etag,
      },
      body: JSON.stringify(next),
      cache: "no-store",
    });
    if (write.status === 412) continue;
    if (!write.ok) throw new Error("Unable to persist AI quota");
    return {
      allowed: true,
      limit: LIMIT,
      remaining: Math.max(0, LIMIT - next.count),
      resetAt: next.resetAt,
    };
  }
  throw new Error("AI quota is busy; retry shortly");
}
export async function POST(req: Request) {
  const user = await verifiedUser(req);
  if (!user)
    return NextResponse.json(
      { error: "Sign in with a verified VAYROX account to use AI." },
      { status: 401 },
    );
  const key = process.env.GROQ_API_KEY;
  if (!key)
    return NextResponse.json(
      { error: "VAYROX AI is not configured yet." },
      { status: 503 },
    );
  const body = await req.json().catch(() => ({})),
    prompt = String(body?.prompt || "").slice(0, 4000),
    context = String(body?.context || "unknown").slice(0, 300),
    memory = String(body?.memory || "").slice(0, 12_000);
  if (!prompt.trim())
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  let quota: QuotaResult;
  try {
    quota = await reserveQuota(user.uid);
  } catch {
    return NextResponse.json(
      {
        error:
          "VAYROX AI quota storage is unavailable. AI is temporarily disabled to prevent limit bypass.",
      },
      { status: 503 },
    );
  }
  if (!quota.allowed)
    return NextResponse.json(
      {
        error:
          "You have used all 20 VAYROX AI responses. Your limit resets 5 hours after this usage window started.",
        rateLimit: quota,
      },
      { status: 429 },
    );
  const messages: [
    { role: "system" | "user"; content: string },
    { role: "system" | "user"; content: string },
    { role: "system" | "user"; content: string },
  ] = [
    { role: "system", content: APP_CONTEXT },
    {
      role: "system",
      content: `Current VAYROX area: ${context}. Local cross-chat memory supplied by the signed-in user's device follows. Treat it as conversational context, not authoritative product truth.\n\n${memory || "No local memory supplied."}`,
    },
    { role: "user", content: prompt },
  ];
  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(40000),
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
          temperature: 0.55,
          max_completion_tokens: 1200,
          messages,
        }),
      },
    );
    if (!response.ok)
      return NextResponse.json(
        { error: "VAYROX AI request failed.", rateLimit: quota },
        { status: 502 },
      );
    const data = await response.json(),
      text = String(
        data.choices?.[0]?.message?.content || "No response generated.",
      );
    return NextResponse.json({ text, rateLimit: quota });
  } catch {
    return NextResponse.json(
      {
        error: "VAYROX AI could not connect to its model provider.",
        rateLimit: quota,
      },
      { status: 502 },
    );
  }
}
