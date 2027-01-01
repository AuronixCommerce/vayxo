import {isDeepStrictEqual} from 'node:util';
export const identityPermissions=['firebaseauth.users.update','firebaseauth.users.delete'] as const;
export type Readiness={ready:boolean;reason:'disabled'|'project-mismatch'|'rules-mismatch'|'iam-missing'|'legacy-shared-tickets'|'unavailable'|'ready'};
// The known extra legacy tickets rule is preserved by deployment tooling;
// it is not part of VAYROX's data model. Its public writes block deletion
// readiness until the owner separately approves hardening that namespace.
const LEGACY_TICKETS={'.indexOn':['email'],'.read':true,'.write':true};
export function rulesMatchKnownNamespaces(actual:unknown,expected:unknown):boolean{
 if(!actual||!expected||typeof actual!=='object'||typeof expected!=='object'||Array.isArray(actual)||Array.isArray(expected))return false;
 const a=actual as Record<string,unknown>,e=expected as Record<string,unknown>;
 if(a['.read']!==false||a['.write']!==false||e['.read']!==false||e['.write']!==false)return false;
 if(!Object.keys(e).every(k=>Object.hasOwn(a,k)&&isDeepStrictEqual(a[k],e[k])))return false;
 const extra=Object.keys(a).filter(k=>!Object.hasOwn(e,k));
 return extra.every(k=>k==='tickets'&&isDeepStrictEqual(a[k],LEGACY_TICKETS));
}
export function rulesMatchDeletionFence(actual:unknown,expected:unknown):boolean{
 return rulesMatchKnownNamespaces(actual,expected)&&!isDeepStrictEqual((actual as Record<string,unknown>).tickets,LEGACY_TICKETS);
}
export async function evaluateDeletionReadiness(enabled:boolean,project:string|undefined,database:string|undefined,expected:unknown,readRules:()=>Promise<unknown>,testIam:()=>Promise<unknown>):Promise<Readiness>{
 if(!enabled)return {ready:false,reason:'disabled'};
 if(project!=='erprise-app'||database?.replace(/\/$/,'')!=='https://erprise-app-default-rtdb.firebaseio.com')return {ready:false,reason:'project-mismatch'};
 try{
  const actual=await readRules();
  if(!rulesMatchKnownNamespaces(actual,expected))return {ready:false,reason:'rules-mismatch'};
  if(!rulesMatchDeletionFence(actual,expected))return {ready:false,reason:'legacy-shared-tickets'};
  const iam=await testIam();
  if(!Array.isArray(iam)||!identityPermissions.every(p=>iam.includes(p)))return {ready:false,reason:'iam-missing'};
  return {ready:true,reason:'ready'};
 }catch{return {ready:false,reason:'unavailable'};}
}
