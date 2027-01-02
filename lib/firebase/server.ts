import { createSign } from "node:crypto";
type VerifiedUser={uid:string;token:string;email:string};
const tokenCache = new Map<boolean|"iam",{token:string;expires:number}>();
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
      ? { uid: String(account.localId), token, email:String(account.email||"").toLowerCase() }
      : null;
  } catch {
    return null;
  }
}
export async function adminAccessToken(identity:boolean|"iam"=false) {
  const now = Date.now(), cached=tokenCache.get(identity);
  if (cached && cached.expires - now > 60_000) return cached.token;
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
          identity==="iam"?"https://www.googleapis.com/auth/iam.test":"https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email"+(identity?" https://www.googleapis.com/auth/identitytoolkit":""),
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
  const token=String(data.access_token || "");
  if(!token)throw new Error("Firebase Admin access token missing");
  tokenCache.set(identity,{token,expires:now+Math.max(60,Number(data.expires_in)||3600)*1000});
  return token;
}

// Server only. Identity is taken exclusively from the validated Firebase session.
export class ServiceError extends Error {
  status:number;
  constructor(status:number,message:string){super(message);this.status=status}
}
export function cleanId(x:unknown){
 if(typeof x!=="string"||!/^[-A-Za-z0-9_]{1,280}$/.test(x)||["constructor","prototype","__proto__"].includes(x))throw new ServiceError(400,"Invalid record identifier.");
 return x;
}
export async function databaseRequest(path:string, method="GET", body?:unknown,extra:Record<string,string>={},query=""){
 const base=process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.replace(/\/$/,"");
 if(!base)throw new ServiceError(503,"Database unavailable.");
 const res=await fetch(base+"/"+path+".json"+query,{method,headers:{Authorization:"Bearer "+await adminAccessToken(),"Content-Type":"application/json",...extra},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"error"});
 if(res.status===412)throw new ServiceError(409,"This record changed. Refresh before trying again.");
 if(!res.ok)throw new ServiceError(503,"Database request failed. Try again.");
 return res
}
export async function readData(path:string,query=""){return (await databaseRequest(path,"GET",undefined,{},query)).json()}
export async function changeData(changes:Record<string,unknown>){await databaseRequest("","PATCH",changes,{},"?print=silent")}
export async function allowedAccount(uid:string){
 const id=cleanId(uid),[p,deletion]=await Promise.all([readData("users/"+id),readData("accountDeletion/"+id)]);
 return p?.uid===uid&&!p.suspended&&!deletion
}
