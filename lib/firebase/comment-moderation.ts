import {buildOwnedPostDeletion,DeletePostError} from './delete-owned-post.ts';
type Read=(path:string)=>Promise<any>;
type Changes=Record<string,unknown>;
const key=(x:unknown):x is string=>typeof x==='string'&&/^[-A-Za-z0-9_]{1,280}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const openPermission=(x:unknown)=>x==='following'||x==='mentioned'||x==='everyone'?x:'everyone';
async function resolvePost(id:string,read:Read){
 if(!key(id))throw new DeletePostError(400,'Invalid post.');
 const index=await read('postIndex/'+id);
 if(!index||!key(index.authorId)||typeof index.private!=='boolean'||!key(index.storageOwnerId))throw new DeletePostError(404,'Post unavailable.');
 const path=index.private?'privatePosts/'+index.storageOwnerId+'/'+id:'posts/'+id;
 const post=await read(path);
 if(!post||post.authorId!==index.authorId||post.replyTo!==index.replyTo&&(post.replyTo||null)!==(index.replyTo||null)||
 (index.private?(post.isPrivate!==true||post.privacyOwnerId!==index.storageOwnerId):(post.isPrivate===true||index.storageOwnerId!==post.authorId)))throw new DeletePostError(404,'Post unavailable.');
 return {index,post,path};
}
async function ownParent(actor:string,id:string,read:Read){
 if(!key(actor))throw new DeletePostError(400,'Invalid account.');
 const parent=await resolvePost(id,read);
 if(parent.post.authorId!==actor)throw new DeletePostError(404,'Post unavailable.');
 return parent;
}
// Updating only permission fields preserves the post, audience and existing comments.
// Keep the earlier restrictive reply policy when temporarily closing a thread.
export function commentPermissionPatch(meta:any,enabled:boolean):{replyPermission:string;previousReplyPermission:string|null}{
 const permission=openPermission(meta?.replyPermission);
 if(!enabled)return {replyPermission:'nobody',previousReplyPermission:meta?.replyPermission==='nobody'?openPermission(meta.previousReplyPermission):permission};
 return {replyPermission:meta?.replyPermission==='nobody'?openPermission(meta.previousReplyPermission):permission,previousReplyPermission:null};
}
export async function planCommentPermission(actor:string,postId:string,enabled:unknown,read:Read){
 if(typeof enabled!=='boolean')throw new DeletePostError(400,'Choose a valid comments setting.');
 await ownParent(actor,postId,read);
 return commentPermissionPatch(await read('postMeta/'+postId),enabled);
}
export async function buildCommentRemoval(actor:string,parentId:string,commentId:string,read:Read):Promise<Changes>{
 if(!key(parentId)||!key(commentId)||parentId===commentId)throw new DeletePostError(400,'Invalid comment.');
 const parent=await ownParent(actor,parentId,read),comment=await resolvePost(commentId,read);
 if(comment.post.replyTo!==parentId||comment.index.replyTo!==parentId||comment.index.private!==parent.index.private||
 (comment.index.private&&comment.index.storageOwnerId!==parent.index.storageOwnerId)||comment.post.videoKey)throw new DeletePostError(404,'Comment unavailable.');
 const ref=await read('replyIndex/'+parentId+'/'+commentId);
 if(!ref||ref.authorId!==comment.post.authorId||ref.private!==comment.index.private||ref.storageOwnerId!==comment.index.storageOwnerId)throw new DeletePostError(404,'Comment unavailable.');
 const changes=await buildOwnedPostDeletion(comment.post.authorId,commentId,read);
 if(changes[comment.path]!==null||changes['replyIndex/'+parentId+'/'+commentId]!==null||Object.hasOwn(changes,parent.path))throw new DeletePostError(409,'Comment changed. Refresh and try again.');
 return changes;
}
