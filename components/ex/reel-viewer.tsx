'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,Film} from 'lucide-react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {useAuth} from './auth-provider';
import {VideoFeedCard} from './video-feed-card';
import {useReelSound} from './reel-player';
import {isVideoPost} from '@/lib/video-policy';
import {subscribePublicReels,subscribePublicReel,subscribeFollowing,subscribeUserReactions,subscribeReactionCounts,subscribeReplyCounts,type RealtimePost} from '@/lib/firebase/realtime';
import {subscribeMutedWords} from '@/lib/firebase/product';
import './video-experience.css';
export function ReelViewer({postId}:{postId:string}){const {user}=useAuth(),router=useRouter(),params=useSearchParams(),followingOnly=params.get('feed')==='following',sound=useReelSound(),seen=useRef(false),[posts,setPosts]=useState<RealtimePost[]>([]),[picked,setPicked]=useState<RealtimePost|null>(null),[ready,setReady]=useState(false),[feedReady,setFeedReady]=useState(false),[following,setFollowing]=useState(new Set<string>()),[mutedWords,setMutedWords]=useState<string[]>([]),[likes,setLikes]=useState(new Set<string>()),[reposts,setReposts]=useState(new Set<string>()),[bookmarks,setBookmarks]=useState(new Set<string>()),[likeCounts,setLikeCounts]=useState<Record<string,number>>({}),[repostCounts,setRepostCounts]=useState<Record<string,number>>({}),[replyCounts,setReplyCounts]=useState<Record<string,number>>({});
 useEffect(()=>{seen.current=false;setReady(false);setPicked(null);const a=subscribePublicReel(postId,p=>{if(p&&isVideoPost(p)){seen.current=true;setPicked(p)}else setPicked(null);setReady(true)}),b=subscribePublicReels(p=>{setPosts(p);setFeedReady(true)}),c=subscribeReactionCounts('likes',setLikeCounts),d=subscribeReactionCounts('reposts',setRepostCounts),e=subscribeReplyCounts(setReplyCounts);return()=>{a();b();c();d();e()}},[postId]);
 useEffect(()=>{if(!user)return;const a=subscribeFollowing(user.uid,setFollowing),b=subscribeUserReactions(user.uid,'likes',setLikes),c=subscribeUserReactions(user.uid,'reposts',setReposts),d=subscribeUserReactions(user.uid,'bookmarks',setBookmarks),e=subscribeMutedWords(user.uid,words=>setMutedWords(Array.isArray(words)?words.filter(x=>typeof x==='string'&&x.trim()):[]));return()=>{a();b();c();d();e()}},[user]);
 useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old}},[]);
 const reels=useMemo(()=>{const passes=(p:RealtimePost)=>isVideoPost(p)&&!p.replyTo&&!mutedWords.some(w=>String(p.text||'').toLowerCase().includes(w.toLowerCase()))&&(!followingOnly||p.authorId===user?.uid||following.has(p.authorId));const eligible=posts.filter(p=>p.id!==postId&&passes(p));return picked&&passes(picked)?[picked,...eligible]:seen.current?eligible:[]},[posts,picked,postId,mutedWords,followingOnly,user?.uid,following]);
 function back(){if(window.history.length>1)router.back();else router.replace('/home')}
 return <main className="vx-reels-page" aria-label="Reels"><header className="vx-reels-header"><button type="button" aria-label="Back to previous page" onClick={back}><ArrowLeft size={23}/></button><b>Videos</b><Link href="/home" aria-label="Close reels and return home">Close</Link></header>{!ready||!feedReady?<div className="vx-reels-empty" role="status">Loading videos…</div>:reels.length?<section className="vx-reels-scroll" aria-label="Scrollable videos">{reels.map(p=><div className="vx-reels-item" key={p.id}><VideoFeedCard post={p} liked={likes.has(p.id)} reposted={reposts.has(p.id)} bookmarked={bookmarks.has(p.id)} likeCount={likeCounts[p.id]||0} repostCount={repostCounts[p.id]||0} replyCount={replyCounts[p.id]||0} muted={sound.muted} onMuteChange={sound.change}/></div>)}</section>:<div className="vx-reels-empty"><Film size={35}/><b>Video unavailable</b><Link href="/home">Back to Home</Link></div>}</main>
}
