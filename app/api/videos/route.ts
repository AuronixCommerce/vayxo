import {randomUUID} from 'node:crypto';
import {verifiedUser,readData,changeData,databaseRequest,cleanId,ServiceError} from '@/lib/firebase/server';
import {validVideoUpload,validVideoKey,VIDEO_TYPES} from '@/lib/video-policy';
import {mediaUrl,signedVideoUpload,reserveVideoBudget,removeVideoObject} from '@/lib/video-server';
export const runtime='nodejs';export const maxDuration=60;
const reply=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Authorization'}});
type Ticket={uid:string;key:string;type:string;size:number;duration:number;createdAt:number;status:'reserved'|'publishing'|'published'|'discarded';postId?:string};
export async function POST(req:Request){
 try{
  if(req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Invalid origin.'},403);
  const user=await verifiedUser(req);if(!user)return reply({error:'Sign in with a verified account.'},401);
  const uid=cleanId(user.uid),profile=await readData('users/'+uid);if(profile?.uid!==uid||profile.suspended)return reply({error:'Account unavailable.'},403);
  const body=await req.json().catch(()=>null);if(!body||typeof body!=='object')return reply({error:'Invalid request.'},400);
  if(body.action==='ticket'){
   if(profile.accountVisibility==='private')return reply({error:'Video uploads are public. Private accounts can still create text posts.'},403);
   if(!validVideoUpload(body))return reply({error:'Choose an MP4 video up to 20 MB and 35 seconds.'},400);
   const id=randomUUID(),key=`videos/${uid}/${id}.${VIDEO_TYPES[body.type]}`,signed=signedVideoUpload(key,body.type,body.size);
   await reserveVideoBudget(uid,body.size);
   const ticket:Ticket={uid,key,type:body.type,size:body.size,duration:body.duration,createdAt:Date.now(),status:'reserved'};
   await changeData({['vayroxVideoUploads/'+uid+'/'+id]:ticket});return reply({ticket:id,...signed});
  }
  if(body.action!=='publish'&&body.action!=='discard')return reply({error:'Unknown action.'},400);
  const id=cleanId(body.ticket),path='vayroxVideoUploads/'+uid+'/'+id;
  const read=await databaseRequest(path,'GET',undefined,{'X-Firebase-ETag':'true'}),etag=read.headers.get('etag'),ticket=await read.json() as Ticket|null;
  if(!ticket||ticket.uid!==uid||!validVideoKey(ticket.key,uid)||!etag)return reply({error:'Video upload unavailable.'},404);
  if(ticket.status==='published'&&body.action==='publish')return reply({ok:true,postId:ticket.postId});
  if(ticket.status!=='reserved')return reply({error:'This upload has already been processed.'},409);
  if(body.action==='discard'){
   await databaseRequest(path,'PUT',{...ticket,status:'publishing'},{'If-Match':etag});
   try{await removeVideoObject(ticket.key,uid);await changeData({[path+'/status']:'discarded'});return reply({ok:true});}catch(e){await changeData({[path+'/status']:'reserved'}).catch(()=>{});throw e;}
  }
  if(profile.accountVisibility==='private')return reply({error:'Video uploads are public. Switch to a public account to publish this video.'},403);
  if(Date.now()-ticket.createdAt>30*60*1000)return reply({error:'Upload ticket expired. Discard this upload and select the video again.'},410);
  const caption=typeof body.caption==='string'?body.caption.trim():'';if(!caption||caption.length>280)return reply({error:'Enter a caption of 1–280 characters.'},400);
  const publicUrl=mediaUrl(ticket.key).href,head=await fetch(publicUrl,{method:'HEAD',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  const actualDuration=Number(head.headers.get('x-vayrox-video-duration'));if(!validVideoUpload({type:ticket.type,size:ticket.size,duration:actualDuration}))return reply({error:'Video must be valid MP4 and no longer than 35 seconds.'},409);
  if(!head.ok||head.headers.get('content-type')!==ticket.type||Number(head.headers.get('content-length'))!==ticket.size)return reply({error:'Uploaded video could not be verified. Try uploading again.'},409);
  await databaseRequest(path,'PUT',{...ticket,status:'publishing'},{'If-Match':etag});
  try{
   const latest=await readData('users/'+uid);if(latest?.uid!==uid||latest.suspended||latest.accountVisibility==='private')throw new ServiceError(403,'Account does not allow public videos.');
   const post={authorId:uid,authorName:latest.displayName,username:latest.username,text:caption,createdAt:Date.now(),counts:{likes:0,replies:0,reposts:0,views:0},isPrivate:false,videoKey:ticket.key,videoUrl:publicUrl,videoType:ticket.type,videoSize:ticket.size,videoDuration:actualDuration};
   await changeData({['posts/'+id]:post,['postIndex/'+id]:{authorId:uid,private:false,storageOwnerId:uid},[path]:{...ticket,status:'published',postId:id}});
   return reply({ok:true,postId:id});
  }catch(e){const current=await readData(path).catch(()=>null);if(current?.status==='published')return reply({ok:true,postId:current.postId});if(current?.status==='publishing')await changeData({[path+'/status']:'reserved'}).catch(()=>{});throw e;}
 }catch(e){return e instanceof ServiceError?reply({error:e.message},e.status):reply({error:'Video service temporarily unavailable. Please retry.'},503);}
}
