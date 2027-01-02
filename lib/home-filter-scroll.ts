export type FilterScrollState={position:number;direction:-1|0|1;distance:number};
export function nextFilterScroll(state:FilterScrollState,position:number,hidden:boolean){
 const y=Math.max(0,position),delta=y-state.position;
 if(y<=3)return {state:{position:y,direction:0 as const,distance:0},hidden:false};
 if(Math.abs(delta)<1)return {state,hidden};
 const direction=delta>0?1 as const:-1 as const,distance=(direction===state.direction?state.distance:0)+Math.abs(delta);
 const next={position:y,direction,distance};
 if(direction===1&&distance>=24&&!hidden)return {state:{...next,distance:0},hidden:true};
 if(direction===-1&&distance>=12&&hidden)return {state:{...next,distance:0},hidden:false};
 return {state:next,hidden};
}
