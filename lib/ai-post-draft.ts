export type AiPostDraft={id:string;text:string;media:string;audience:'everyone'|'followers';replyPermission:'everyone';quoteId:string;updatedAt:number;source:'ai'};
// The assistant can prepare a local, editable draft; publication is not a capability of this helper.
export function buildAiPostDraft(answer:string,id:string,updatedAt:number,privateAccount:boolean):AiPostDraft{
 const text=answer.trim();if(!text||text.length>8000||!id)throw Error('This AI response cannot be used as a post draft.');
 return{id,text,media:'',audience:privateAccount?'followers':'everyone',replyPermission:'everyone',quoteId:'',updatedAt,source:'ai'};
}
export function canPublishAiDraft(source:string|undefined,approved:boolean){return source!=='ai'||approved===true;}
