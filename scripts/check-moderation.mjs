import {adminAccessToken} from "../lib/firebase/server.ts";
import {readFile} from "node:fs/promises";
import {isDeepStrictEqual} from "node:util";
if(process.env.VERCEL_ENV==="production"){
  try {
    const base=process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL.replace(/\/$/,"");
    const res=await fetch(base+"/.settings/rules.json",{headers:{Authorization:"Bearer "+await adminAccessToken()},signal:AbortSignal.timeout(10000)});
    if(!res.ok)console.warn("Moderation rules check HTTP "+res.status);
    else{
      const r=(await res.json()).rules;
      const expected=JSON.parse(await readFile("database.rules.json","utf8")).rules;
      const summary=v=>v==null?"absent":typeof v==="boolean"?String(v):v==="auth != null"?"signed-in":String(v).includes("now <")?"time-bound":String(v)==="false"?"denied":String(v)==="true"?"open":"other";
      console.log("Moderation rules scope",JSON.stringify({keys:Object.keys(r).length,read:summary(r[".read"]),write:summary(r[".write"]),users:!!r.users,unknownRootKeys:Object.keys(r).filter(k=>!(k in expected)).map(k=>k.startsWith(".")?"config":k.startsWith("$")?"wildcard":"other").slice(0,6)}));
      const matches=Object.keys(expected).filter(k=>isDeepStrictEqual(expected[k],r[k]));
      console.log("Moderation rules match count",matches.length,"of",Object.keys(expected).length,"users",matches.includes("users"),"root writes denied",!r[".write"],"messages",matches.includes("messages"),"additional paths",Object.keys(r).filter(k=>!(k in expected)).length);
    }
  }catch{console.warn("Moderation rules check unavailable")}
}
