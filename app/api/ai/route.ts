import {allowedAccount,verifiedUser,adminAccessToken} from "@/lib/firebase/server";
import { NextResponse } from "next/server";
import {isPostIntent,postDraftRequest} from "@/lib/ai-actions";
import {askAuronixIntelligence,configuredAuronixConnection,AuronixConnectionError} from "@/lib/auronix-intelligence";
export const maxDuration=60;
import {AI_LIMIT as LIMIT,quotaStatus,isUnlimitedAiOwner,type StoredQuota} from "@/lib/ai-quota";
type QuotaResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  unlimited?:true;
};
async function reserveQuota(uid: string,unlimited=false): Promise<QuotaResult> {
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
      {count,resetAt}=quotaStatus(current,now);
    if (!unlimited && count >= LIMIT)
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
      remaining: unlimited?0:Math.max(0, LIMIT - next.count),
      resetAt: next.resetAt,...(unlimited?{unlimited:true as const}:{}),
    };
  }
  throw new Error("AI quota is busy; retry shortly");
}
export async function GET(req:Request){
 const user=await verifiedUser(req);if(!user)return NextResponse.json({error:"Sign in to use VAYROX AI."},{status:401});
 try{if(!await allowedAccount(user.uid))return NextResponse.json({error:"Account unavailable."},{status:403});
 const base=(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL||'').replace(/\/$/,'');if(!base)throw Error('No database');
 const accessToken=await adminAccessToken();const read=await fetch(`${base}/aiUsage/${encodeURIComponent(user.uid)}.json`,{headers:{Authorization:`Bearer ${accessToken}`},cache:'no-store'});if(!read.ok)throw Error('Quota unavailable');
 const {count,...normal}=quotaStatus(await read.json());const unlimited=isUnlimitedAiOwner(user,process.env.VAYROX_ADMIN_UID,process.env.VAYROX_AI_UNLIMITED_EMAIL);const rateLimit=unlimited?{...normal,allowed:true,unlimited:true,remaining:0}:normal;return NextResponse.json({rateLimit,serverNow:Date.now()},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:"Could not load your AI quota."},{status:503});}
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
  const unlimited=isUnlimitedAiOwner(user,process.env.VAYROX_ADMIN_UID,process.env.VAYROX_AI_UNLIMITED_EMAIL);
  try {
    if(!await allowedAccount(user.uid))return NextResponse.json({error:"Account unavailable."},{status:403});
    quota = await reserveQuota(user.uid,unlimited);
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
          "You have used all 40 VAYROX AI requests. Your limit resets 5 hours after this usage window started.",
        rateLimit: quota,serverNow:Date.now(),
      },
      { status: 429 },
    );
  const input={prompt:isPostIntent(prompt)?postDraftRequest(prompt):prompt,context,memory,...(unlimited?{ownerExempt:true}:{}),...(body?.webSearch===true?{webSearch:true}:{}),...(body?.newThread===true?{newThread:true}:{})};
  if(body?.stream===true){const encoder=new TextEncoder(),abort=new AbortController();let closed=false;const stop=()=>abort.abort(req.signal.reason);if(req.signal.aborted)stop();else req.signal.addEventListener('abort',stop,{once:true});const cleanup=()=>req.signal.removeEventListener('abort',stop);const stream=new ReadableStream<Uint8Array>({start(controller){const send=(e:unknown)=>{if(!closed&&!abort.signal.aborted)controller.enqueue(encoder.encode(JSON.stringify(e)+'\n'))};void(async()=>{try{send({type:'quota',rateLimit:quota,serverNow:Date.now()});const answer=await askAuronixIntelligence(input,key,abort.signal,fetch,event=>send({type:'status',...event}));send({type:'result',...answer,rateLimit:quota,serverNow:Date.now(),engine:'Auronix Intelligence'});}catch(e){const status=e instanceof AuronixConnectionError?e.status:502;send({type:'error',error:e instanceof AuronixConnectionError?e.message:'VAYROX AI could not complete the request.',status,rateLimit:quota,serverNow:Date.now()});}finally{cleanup();if(!closed){closed=true;controller.close()}}})();},cancel(){closed=true;abort.abort();cleanup()}});return new Response(stream,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'}});}
  try {
    const answer=await askAuronixIntelligence(input,key,req.signal);
    return NextResponse.json({...answer,rateLimit:quota,serverNow:Date.now(),engine:'Auronix Intelligence'});
  } catch(error) {
    if(error instanceof AuronixConnectionError)return NextResponse.json({error:error.message,rateLimit:quota,serverNow:Date.now()},{status:error.status,headers:error.retryAfter?{'Retry-After':error.retryAfter}:undefined});
    return NextResponse.json({error:'VAYROX AI could not complete the request.',rateLimit:quota,serverNow:Date.now()},{status:502});
  }
}
