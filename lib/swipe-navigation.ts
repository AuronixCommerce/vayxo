export const SWIPE_TABS=['/home','/explore','/compose','/messages','/more'] as const;
export function swipeDestination(path:string,dx:number,dy:number,elapsed:number){
 const index=SWIPE_TABS.findIndex(tab=>tab===path);
 if(index<0||elapsed>950||elapsed<0||Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.6)return null;
 return SWIPE_TABS[index+(dx<0?1:-1)]??null;
}
export function swipeDirection(before:string,after:string){
 const a=SWIPE_TABS.findIndex(tab=>tab===before),b=SWIPE_TABS.findIndex(tab=>tab===after);
 return a<0||b<0?0:Math.sign(b-a);
}
