import {createHash} from 'node:crypto';
import {DeletePostError} from './delete-owned-post.ts';
const key=(x:unknown):x is string=>typeof x==='string'&&/^[-A-Za-z0-9_]{1,280}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const record=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const fields=new Set(['uid','username','displayName','bio','avatarUrl','bannerUrl','website','location','birthday','createdAt','accountVisibility','role','suspended','suspendedUntil','verified','verificationBadge','verificationType']);
const limit=(v:unknown,n:number)=>typeof v==='string'&&v.length<=n;
export function isVayroxProfile(uid:string,p:unknown):p is Record<string,unknown>&{uid:string;username:string;displayName:string}{
 if(!key(uid)||!record(p)||!Object.keys(p).every(k=>fields.has(k))||p.uid!==uid||typeof p.username!=='string'||!/^[a-z0-9_]{3,20}$/.test(p.username)||typeof p.displayName!=='string'||!p.displayName.trim()||p.displayName.length>60)return false;
 if(typeof p.createdAt!=='number'||!Number.isSafeInteger(p.createdAt)||p.createdAt<=0)return false;
 if(p.role!==undefined&&p.role!=='user')return false;
 if(p.accountVisibility!==undefined&&p.accountVisibility!=='public'&&p.accountVisibility!=='private')return false;
 if(p.verificationBadge!==undefined&&p.verificationBadge!=='issued-v2')return false;
 if(p.verificationType!==undefined&&p.verificationType!=='person')return false;
 for(const [k,max] of [['bio',160],['avatarUrl',2048],['bannerUrl',2048],['website',120],['location',80],['birthday',32]] as const)if(p[k]!==undefined&&!limit(p[k],max))return false;
 for(const b of ['suspended','verified'])if(p[b]!==undefined&&typeof p[b]!=='boolean')return false;
 if(p.suspendedUntil!==undefined&&(!Number.isSafeInteger(p.suspendedUntil)||Number(p.suspendedUntil)<0))return false;
 return true;
}
export type ExclusiveMarker={uid:string;app:'vayrox';exclusive:true;version:1;source:'manual-verified-vayrox-exclusive';verifiedAt:number;identityFingerprint:string};
export function isExclusiveMarker(uid:string,m:unknown):m is ExclusiveMarker{
 return record(m)&&Object.keys(m).every(k=>['uid','app','exclusive','version','source','verifiedAt','identityFingerprint'].includes(k))&&m.uid===uid&&m.app==='vayrox'&&m.exclusive===true&&m.version===1&&m.source==='manual-verified-vayrox-exclusive'&&typeof m.verifiedAt==='number'&&Number.isSafeInteger(m.verifiedAt)&&m.verifiedAt>0&&m.verifiedAt<=Date.now()&&typeof m.identityFingerprint==='string'&&/^[a-f0-9]{64}$/.test(m.identityFingerprint);
}
export type AuthIdentity={fingerprint:string;disabled:boolean;hasCustomClaims:boolean};
export function parseAuthIdentity(uid:string,payload:unknown):AuthIdentity|null{
 if(!key(uid)||!record(payload))throw new DeletePostError(503,'Identity eligibility unavailable.');
 if(payload.users===undefined&&payload.kind==='identitytoolkit#GetAccountInfoResponse')return null;
 if(!Array.isArray(payload.users)||payload.users.length>1)throw new DeletePostError(503,'Identity eligibility unavailable.');
 if(!payload.users.length)return null;
 const user=payload.users[0];if(!record(user)||user.localId!==uid||typeof user.createdAt!=='string'||!/^[1-9][0-9]{9,15}$/.test(user.createdAt)||(user.disabled!==undefined&&typeof user.disabled!=='boolean'))throw new DeletePostError(503,'Identity eligibility unavailable.');
 let hasCustomClaims=false;
 if(user.customAttributes!==undefined&&user.customAttributes!==''){
  if(typeof user.customAttributes!=='string')throw new DeletePostError(503,'Identity eligibility unavailable.');
  let claims;try{claims=JSON.parse(user.customAttributes)}catch{throw new DeletePostError(503,'Identity eligibility unavailable.');}
  if(!record(claims))throw new DeletePostError(503,'Identity eligibility unavailable.');
  hasCustomClaims=Object.keys(claims).length>0;
 }
 return {fingerprint:createHash('sha256').update(uid+'\n'+user.createdAt).digest('hex'),disabled:user.disabled===true,hasCustomClaims};
}
export type IdentityProof={identityFingerprint:string;enrollmentVerifiedAt:number};
type Eligibility={uid:string;profile:unknown;claim:unknown;marker:unknown;identity:AuthIdentity|null;phase?:string;prior?:IdentityProof};
export function assertExclusiveEligibility({uid,profile,claim,marker,identity,phase,prior}:Eligibility):IdentityProof{
 const fail=():never=>{throw new DeletePostError(409,'This identity is shared, unverified, or unavailable for account deletion.');};
 if(!isVayroxProfile(uid,profile)||!isExclusiveMarker(uid,marker))return fail();
 // A previously verified job must still be tied to the same trusted marker.
 const afterAuth=phase==='release';
 if(phase&&(!prior||prior.identityFingerprint!==marker.identityFingerprint||prior.enrollmentVerifiedAt!==marker.verifiedAt))return fail();
 if(!afterAuth&&claim!==uid)return fail();
 // The release stage can be resumed after the original handle was released.
 // Never touch a handle claimed by another uid; the release function uses CAS.
 if(afterAuth){if(identity!==null)return fail();}
 else if(identity===null){if(phase!=='auth')return fail();}
 else if(identity.hasCustomClaims||identity.fingerprint!==marker.identityFingerprint||(phase&&phase!=='disable'&&!identity.disabled))return fail();
 return {identityFingerprint:marker.identityFingerprint,enrollmentVerifiedAt:marker.verifiedAt};
}
export function memberDirectoryCandidateIds(usernames:unknown,jobs:unknown):string[]{
 const ids=new Set<string>();
 if(record(usernames))for(const [handle,uid] of Object.entries(usernames))if(/^[a-z0-9_]{3,20}$/.test(handle)&&key(uid))ids.add(uid);
 if(record(jobs))for(const [uid,job] of Object.entries(jobs))if(key(uid)&&record(job)&&job.phase==='release'&&typeof job.identityFingerprint==='string')ids.add(uid);
 return [...ids];
}
export function memberDirectoryState(uid:string,profile:unknown,claim:unknown,marker:unknown,job:unknown):{visible:boolean;deletionEligible:boolean}{
 if(!isVayroxProfile(uid,profile))return {visible:false,deletionEligible:false};
 const release=record(job)&&job.phase==='release'&&typeof job.identityFingerprint==='string';
 if(claim!==uid&&!release)return {visible:false,deletionEligible:false};
 const eligible=isExclusiveMarker(uid,marker)&&(!record(job)||(job.phase!=='complete'&&job.identityFingerprint===marker.identityFingerprint&&job.enrollmentVerifiedAt===marker.verifiedAt));
 return {visible:true,deletionEligible:eligible};
}
