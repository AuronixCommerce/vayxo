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
export function draftActionFromAnswer(prompt:string,answer:string):AiAction|null{if(!/^(?:(?:bro|please|can you|could you|i want you to|help me)\s*[, ]\s*)*(?:(?:draft|write|make|create|prepare|compose|generate)\s+(?:me\s+)?(?:a\s+|an\s+|one\s+)?(?:\w+\s+){0,3}(?:post|tweet|caption)\b|(?:post|publish)\s+about\b)/i.test(prompt.trim()))return null;const body=answer.trim().replace(/\n\n\*Scout sources are retrieved search results;[\s\S]*?\*\s*$/i,'');const text=clean(body.replace(/^\s*(?:\*\*)?(?:draft(?: post)?|post draft|caption|tweet)(?:\*\*)?\s*:?\s*(?:\*\*)?/i,''));return normalizeAiAction({kind:'post',text:text||answer.trim()});}
export function aiActionName(a:AiAction){if(a.kind==='post')return 'Review post draft';if(a.kind==='delete')return 'Delete own content';if(a.kind==='reply')return 'Publish comment';if(a.kind==='message')return 'Send direct message';if(a.kind==='profile')return a.field==='bio'?'Update bio':'Update display name';if(a.kind==='follow')return a.enabled?'Follow account':'Unfollow or cancel request';const name=a.reaction==='likes'?'like':a.reaction==='reposts'?'repost':'bookmark';return a.enabled?name[0].toUpperCase()+name.slice(1):'Remove '+name;}
