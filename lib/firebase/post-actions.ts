import { auth } from './client';
export async function deleteOwnPost(uid:string,postId:string){
  const user=auth?.currentUser;
  if(!user||user.uid!==uid)throw new Error('Sign in to delete your post.');
  const token=await user.getIdToken();
  const res=await fetch('/api/posts/delete',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({postId})});
  const value=await res.json().catch(()=>null);
  if(!res.ok||value?.ok!==true)throw new Error(typeof value?.error==='string'?value.error:'Could not delete post. Try again.');
}

async function commentAction(uid:string,body:Record<string,unknown>){
 const user=auth?.currentUser;if(!user||user.uid!==uid)throw new Error('Sign in to manage comments.');
 const token=await user.getIdToken(),res=await fetch('/api/posts/comments',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const value=await res.json().catch(()=>null);if(!res.ok||value?.ok!==true)throw new Error(typeof value?.error==='string'?value.error:'Could not update comments. Try again.');return value;
}
export async function setCommentsEnabled(uid:string,postId:string,enabled:boolean){
 const result=await commentAction(uid,{op:'permission',postId,enabled});
 if(!['everyone','following','mentioned','nobody'].includes(result.replyPermission))throw new Error('Comment setting unavailable.');
 return result.replyPermission as 'everyone'|'following'|'mentioned'|'nobody';
}
export async function removePostComment(uid:string,postId:string,commentId:string){await commentAction(uid,{op:'remove',postId,commentId});}
