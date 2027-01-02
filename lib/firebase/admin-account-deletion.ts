import {randomUUID} from 'node:crypto';
import {cleanId,readData,changeData,databaseRequest,ServiceError,adminAccessToken} from './server';
import {removeVideoObject} from '../video-server';
import {advanceDeletion,validateDeletionTarget,assertSafeDeletionPatch,type Job} from './account-deletion';
import {evaluateDeletionReadiness,identityPermissions} from './account-deletion-readiness';
import {isVayroxProfile,isExclusiveMarker,parseAuthIdentity,assertExclusiveEligibility,type IdentityProof} from './account-deletion-eligibility';
import expectedRules from '../../database.rules.json';
export async function accountDeletionReadiness(){
 const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,database=process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
 return evaluateDeletionReadiness(process.env.VAYROX_ACCOUNT_DELETION_ENABLED==='true',project,database,expectedRules.rules,
  async()=>{const r=await databaseRequest('.settings/rules');return (await r.json()).rules;},
  async()=>{const r=await fetch('https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':testIamPermissions',{method:'POST',headers:{Authorization:'Bearer '+await adminAccessToken('iam'),'Content-Type':'application/json'},body:JSON.stringify({permissions:identityPermissions}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error('IAM probe unavailable');return (await r.json()).permissions;});
}
async function boundedRead(path:string,query=''){
 const r=await databaseRequest(path,'GET',undefined,{},query),size=Number(r.headers.get('content-length')||0),cap=2*1024*1024;
 if(size>cap||!r.body)throw new ServiceError(413,'Deletion read exceeds safe size.');
 const reader=r.body.getReader(),parts:Uint8Array[]=[];let total=0;
 try{while(true){const x=await reader.read();if(x.done)break;total+=x.value.byteLength;if(total>cap)throw new ServiceError(413,'Deletion read exceeds safe size.');parts.push(x.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
// Read only one exact uid. Do not retain, return or log provider data or email.
async function lookupIdentity(uid:string){
 const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;if(project!=='erprise-app')throw new ServiceError(503,'Identity eligibility unavailable.');
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts:lookup',{method:'POST',headers:{Authorization:'Bearer '+await adminAccessToken(true),'Content-Type':'application/json'},body:JSON.stringify({localId:[uid]}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!r.ok){const data=await r.json().catch(()=>null);if(data?.error?.message==='USER_NOT_FOUND')return null;throw new ServiceError(503,'Identity eligibility unavailable.');}
 return parseAuthIdentity(uid,await r.json());
}
async function verifyEligibility(uid:string,job?:Job):Promise<{proof:IdentityProof;identityPresent:boolean}>{
 const [profile,marker]=await Promise.all([readData('users/'+uid),readData('vayroxOnlyAccounts/'+uid)]);
 // Do not look up Auth identities for non-VAYROX or unverified profiles.
 if(!isVayroxProfile(uid,profile)||!isExclusiveMarker(uid,marker))throw new ServiceError(409,'This identity is shared, unverified, or unavailable for account deletion.');
 const [claim,identity]=await Promise.all([readData('usernames/'+profile.username),lookupIdentity(uid)]);
 const prior=job&&typeof job.identityFingerprint==='string'&&typeof job.enrollmentVerifiedAt==='number'?{identityFingerprint:job.identityFingerprint,enrollmentVerifiedAt:job.enrollmentVerifiedAt}:undefined;
 return {proof:assertExclusiveEligibility({uid,profile,claim,marker,identity,phase:job?.phase,prior}),identityPresent:identity!==null};
}
async function authMutation(uid:string,action:'update'|'delete',job:Job){
 const checked=await verifyEligibility(uid,job);
 // On a resumed auth phase, the original identity may have been deleted
 // before the checkpoint was written. Never send a fresh delete for an absent uid.
 if(!checked.identityPresent){if(action==='delete')return;throw new ServiceError(409,'Identity eligibility unavailable.');}
 const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;if(!project||!/^[-a-z0-9]+$/.test(project))throw new ServiceError(503,'Auth project unavailable.');
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts:'+action,{method:'POST',headers:{Authorization:'Bearer '+await adminAccessToken(true),'Content-Type':'application/json'},body:JSON.stringify({localId:uid,...(action==='update'?{disableUser:true}:{})}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
 if(r.ok)return;const data=await r.json().catch(()=>null);if(data?.error?.message==='USER_NOT_FOUND'&&action==='delete')return;throw new ServiceError(503,'Account identity update failed. Deletion is paused.');
}
async function releaseHandle(uid:string,handle:string){
 if(!/^[a-z0-9_]{3,20}$/.test(handle))throw new ServiceError(409,'Username record requires repair.');
 const path='usernames/'+handle,r=await databaseRequest(path,'GET',undefined,{'X-Firebase-ETag':'true'}),etag=r.headers.get('etag');if(await r.json()!==uid)return;if(!etag)throw new ServiceError(503,'Username release paused.');await databaseRequest(path,'DELETE',undefined,{'If-Match':etag});
}
export async function runAccountDeletion(actor:string,uid:string,confirmUid:unknown,reason:string){
 if(!(await accountDeletionReadiness()).ready)throw new ServiceError(503,'Account deletion prerequisites are not verified.');
 actor=cleanId(actor);uid=cleanId(uid);validateDeletionTarget(actor,uid,confirmUid,reason,process.env.VAYROX_ADMIN_UID?.trim());
 const J='accountDeletion/'+uid,r=await databaseRequest(J,'GET',undefined,{'X-Firebase-ETag':'true'}),old=await r.json() as Job|null,tag=r.headers.get('etag');if(!tag)throw new ServiceError(503,'Deletion state unavailable.');if(old?.phase==='complete')return{ok:true,complete:true,stage:'complete'};if((old?.leaseUntil||0)>Date.now())throw new ServiceError(409,'Deletion already running. Retry shortly.');
 const {proof}=await verifyEligibility(uid,old||undefined);const token=randomUUID(),job:Job=old||{phase:'disable',cursor:'',scan:0,actor,reason:reason.trim(),createdAt:Date.now(),...proof};let leased={...job,lease:token as string|null,leaseUntil:Date.now()+120000};await databaseRequest(J,'PUT',leased,{'If-Match':tag});
 try{
  const started=Date.now();
  for(let i=0;i<8;i++){
   await verifyEligibility(uid,leased);
   const output=await advanceDeletion(uid,leased,{read:boundedRead,removeVideo:removeVideoObject,authMutation:(id,action)=>authMutation(id,action,leased),releaseHandle,auditId:()=>Date.now()+'-'+randomUUID()});
   assertSafeDeletionPatch(output.changes);
   const check=await readData(J);if(check?.lease!==token||check.leaseUntil<=Date.now())throw new ServiceError(409,'Deletion lease expired. Retry.');
   const done=output.job.phase==='complete'||i===7||Date.now()-started>12000;
   const next={...output.job,lease:done?null:token,leaseUntil:done?0:leased.leaseUntil,updatedAt:Date.now()};
   await changeData({...output.changes,[J]:next});
   leased=next;
   if(done)return {ok:true,complete:next.phase==='complete',stage:next.phase};
  }
  throw new ServiceError(503,'Deletion paused. Retry to continue.');
 }catch(error){
  try{const state=await databaseRequest(J,'GET',undefined,{'X-Firebase-ETag':'true'}),current=await state.json(),etag=state.headers.get('etag');if(etag&&current?.lease===token)await databaseRequest(J,'PUT',{...current,lease:null,leaseUntil:0},{'If-Match':etag});}catch{}
  throw new ServiceError(503,'Deletion paused safely. Retry to continue.');
 }
}
