/** Browsers expose media-element volume changes, not guaranteed OS hardware volume events. */
export function nextMutedFromMediaVolume(muted:boolean,previous:number,next:number){return muted&&!(Number.isFinite(previous)&&Number.isFinite(next)&&next>previous);}
export function reelHref(postId:string,feed:'foryou'|'following'='foryou'){return `/reels/${encodeURIComponent(postId)}${feed==='following'?'?feed=following':''}`;}
