export const AI_LIMIT=40;
export const AI_WINDOW_MS=5*60*60*1000;
export type StoredQuota={count:number;resetAt:number};
export function quotaStatus(current:Partial<StoredQuota>|null,now=Date.now()){
 const active=typeof current?.resetAt==='number'&&Number.isFinite(current.resetAt)&&current.resetAt>now;
 const count=active?Math.max(0,Math.floor(Number(current?.count)||0)):0,resetAt=active?current!.resetAt!:now+AI_WINDOW_MS;
 return {allowed:count<AI_LIMIT,limit:AI_LIMIT,remaining:Math.max(0,AI_LIMIT-count),resetAt,count};
}
/** Only the already verified configured owner may bypass application quota. No client flags. */
export function isUnlimitedAiOwner(user:{uid:string;email:string},uid:string|undefined,email:string|undefined){return !!uid?.trim()&&!!email?.trim()&&user.uid===uid.trim()&&user.email.toLowerCase()===email.trim().toLowerCase()}
