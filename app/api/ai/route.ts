import {allowedAccount,verifiedUser,adminAccessToken} from "@/lib/firebase/server";
import { NextResponse } from "next/server";
import {askAuronixIntelligence,configuredAuronixConnection,AuronixConnectionError} from "@/lib/auronix-intelligence";
export const maxDuration=60;
const LIMIT = 20,
  WINDOW = 5 * 60 * 60 * 1000;
type StoredQuota = { count: number; resetAt: number };
type QuotaResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
};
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
  const key = process.env.VAYROX_AIO_SERVICE_TOKEN;
  if (!configuredAuronixConnection(key))
    return NextResponse.json(
      { error: "VAYROX AI is not connected to Auronix Intelligence yet." },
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
    if(!await allowedAccount(user.uid))return NextResponse.json({error:"Account unavailable."},{status:403});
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
  try {
    const text=await askAuronixIntelligence({prompt,context,memory},key,req.signal);
    return NextResponse.json({text,rateLimit:quota,engine:'Auronix Intelligence'});
  } catch(error) {
    if(error instanceof AuronixConnectionError)return NextResponse.json({error:error.message,rateLimit:quota},{status:error.status,headers:error.retryAfter?{'Retry-After':error.retryAfter}:undefined});
    return NextResponse.json({error:'VAYROX AI could not complete the request.',rateLimit:quota},{status:502});
  }
}
