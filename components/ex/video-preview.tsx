'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {reelHref} from '@/lib/reel-playback';
import './video-experience.css';
export function VideoPreview({src,postId,label,feed='foryou',className=''}:{src:string;postId:string;label:string;feed?:'foryou'|'following';className?:string}){const anchor=useRef<HTMLAnchorElement>(null),[near,setNear]=useState(false);useEffect(()=>{const el=anchor.current;if(!el)return;if(typeof IntersectionObserver==='undefined'){setNear(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setNear(true);observer.disconnect()}},{rootMargin:'180px'});observer.observe(el);return()=>observer.disconnect()},[src]);return <Link ref={anchor} href={reelHref(postId,feed)} aria-label={`Open reel: ${label}`} className={`vx-video-preview ${className}`}><video src={near?src:undefined} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1}/></Link>}
