'use client';
import ReactMarkdown,{type Components} from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {ArrowUpRight,Globe} from 'lucide-react';
import {normalizeAiSources,type AiSource} from '@/lib/ai-chat-display';
const components:Components={
 a:({href,children})=>href&&/^https?:\/\//i.test(href)?<a href={href} target="_blank" rel="noopener noreferrer">{children}</a>:<span>{children}</span>,
 img:({alt})=><span>{alt||'[Image omitted]'}</span>,
 table:({children})=><div className="studio-table" role="region" aria-label="Answer table" tabIndex={0}><table>{children}</table></div>,
 pre:({children})=><pre tabIndex={0}>{children}</pre>,
};
export function AiAnswerContent({text,live=false,sources=[]}:{text:string;live?:boolean;sources?:AiSource[]}){
 const valid=normalizeAiSources(sources);
 return <><div dir="auto" className={`studio-markdown${live?' studio-live':''}`}><ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>{text}</ReactMarkdown>{live&&<span className="studio-write-dot" aria-hidden="true"/>}</div>{!live&&valid.length>0&&<div className="studio-sources"><span><Globe size={15}/> Scout sources</span><div>{valid.map((source,i)=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}><b>{i+1}</b><span>{source.title}</span><ArrowUpRight size={13}/></a>)}</div></div>}</>;
}
