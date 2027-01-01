import { allowedAccount, changeData, readData, ServiceError, verifiedUser } from '@/lib/firebase/server';
import { deleteOwnedPost, DeletePostError } from '@/lib/firebase/delete-owned-post';
import {removeVideoObject} from '@/lib/video-server';
export const runtime='nodejs';
const reply=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Authorization'}});
export async function POST(req:Request){
  try {
    if(req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Invalid origin.'},403);
    const session=await verifiedUser(req);
    if(!session)return reply({error:'Sign in with a verified account.'},401);
    const data=await req.json().catch(()=>null);
    if(!data||typeof data.postId!=='string')return reply({error:'Invalid post.'},400);
    await deleteOwnedPost(session.uid,data.postId,{read:readData,change:changeData,allowed:allowedAccount,removeVideo:removeVideoObject});
    return reply({ok:true});
  }catch(error){
    if(error instanceof ServiceError||error instanceof DeletePostError)return reply({error:error.message},error.status);
    return reply({error:'Could not delete post. Refresh and try again.'},503);
  }
}
