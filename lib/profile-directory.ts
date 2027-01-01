import type{UserProfile}from './firebase/realtime';
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const safeUid=(v:unknown):v is string=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
export function normalizeDirectoryProfile(uid:string,value:unknown):(UserProfile&{bannerUrl?:string;website?:string;location?:string})|null{
 if(!safeUid(uid)||!record(value)||value.uid!==uid||typeof value.username!=='string'||!(/^[a-z0-9_]{3,20}$/i.test(value.username))||typeof value.displayName!=='string'||!value.displayName.trim()||value.displayName.length>60)return null;
 const profile:UserProfile&{bannerUrl?:string;website?:string;location?:string}={uid,username:value.username.toLowerCase(),displayName:value.displayName.trim()};
 if(typeof value.bio==='string')profile.bio=value.bio.slice(0,160);
 if(typeof value.avatarUrl==='string'&&/^https:\/\//i.test(value.avatarUrl))profile.avatarUrl=value.avatarUrl;
 if(typeof value.bannerUrl==='string'&&/^https:\/\//i.test(value.bannerUrl))profile.bannerUrl=value.bannerUrl;
 if(typeof value.website==='string'&&/^https?:\/\//i.test(value.website))profile.website=value.website.slice(0,250);
 if(typeof value.location==='string')profile.location=value.location.slice(0,100);
 if(typeof value.createdAt==='number'&&Number.isFinite(value.createdAt))profile.createdAt=value.createdAt;
 if(typeof value.suspended==='boolean')profile.suspended=value.suspended;
 if(typeof value.suspendedUntil==='number'&&Number.isFinite(value.suspendedUntil))profile.suspendedUntil=value.suspendedUntil;
 if(typeof value.verified==='boolean')profile.verified=value.verified;
 if(typeof value.verificationBadge==='string')profile.verificationBadge=value.verificationBadge;
 if(value.accountVisibility==='public'||value.accountVisibility==='private')profile.accountVisibility=value.accountVisibility;
 return profile;
}
export function normalizeProfileDirectory(value:unknown):UserProfile[]{
 return record(value)?Object.entries(value).flatMap(([uid,row])=>{const p=normalizeDirectoryProfile(uid,row);return p?[p]:[]}):[];
}
