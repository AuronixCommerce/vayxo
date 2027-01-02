export type AiAction={kind:'post';text:string}|{kind:'reply';postId:string;text:string}|{kind:'delete';postId:string}|{kind:'reaction';postId:string;reaction:'likes'|'reposts'|'bookmarks';enabled:boolean}|{kind:'follow';handle:string;enabled:boolean}|{kind:'message';handle:string;text:string}|{kind:'profile';field:'bio'|'displayName';text:string};
export type AiActionState={status:'executing'|'complete'|'failed';result?:string};
const idOk=(s:unknown):s is string=>typeof s==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(s);
const handleOk=(s:unknown):s is string=>typeof s==='string'&&/^[a-z0-9_]{3,20}$/i.test(s);
const textOk=(s:unknown,max:number):s is string=>typeof s==='string'&&!!s.trim()&&s.length<=max;
export function normalizeAiAction(x:unknown):AiAction|null{if(!x||typeof x!=='object')return null;const a=x as Record<string,unknown>;
 if(a.kind==='post'&&textOk(a.text,8000))return {kind:'post',text:a.text.trim()};
 if(a.kind==='delete'&&idOk(a.postId))return {kind:'delete',postId:a.postId};
 if(a.kind==='reply'&&idOk(a.postId)&&textOk(a.text,280))return {kind:'reply',postId:a.postId,text:a.text.trim()};
 if(a.kind==='reaction'&&idOk(a.postId)&&['likes','reposts','bookmarks'].includes(String(a.reaction))&&typeof a.enabled==='boolean')return {kind:'reaction',postId:a.postId,reaction:a.reaction as 'likes'|'reposts'|'bookmarks',enabled:a.enabled};
 if(a.kind==='follow'&&handleOk(a.handle)&&typeof a.enabled==='boolean')return {kind:'follow',handle:a.handle.toLowerCase(),enabled:a.enabled};
 if(a.kind==='message'&&handleOk(a.handle)&&textOk(a.text,2000))return {kind:'message',handle:a.handle.toLowerCase(),text:a.text.trim()};
 if(a.kind==='profile'&&(a.field==='bio'||a.field==='displayName')&&textOk(a.text,a.field==='bio'?160:60))return {kind:'profile',field:a.field,text:a.text.trim()};return null;
}
const clean=(s:string)=>s.trim().replace(/^["“]([\s\S]*)["”]$/,'$1').trim();
function exactPostId(s:string){try{const u=new URL(s,'https://www.vayrox.online');if(!['www.vayrox.online','vayrox.online'].includes(u.hostname)||u.protocol!=='https:'||u.username||u.password)return null;const m=u.pathname.match(/^\/(?:vx\/[a-z0-9_]+\/status|post|reels)\/([-A-Za-z0-9_]{1,128})\/?$/i);return m?.[1]||null;}catch{return null}}
export function explicitAiAction(prompt:string):AiAction|null{const p=prompt.trim().replace(/^(?:please|bro|hey)\s*[, ]\s*/i,'');let m;
 if((m=p.match(/^(follow|unfollow)\s+@([a-z0-9_]{3,20})[.!]?$/i)))return normalizeAiAction({kind:'follow',handle:m[2],enabled:m[1].toLowerCase()==='follow'});
 if((m=p.match(/^(?:send (?:a )?(?:message|dm) to|message|dm)\s+@([a-z0-9_]{3,20})(?:\s*:\s*|\s+(?:saying|say)\s+)([\s\S]+)$/i)))return normalizeAiAction({kind:'message',handle:m[1],text:clean(m[2])});
 if((m=p.match(/^(?:set|update|change)\s+my\s+(bio|display name)\s+(?:to\s+)?["“]?([\s\S]+)$/i)))return normalizeAiAction({kind:'profile',field:m[1].toLowerCase()==='bio'?'bio':'displayName',text:clean(m[2].replace(/["”]$/,''))});
 if((m=p.match(/^(like|unlike|repost|unrepost|bookmark|unbookmark|delete)\s+(?:(?:my|this|the)\s+)?(?:(?:post|video|comment)\s+)?(https?:\/\/\S+|\/\S+)$/i))){const postId=exactPostId(m[2]);if(!postId)return null;const verb=m[1].toLowerCase();if(verb==='delete')return {kind:'delete',postId};const type=verb.includes('like')?'likes':verb.includes('repost')?'reposts':'bookmarks';return {kind:'reaction',postId,reaction:type,enabled:!verb.startsWith('un')}}
 if((m=p.match(/^(?:reply|comment)\s+(?:to|on)\s+(https?:\/\/\S+?|\/\S+?)(?:\s*:\s+|\s+(?:saying|with)\s+)([\s\S]+)$/i))){const postId=exactPostId(m[1]);return postId?normalizeAiAction({kind:'reply',postId,text:clean(m[2])}):null}
 return null;
}
const requestPrefix=/^(?:(?:bro|please|hey|can u|can you|could you|would you|i want you to|help me)\s*[, ]\s*)*/i;
export function isPostIntent(prompt:string){
 const p=prompt.trim().replace(requestPrefix,'');
 if(/^(?:how|why|what|when|where|should i|do not|don't|never|explain|tell me how)\b/i.test(p))return false;
 if(/^(?:براہ کرم\s+)?(?:میرے لیے\s+)?(?:ایک\s+)?پوسٹ\s+(?:لکھ|بن|تیار|ڈرافٹ|کر|شیئر)/u.test(p)&&!/(?:نہیں|مت|کیسے)/u.test(p))return true;
 if(/^(?:(?:draft|write|make|create|prepare|compose|generate|publish|upload|share|post)(?:\s+and\s+(?:publish|post|write|draft|share))?\s+(?:(?:me|for me|a|an|one|the|this|my|new|short|social|vayrox|text|another|professional|good)\s+){0,6}(?:post|tweet|caption)\b|(?:post|publish|share)\s+(?:about|on|something|this|it|that|the above|my draft)\b)/i.test(p))return true;
 return /^(?:(?:mere (?:liye|lia)|mery (?:liye|lia)|ek|ik|aik|ye|yeh|isko|issy|issay)\s+)*(?:post|tweet|caption)\s+(?:draft|likh|bna|bana|publish|kar|kr|kro|bhej)\w*/i.test(p)||/^(?:ye|yeh|isko|issy|issay)\s+(?:publish|post)\s+(?:kar|kr|kro)/i.test(p);
}
export function isPublishFollowup(prompt:string){
 const p=prompt.trim().replace(requestPrefix,'');
 if(/^(?:یہ|اسے|یہی)\s+(?:پوسٹ|شائع|شیئر)\s+کر(?:و|یں| دو| دیں)[۔!]*$/u.test(p))return true;
 return /^(?:(?:publish|post|share)\s+(?:(?:it|this|that|the (?:draft|post|above)|my draft)(?:\s+(?:now|on vayrox))?)|(?:ye|yeh|isko|issy|issay)\s+(?:publish|post)\s+(?:kar|kr|kro)\w*)[.!?]*$/i.test(p);
}
export function extractPostDraft(answer:string){
 let body=answer.trim().replace(/\n\n\*Scout sources are retrieved search results;[\s\S]*?\*\s*$/i,'');
 const quoted=body.split(/\r?\n/).filter(line=>/^\s*>/.test(line));
 if(quoted.length)body=quoted.map(line=>line.replace(/^\s*>\s?/,'')).join('\n').trim();
 else{
  const marker=/(?:^|\n)\s*(?:\*\*)?(?:draft(?: post)?|post draft|caption|tweet)(?:\*\*)?\s*:\s*(?:\*\*)?/i;
  if(marker.test(body))body=body.slice((body.match(marker)?.index??0)+(body.match(marker)?.[0].length??0));
  body=body.replace(/^\s*(?:here(?:'s| is) (?:a|your|the) (?:draft|post|caption)|ready to review|i (?:can|could) (?:draft|prepare|help))[\s\S]*?\n\s*\n/i,'');
 }
 body=clean(body.replace(/^\s*(?:\*\*|###? )?POST_BODY(?::|\*\*:?)\s*/i,'').replace(/\n\s*(?:feel free to|let me know|if you(?:'d| would) like|would you like|you can (?:copy|paste|publish)|tap (?:review|approve))[\s\S]*$/i,'').replace(/^\s*[-*]{3,}\s*$/gm,'').replace(/\*\*([^*]+)\*\*/g,'$1').trim());
 if(!body||/^(?:i(?:’|')?m sorry|sorry|i (?:cannot|can't|can’t)|what (?:would you|should the post))/i.test(body))return null;
 return body;
}
export function draftActionFromAnswer(prompt:string,answer:string):AiAction|null{if(!isPostIntent(prompt))return null;const text=extractPostDraft(answer);return text?normalizeAiAction({kind:'post',text}):null;}
export function postDraftRequest(prompt:string):string{return 'Prepare a real VAYROX text-post draft for the user to review and explicitly approve in the app. The app has a working review and publication workflow, so do not tell the user to manually copy the post or that publishing is impossible. Write only the proposed post text, maximum 280 characters; do not include instructions, headings outside the post, an introduction, disclaimer or follow-up. Use relevant context and facts only. User request: '+prompt;}
export function aiActionName(a:AiAction){if(a.kind==='post')return 'Review post draft';if(a.kind==='delete')return 'Delete own content';if(a.kind==='reply')return 'Publish comment';if(a.kind==='message')return 'Send direct message';if(a.kind==='profile')return a.field==='bio'?'Update bio':'Update display name';if(a.kind==='follow')return a.enabled?'Follow account':'Unfollow or cancel request';const name=a.reaction==='likes'?'like':a.reaction==='reposts'?'repost':'bookmark';return a.enabled?name[0].toUpperCase()+name.slice(1):'Remove '+name;}
