'use client';
import {useId} from 'react';
import './ai-mark.css';
/** One visual identity for the assistant: the original animated gradient iris. */
export function AiMark({className='size-5',hero=false}:{className?:string;hero?:boolean}){
 const gradient=useId().replace(/[^a-zA-Z0-9_-]/g,'')+'-ai-iris';
 return <svg viewBox={hero?'0 0 172 118':'27 0 118 118'} aria-hidden="true" className={`${className} vy-ai-ring`}>
  <defs><linearGradient id={gradient} x1="0" x2="1" y1=".25" y2=".8"><stop stopColor="#25cefa"/><stop offset=".43" stopColor="#5654ff"/><stop offset=".72" stopColor="#9762f8"/><stop offset="1" stopColor="#fd85ce"/></linearGradient></defs>
  <g stroke={`url(#${gradient})`} fill="none" strokeWidth={hero?1.3:1.8}>{Array.from({length:32},(_,i)=><ellipse key={i} cx={86} cy={59} rx={43+Math.sin(i/4)*5} ry={14+i*.38} transform={`rotate(${i*5.625} 86 59)`}/>)}</g>
 </svg>
}
