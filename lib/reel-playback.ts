/** Browsers expose media-element volume changes, not guaranteed OS hardware volume events. */
export function nextMutedFromMediaVolume(muted:boolean,previous:number,next:number){return muted&&!(Number.isFinite(previous)&&Number.isFinite(next)&&next>previous);}
export function reelHref(postId:string,feed:'foryou'|'following'='foryou'){return `/reels/${encodeURIComponent(postId)}${feed==='following'?'?feed=following':''}`;}
export const REEL_DOUBLE_TAP_MS=280;
/** A second tap cancels the deferred single tap, so a like never pauses playback. */
export function createReelTapGesture(single:()=>void,double:()=>void,schedule:(fn:()=>void,delay:number)=>ReturnType<typeof setTimeout>=setTimeout,unschedule:(timer:ReturnType<typeof setTimeout>)=>void=clearTimeout){let pending:ReturnType<typeof setTimeout>|null=null;function cancel(){if(pending!==null){unschedule(pending);pending=null}}return {tap(keyboard=false){if(keyboard){cancel();single();return;}if(pending!==null){cancel();double();return;}pending=schedule(()=>{pending=null;single();},REEL_DOUBLE_TAP_MS)},cancel};}
