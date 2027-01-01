import {adminAccessToken} from "../lib/firebase/server.ts";
import {readFile} from "node:fs/promises";
import {isDeepStrictEqual} from "node:util";
if(process.env.VERCEL_ENV==="production"){
 const base=process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL.replace(/\/$/,"");
 if(base!=="https://erprise-app-default-rtdb.firebaseio.com")throw Error("Unexpected database target");
 const headers={Authorization:"Bearer "+await adminAccessToken()};
 const endpoint=base+"/.settings/rules.json";
 async function read(){
  const res=await fetch(endpoint,{headers,cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error("Moderation rules check HTTP "+res.status);
  return (await res.json()).rules
 }
 const original=await read(), proposed=JSON.parse(await readFile("database.rules.json","utf8")).rules;
 const isProtected=r=>r[".read"]===false && r[".write"]===false && Object.keys(proposed).every(k=>isDeepStrictEqual(r[k],proposed[k]));
 if(!isProtected(original)){
   if(original[".read"]!==true||original[".write"]!==true||Object.keys(original).length!==3)throw Error("Firebase policy changed, stopping");
   const other=Object.keys(original).find(k=>!k.startsWith('.')&&!k.startsWith('$'));
   if(!other)throw Error("Unexpected Firebase configuration");
   const next={...proposed};
   if(!Object.hasOwn(proposed,other)){
     // Keep the one unrelated namespace's preexisting effective policy.
     Object.defineProperty(next,other,{value:{...original[other],".read":original[".read"],".write":original[".write"]},enumerable:true})
   } else if (Object.keys(original[other]).some(k=>k!==".indexOn"))throw Error("Existing per-path rules need review");
   if(!isDeepStrictEqual(original,await read()))throw Error("Firebase policy changed during preflight");
   const result=await fetch(endpoint,{method:"PUT",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({rules:next}),signal:AbortSignal.timeout(12000)});
   if(!result.ok){const problem=await result.json().catch(()=>({}));console.error("Moderation policy rejected",result.status,String(problem.error).slice(0,300));throw Error("Moderation policy rejected")}
 }
 if(!isProtected(await read()))throw Error("Moderation rules verification failed");
 console.log("Moderation policy verified against the live database. Root read/write denied. Participant access and staff-only fields enforced.");
}
