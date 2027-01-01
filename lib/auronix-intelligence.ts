import {normalizeAiSources} from './ai-chat-display.ts';
// Only the VAYROX server calls the Auronix-owned AI gateway. No provider keys in VAYROX.
const endpoint='https://www.auronixcommerce.com/api/aio/internal/vayrox';
export class AuronixConnectionError extends Error {
  status:number;retryAfter?:string;
  constructor(status:number,message:string,retryAfter?:string){super(message);this.status=status;this.retryAfter=retryAfter;}
}
export function configuredAuronixConnection(secret:string|undefined):secret is string{return !!secret&&/^[a-f0-9]{64}$/.test(secret);}
export async function askAuronixIntelligence(input:{prompt:string;context:string;memory:string;webSearch?:boolean},secret:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(!configuredAuronixConnection(secret))throw new AuronixConnectionError(503,'VAYROX AI is not connected to Auronix Intelligence yet.');
 let response:Response;
 try{response=await fetcher(endpoint,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(50000)]),headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({...input,experience:"video-drafts"})});}catch{throw new AuronixConnectionError(502,'VAYROX AI could not reach Auronix Intelligence. Please try again.');}
 if(response.status===429){const wait=response.headers.get('retry-after');throw new AuronixConnectionError(429,'Auronix Intelligence is temporarily busy. Please try again shortly.',wait&&/^\d{1,6}$/.test(wait)?wait:undefined);}
 if(!response.ok)throw new AuronixConnectionError(503,'Auronix Intelligence is temporarily unavailable. Please try again.');
 const body=await response.json().catch(()=>null);
 if(body?.engine!=='Auronix Intelligence'||typeof body?.text!=='string'||!body.text.trim())throw new AuronixConnectionError(502,'Auronix Intelligence returned no usable answer.');
 return {text:body.text.trim(),sources:normalizeAiSources(body.sources)};
}
