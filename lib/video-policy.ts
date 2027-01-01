export const MAX_VIDEO_BYTES=20*1024*1024;
export const MAX_VIDEO_SECONDS=35;
export const VIDEO_TYPES={'video/mp4':'mp4'} as const;
export type VideoMime=keyof typeof VIDEO_TYPES;
export function validVideoUpload(value:{type:unknown;size:unknown;duration:unknown}):value is {type:VideoMime;size:number;duration:number}{
 return typeof value.type==='string'&&Object.prototype.hasOwnProperty.call(VIDEO_TYPES,value.type)&&typeof value.size==='number'&&Number.isSafeInteger(value.size)&&value.size>=12&&value.size<=MAX_VIDEO_BYTES&&typeof value.duration==='number'&&Number.isFinite(value.duration)&&value.duration>0&&value.duration<=MAX_VIDEO_SECONDS;
}
export function validVideoKey(key:unknown,uid?:string):key is string{
 return typeof key==='string'&&/^videos\/[-A-Za-z0-9_]{1,128}\/[a-f0-9-]{36}\.mp4$/.test(key)&&(!uid||key.startsWith('videos/'+uid+'/'));
}
export function isVideoPost(post:{videoUrl?:unknown;isPrivate?:boolean}):boolean{
 if(post.isPrivate||typeof post.videoUrl!=='string')return false;
 try{const url=new URL(post.videoUrl);return url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&validVideoKey(url.pathname.slice(1));}catch{return false;}
}
