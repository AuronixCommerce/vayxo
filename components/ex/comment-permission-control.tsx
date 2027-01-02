'use client';
import {useRef,useState} from 'react';
import {MessageCircle,MessageCircleOff} from 'lucide-react';
import {useAuth} from './auth-provider';
import {setCommentsEnabled} from '@/lib/firebase/post-actions';
import type {RealtimePost} from '@/lib/firebase/realtime';
import type {ReplyPermission,PostMeta} from '@/lib/firebase/product';
export function CommentPermissionControl({post,meta,ready,onChanged,onNotice,compact=false}:{post:RealtimePost;meta:PostMeta;ready:boolean;onChanged:(permission:ReplyPermission)=>void;onNotice:(notice:string)=>void;compact?:boolean}){
 const {user}=useAuth(),[busy,setBusy]=useState(false),flight=useRef(false);
 const closed=meta.replyPermission==='nobody';
 if(!user||user.uid!==post.authorId)return null;
 async function toggle(){if(!user||user.uid!==post.authorId||!ready||flight.current)return;flight.current=true;setBusy(true);try{const permission=await setCommentsEnabled(user.uid,post.id,closed);onChanged(permission);onNotice(permission==='nobody'?'New comments turned off. Existing comments stay visible.':'Comments enabled.');}catch(e){onNotice(e instanceof Error?e.message:'Unable to update comments.');}finally{flight.current=false;setBusy(false)}}
 const label=closed?'Turn comments on':'Turn comments off';
 return <button type="button" aria-label={label} title={label} disabled={!ready||busy} onClick={()=>void toggle()} className={compact?'shrink-0 disabled:opacity-40':'inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-40'}>{closed?<MessageCircleOff className="size-4"/>:<MessageCircle className="size-4"/>}{!compact&&<span>{busy?'Saving…':closed?'Turn on comments':'Turn off comments'}</span>}</button>
}
