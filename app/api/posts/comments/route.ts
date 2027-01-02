import {allowedAccount,changeData,readData,databaseRequest,ServiceError,verifiedUser} from '@/lib/firebase/server';
import {DeletePostError} from '@/lib/firebase/delete-owned-post';
import {buildCommentRemoval,planCommentPermission} from '@/lib/firebase/comment-moderation';
export const runtime='nodejs';
const reply=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Authorization'}});
export async function POST(req:Request){
 try{
  if(req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Invalid origin.'},403);
  const session=await verifiedUser(req);if(!session)return reply({error:'Sign in with a verified account.'},401);
  if(!await allowedAccount(session.uid))return reply({error:'Account access denied.'},403);
  const data=await req.json().catch(()=>null);
  if(!data||typeof data.postId!=='string')return reply({error:'Invalid post.'},400);
  if(data.op==='permission'){
   // The plan verifies actual parent authorship and index. Capture the metadata
   // ETag and compare before the update to avoid overwriting a concurrent edit.
   await planCommentPermission(session.uid,data.postId,data.enabled,readData);
   const path='postMeta/'+data.postId,response=await databaseRequest(path,'GET',undefined,{'X-Firebase-ETag':'true'}),tag=response.headers.get('etag'),meta=await response.json();
   if(!tag)throw new ServiceError(503,'Comment settings unavailable.');
   const latest=await planCommentPermission(session.uid,data.postId,data.enabled,async p=>p===path?meta:readData(p));
   const next={...(meta&&typeof meta==='object'?meta:{}),...latest};
   // Keep only metadata, not any user-supplied fields. ETag is checked by Firebase.
   await databaseRequest(path,'PUT',next,{'If-Match':tag});
   return reply({ok:true,replyPermission:latest.replyPermission});
  }
  if(data.op==='remove'){
   if(typeof data.commentId!=='string')return reply({error:'Invalid comment.'},400);
   const changes=await buildCommentRemoval(session.uid,data.postId,data.commentId,readData);
   await changeData(changes);return reply({ok:true});
  }
  return reply({error:'Invalid operation.'},400);
 }catch(error){
  if(error instanceof ServiceError||error instanceof DeletePostError)return reply({error:error.message},error.status);
  return reply({error:'Could not update comments. Refresh and try again.'},503);
 }
}
