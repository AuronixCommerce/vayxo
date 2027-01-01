import {createPrivateKey,sign} from 'node:crypto';
import {databaseRequest,ServiceError} from './firebase/server';
import {validVideoKey} from './video-policy';
export function mediaUrl(key:string){
 const origin=process.env.VAYROX_VIDEO_ORIGIN;
 if(!origin||!process.env.VAYROX_VIDEO_SIGNING_KEY)throw new ServiceError(503,'Video storage is not configured.');
 const base=new URL(origin);if(base.protocol!=='https:'||base.username||base.password)throw new ServiceError(503,'Video storage is not configured.');
 if(!validVideoKey(key))throw new ServiceError(400,'Invalid video.');return new URL('/'+key,base);
}
function signature(lines:(string|number)[]){
 const value=process.env.VAYROX_VIDEO_SIGNING_KEY;if(!value)throw new ServiceError(503,'Video storage unavailable.');
 return sign(null,Buffer.from(lines.join('\n')),createPrivateKey({key:Buffer.from(value,'base64'),format:'der',type:'pkcs8'})).toString('base64');
}
export function signedVideoUpload(key:string,type:string,size:number){
 const url=mediaUrl(key),publicUrl=url.href,exp=Math.floor(Date.now()/1000)+300;
 url.search=new URLSearchParams({exp:String(exp),sig:signature([key,type,size,exp])}).toString();return {uploadUrl:url.href,publicUrl,expiresIn:300};
}
export async function removeVideoObject(key:string,uid:string){
 if(!validVideoKey(key,uid))throw new ServiceError(400,'Invalid video owner.');const url=mediaUrl(key),exp=Math.floor(Date.now()/1000)+60;
 url.search=new URLSearchParams({exp:String(exp),sig:signature(['DELETE',key,exp])}).toString();
 const r=await fetch(url,{method:'DELETE',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw new ServiceError(503,'Video storage could not be updated. Please retry.');
}
export async function reserveVideoBudget(uid:string,bytes:number){
 const path='vayroxVideoBudget',day=new Date().toISOString().slice(0,10),limit=1024*1024*1024;
 for(let attempt=0;attempt<4;attempt++){
  const r=await databaseRequest(path,'GET',undefined,{'X-Firebase-ETag':'true'}),etag=r.headers.get('etag');if(!etag)throw new ServiceError(503,'Video quota storage unavailable.');
  const current=await r.json()||{},used=Number(current.bytes||0),active=current.day===day;
  const daily=active?Number(current.daily||0):0,users=active&&typeof current.users==='object'&&current.users?current.users:{},count=Number(users[uid]||0);
  if(!Number.isSafeInteger(used)||used<0||!Number.isSafeInteger(count)||!Number.isSafeInteger(daily))throw new ServiceError(503,'Video budget unavailable.');
  if(used+bytes>limit||daily>=10||count>=3)throw new ServiceError(429,'Video upload limit reached. Please try again later.');
  try{await databaseRequest(path,'PUT',{bytes:used+bytes,day,daily:daily+1,users:{...users,[uid]:count+1}},{'If-Match':etag});return;}catch(e){if(!(e instanceof ServiceError)||e.status!==409)throw e;}
 }
 throw new ServiceError(503,'Video quota busy. Please retry.');
}
