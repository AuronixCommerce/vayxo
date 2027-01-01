export type AiSource={title:string;url:string};
export function normalizeAiSources(value:unknown):AiSource[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>();const result:AiSource[]=[];
 for(const raw of value.slice(0,12)){if(!raw||typeof raw.title!=='string'||typeof raw.url!=='string'||raw.url.length>2048)continue;try{const url=new URL(raw.url);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||seen.has(url.href))continue;seen.add(url.href);result.push({title:raw.title.trim().slice(0,180)||url.hostname,url:url.href});}catch{}if(result.length===6)break;}
 return result;
}
export function makeAiChatTitle(prompt:string):string{
 let clean=prompt.replace(/https?:\/\/\S+/gi,' ').replace(/[\r\n]+/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:hi|hey|hello|salam|assalam(?:u|o)?[ -]?alaikum)[,!.\s]+/i,'').trim();
 if(!clean)return prompt.trim()?'Greetings':'New conversation';
 if(/^(?:hi|hey|hello|salam|assalam(?:u|o)?[ -]?alaikum)[!?.]*$/i.test(clean))return 'Greetings';
 clean=clean.replace(/^(?:please\s+)?(?:can you|could you|would you|tell me|show me|help me|i want to|i need to|i would like to|search (?:scout )?for|search using scout for)\s+/i,'');
 clean=clean.replace(/^(?:what is|what are|who is|explain|define)\s+/i,'').replace(/\s+(?:kya|kia) (?:hai|h|hein)[?!.]*$/i,'').replace(/^[#>*_`\s]+|[?!.:;,\s]+$/g,'');
 if(!clean)return 'New conversation';
 const words=clean.split(' ');let title=words.slice(0,9).join(' ');if(title.length>54){const boundary=title.lastIndexOf(' ',54);title=title.slice(0,boundary>22?boundary:54);}
 return title.charAt(0).toLocaleUpperCase()+title.slice(1);
}
/** Reveal actual completed response in word-safe groups, bounded for longer answers. */
export function revealFrames(text:string,maxFrames=90):string[]{
 const pieces=text.match(/\S+\s*|\s+/gu)||[];if(!pieces.length)return [];
 const step=Math.max(1,Math.ceil(pieces.length/maxFrames));return Array.from({length:Math.ceil(pieces.length/step)},(_,i)=>pieces.slice(i*step,(i+1)*step).join(''));
}
/** Exact Firebase message ID hands off the live reveal to the saved row, never both at once. */
export function showPendingAiResponse(busy:boolean,pendingId:string|null,messages:ReadonlyArray<{id:string}>){return busy&&(!pendingId||!messages.some(message=>message.id===pendingId));}
