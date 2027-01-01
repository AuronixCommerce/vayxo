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
      const matches=Object.keys(expected).filter(k=>isDeepStrictEqual(expected[k],r[k]));
      console.log("Moderation rules match count",matches.length,"of",Object.keys(expected).length,"users",matches.includes("users"),"root writes denied",!r[".write"],"messages",matches.includes("messages"),"additional paths",Object.keys(r).filter(k=>!(k in expected)).length);
    }
  }catch{console.warn("Moderation rules check unavailable")}
}
