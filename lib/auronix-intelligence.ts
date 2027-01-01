import {normalizeAiSources} from './ai-chat-display.ts';
import {normalizeAiTitle,parseProgress,readAiNdjson,type AiProgress} from './ai-progress.ts';
// Only the VAYROX server calls the Auronix-owned AI gateway. No provider keys in VAYROX.
const endpoint='https://www.auronixcommerce.com/api/aio/internal/vayrox';
export class AuronixConnectionError extends Error {
  status:number;retryAfter?:string;
  constructor(status:number,message:string,retryAfter?:string){super(message);this.status=status;this.retryAfter=retryAfter;}
}
export function configuredAuronixConnection(secret:string|undefined):secret is string{return !!secret&&/^[a-f0-9]{64}$/.test(secret);}
export async function askAuronixIntelligence(input:{prompt:string;context:string;memory:string;webSearch?:boolean;newThread?:boolean;ownerExempt?:boolean},secret:string,signal:AbortSignal,fetcher:typeof fetch=fetch,onProgress?:(event:AiProgress)=>void){
 if(!configuredAuronixConnection(secret))throw new AuronixConnectionError(503,'VAYROX AI is not connected to Auronix Intelligence yet.');
 let response:Response;
 try{response=await fetcher(endpoint,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(50000)]),headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({...input,experience:"video-drafts",...(onProgress?{stream:true}:{})})});}catch{throw new AuronixConnectionError(502,'VAYROX AI could not reach Auronix Intelligence. Please try again.');}
 if(response.status===429){const wait=response.headers.get('retry-after');throw new AuronixConnectionError(429,'Auronix Intelligence is temporarily busy. Please try again shortly.',wait&&/^\d{1,6}$/.test(wait)?wait:undefined);}
 if(!response.ok)throw new AuronixConnectionError(503,'Auronix Intelligence is temporarily unavailable. Please try again.');
 let body:any=null;
 if(response.headers.get('content-type')?.includes('application/x-ndjson')&&response.body){for await(const event of readAiNdjson(response.body)){if(event?.type==='status'){const status=parseProgress(event);if(status)onProgress?.(status);}else if(event?.type==='error'){const status=event.status===429?429:503;throw new AuronixConnectionError(status,status===429?'Auronix Intelligence is temporarily busy. Please try again shortly.':'Auronix Intelligence is temporarily unavailable. Please try again.',Number.isInteger(event.retryAfter)?String(event.retryAfter):undefined);}else if(event?.type==='result'){body=event;break;}}}else body=await response.json().catch(()=>null);
 if(body?.engine!=='Auronix Intelligence'||typeof body?.text!=='string'||!body.text.trim())throw new AuronixConnectionError(502,'Auronix Intelligence returned no usable answer.');
 const title=normalizeAiTitle(body.title);return {text:body.text.trim(),sources:normalizeAiSources(body.sources),...(title?{title}:{})};
}
