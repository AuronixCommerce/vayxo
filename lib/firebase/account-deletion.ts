import {buildOwnedPostDeletion,DeletePostError} from './delete-owned-post.ts';
export type Phase='disable'|'public'|'private'|'notes'|'direct'|'groups'|'reverse'|'roots'|'auth'|'release'|'complete';
export type Job={phase:Phase;cursor:string;scan:number;actor:string;reason:string;createdAt:number;lease?:string|null;leaseUntil?:number;updatedAt?:number;identityFingerprint?:string;enrollmentVerifiedAt?:number};
export type Changes=Record<string,unknown>;
export type Read=(path:string,query?:string)=>Promise<any>;
export type DeletionDeps={read:Read;removeVideo:(key:string,uid:string)=>Promise<void>;authMutation:(uid:string,action:'update'|'delete')=>Promise<void>;releaseHandle:(uid:string,handle:string)=>Promise<void>;auditId:()=>string};
export const deletionRoots=['blocks','mutes','safetySettings','likesByUser','repostsByUser','bookmarksByUser','following','followers','followRequests','conversationsByUser','notifications','aiThreads','aiMessages','supportTickets','conversationReadsByUser','profilePrefs','notificationPrefs','accessibilityPrefs','closeFriends','lists','listMembers','bookmarkCollections','bookmarkCollectionItems','mutedWords','onboarding','planIntent','deviceSnapshots','conversationPrefs','pinnedPost','verificationRequests','profileViews','aiUsage'] as const;
const relations=['followRequests','blocks','mutes','closeFriends','profileViews','notifications','listMembers'] as const;
export const key=(x:unknown):x is string=>typeof x==='string'&&/^[-A-Za-z0-9_]{1,280}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
export const MAX_SCAN_KEYS=5000;
export const MAX_PATCH_BYTES=1024*1024;
export const keys=(x:unknown)=>{const all=x&&typeof x==='object'?Object.keys(x):[];if(all.length>MAX_SCAN_KEYS)throw new DeletePostError(413,'Deletion scan exceeds safe size; operator review required.');if(!all.every(key))throw new DeletePostError(409,'Invalid record identifier; operator review required.');return all.sort();};
export function assertSafeDeletionPatch(changes:Changes){if(Object.keys(changes).length>MAX_SCAN_KEYS||Buffer.byteLength(JSON.stringify(changes),'utf8')>MAX_PATCH_BYTES)throw new DeletePostError(413,'Deletion patch exceeds safe size; operator review required.');}
const where=(field:string,value:string,limit=1)=>'?orderBy='+encodeURIComponent(JSON.stringify(field))+'&equalTo='+encodeURIComponent(JSON.stringify(value))+'&limitToFirst='+limit;
const requireKey=(x:unknown)=>{if(!key(x))throw new DeletePostError(400,'Invalid account.');};
export function validateDeletionTarget(actor:string,uid:string,confirm:unknown,reason:string,owner?:string){
 requireKey(actor);requireKey(uid);
 if(uid===actor||uid===owner||confirm!==uid||typeof reason!=='string'||reason.trim().length<5||reason.length>300)throw new DeletePostError(400,'Verify the exact target UID and deletion reason.');
}
export async function removeNextAuthoredPost(uid:string,owner:string|null,read:Read,removeVideo:(key:string,uid:string)=>Promise<void>):Promise<Changes|null>{
 requireKey(uid);if(owner!==null)requireKey(owner);
 const base=owner?'privatePosts/'+owner:'posts',match=await read(base,where('authorId',uid)),id=keys(match)[0];if(!id)return null;
 const post=match[id];if(post?.authorId!==uid)throw new DeletePostError(409,'Post ownership changed.');
 const changes=await buildOwnedPostDeletion(uid,id,read);if(changes[base+'/'+id]!==null)throw new DeletePostError(409,'Post storage needs repair.');
 assertSafeDeletionPatch(changes);if(post.videoKey)await removeVideo(post.videoKey,uid);return changes;
}
export async function deleteOwnEngagementAndRoots(uid:string,read:Read):Promise<Changes>{
 requireKey(uid);const changes:Changes={};
 for(const type of ['likes','reposts','bookmarks'])for(const post of keys(await read(type+'ByUser/'+uid)))changes[type+'/'+post+'/'+uid]=null;
 for(const person of keys(await read('following/'+uid)))changes['followers/'+person+'/'+uid]=null;
 for(const person of keys(await read('followers/'+uid)))changes['following/'+person+'/'+uid]=null;
 for(const root of deletionRoots)changes[root+'/'+uid]=null;return changes;
}
export async function removeOwnMessages(uid:string,room:string,group:boolean,read:Read):Promise<Changes|null>{
 requireKey(uid);requireKey(room);const base=(group?'groupMessages/':'messages/')+room,found=await read(base,where('senderId',uid,25)),ids=keys(found);if(!ids.length)return null;
 const changes:Changes={};for(const id of ids){if(found[id]?.senderId!==uid)throw new DeletePostError(409,'Message ownership changed.');changes[base+'/'+id]=null;if(!group)changes['messageReactions/'+room+'/'+id]=null;}
 // A preview can contain deleted text. Clear rather than read other authors' messages.
 changes[(group?'groupConversations/':'conversations/')+room+'/lastMessage']='';return changes;
}
export async function advanceDeletion(uid:string,job:Job,deps:DeletionDeps):Promise<{job:Job;changes:Changes}>{
 requireKey(uid);const {read,removeVideo}=deps;
 const next=(phase:Phase,cursor='',scan=0,changes:Changes={})=>({job:{...job,phase,cursor,scan},changes});
 const nextKey=async(path:string,cursor:string)=>keys(await read(path,'?shallow=true')).find(k=>k>cursor);
 switch(job.phase){
 case 'disable':await deps.authMutation(uid,'update');return next('public');
 case 'public':{const p=await removeNextAuthoredPost(uid,null,read,removeVideo);return p?next('public','',0,p):next('private');}
 case 'private':{const owner=await nextKey('privatePosts',job.cursor);if(!owner)return next('notes');const p=await removeNextAuthoredPost(uid,owner,read,removeVideo);return p?next('private',job.cursor,0,p):next('private',owner);}
 case 'notes':{const rows=await read('communityNotes',where('authorId',uid,25)),changes:Changes={};for(const id of keys(rows)){if(rows[id]?.authorId!==uid)throw new DeletePostError(409,'Community note ownership changed.');changes['communityNotes/'+id]=null;}return Object.keys(changes).length?next('notes','',0,changes):next('direct');}
 case 'direct':case 'groups':{const group=job.phase==='groups',collection=group?'groupConversations':'conversations',room=await nextKey(collection,job.cursor);if(!room)return next(group?'reverse':'groups');const base=collection+'/'+room,p=await removeOwnMessages(uid,room,group,read);if(p)return next(job.phase,job.cursor,0,p);const row=await read(base),changes:Changes={};
   if(row?.members?.[uid]===true){changes[base+'/members/'+uid]=null;if(group){if(row.ownerId===uid){const remaining=keys(row.members).find(k=>k!==uid&&row.members[k]===true);changes[base+'/ownerId']=remaining||null;}}else{changes[base+'/memberProfiles/'+uid]=null;changes['typing/'+room+'/'+uid]=null;changes['conversationBlocks/'+room+'/'+uid]=true;if(row.lastSenderId===uid)changes[base+'/lastSenderId']=null;}}
   if(!group)for(const mid of keys(await read('messageReactions/'+room,'?shallow=true')))for(const emoji of ['like','heart','laugh'])changes['messageReactions/'+room+'/'+mid+'/'+emoji+'/'+uid]=null;
   return next(job.phase,room,0,changes);}
 case 'reverse':{const root=relations[job.scan];if(!root)return next('roots');const person=await nextKey(root,job.cursor);if(!person)return next('reverse','',job.scan+1);const changes:Changes={};if(person!==uid){
   if(root==='notifications'){const rows=await read(root+'/'+person,where('actorId',uid,25));for(const id of keys(rows)){if(rows[id]?.actorId!==uid)throw new DeletePostError(409,'Notification changed.');changes[root+'/'+person+'/'+id]=null;}if(Object.keys(changes).length)return next('reverse',job.cursor,job.scan,changes);}
   else if(root==='listMembers'){for(const list of keys(await read(root+'/'+person,'?shallow=true')))changes[root+'/'+person+'/'+list+'/'+uid]=null;}
   else if(await read(root+'/'+person+'/'+uid)!==null)changes[root+'/'+person+'/'+uid]=null;}
   return next('reverse',person,job.scan,changes);}
 case 'roots':return next('auth','',0,await deleteOwnEngagementAndRoots(uid,read));
 case 'auth':await deps.authMutation(uid,'delete');return next('release');
 case 'release':{const matches=await read('usernames',where('$value',uid));const handle=keys(matches)[0];if(handle){if(matches[handle]!==uid)throw new DeletePostError(409,'Username ownership changed.');await deps.releaseHandle(uid,handle);return next('release');}
 return next('complete','',0,{['users/'+uid]:null,['moderationV2/audit/'+deps.auditId()]:{actor:job.actor,subject:uid,action:'deleteAccount',reason:job.reason,at:Date.now(),legacyMediaRetained:true}});}
 case 'complete':return next('complete');
 default:throw new DeletePostError(409,'Invalid deletion stage.');
 }
}
