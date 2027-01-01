import { auth } from './client';
export async function deleteOwnPost(uid:string,postId:string){
  const user=auth?.currentUser;
  if(!user||user.uid!==uid)throw new Error('Sign in to delete your post.');
  const token=await user.getIdToken();
  const res=await fetch('/api/posts/delete',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({postId})});
  const value=await res.json().catch(()=>null);
  if(!res.ok||value?.ok!==true)throw new Error(typeof value?.error==='string'?value.error:'Could not delete post. Try again.');
}
