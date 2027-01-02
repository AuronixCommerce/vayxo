import {isDeepStrictEqual} from 'node:util';
export const identityPermissions=['firebaseauth.users.get','firebaseauth.users.update','firebaseauth.users.delete'] as const;
export type Readiness={ready:boolean;reason:'disabled'|'project-mismatch'|'rules-mismatch'|'iam-missing'|'legacy-shared-tickets'|'unavailable'|'ready'};
// Legacy support records are shared with Auronix. The approved policy keeps
// them server-only and retains the email index and adds owner UID indexes without changing their data.
const LEGACY_TICKETS={'.indexOn':['email'],'.read':true,'.write':true};
const SERVER_TICKETS={'.indexOn':['email','sellerUid','uid'],'.read':false,'.write':false};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
export function rulesMatchKnownNamespaces(actual:unknown,expected:unknown):boolean{
 if(!object(actual)||!object(expected))return false;
 return actual['.read']===false&&actual['.write']===false&&expected['.read']===false&&expected['.write']===false&&isDeepStrictEqual(actual,expected);
}
export function rulesMatchDeletionFence(actual:unknown,expected:unknown):boolean{
 return object(expected)&&isDeepStrictEqual(expected.tickets,SERVER_TICKETS)&&rulesMatchKnownNamespaces(actual,expected);
}
function hasLegacyPublicTickets(actual:unknown,expected:unknown):boolean{
 return object(actual)&&object(expected)&&isDeepStrictEqual(actual.tickets,LEGACY_TICKETS)&&isDeepStrictEqual(expected.tickets,SERVER_TICKETS)&&rulesMatchKnownNamespaces({...actual,tickets:SERVER_TICKETS},expected);
}
export async function evaluateDeletionReadiness(enabled:boolean,project:string|undefined,database:string|undefined,expected:unknown,readRules:()=>Promise<unknown>,testIam:()=>Promise<unknown>):Promise<Readiness>{
 if(!enabled)return {ready:false,reason:'disabled'};
 if(project!=='erprise-app'||database?.replace(/\/$/,'')!=='https://erprise-app-default-rtdb.firebaseio.com')return {ready:false,reason:'project-mismatch'};
 try{
  const actual=await readRules();
  if(hasLegacyPublicTickets(actual,expected))return {ready:false,reason:'legacy-shared-tickets'};
  if(!rulesMatchDeletionFence(actual,expected))return {ready:false,reason:'rules-mismatch'};
  const iam=await testIam();
  if(!Array.isArray(iam)||!identityPermissions.every(p=>iam.includes(p)))return {ready:false,reason:'iam-missing'};
  return {ready:true,reason:'ready'};
 }catch{return {ready:false,reason:'unavailable'};}
}
