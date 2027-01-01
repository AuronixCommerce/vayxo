export function shouldDismissComments(dx:number,dy:number,elapsed:number,startedAtTop:boolean){
 if(!startedAtTop||!Number.isFinite(dx)||!Number.isFinite(dy)||!Number.isFinite(elapsed)||elapsed<0||dy<=0||dy<Math.abs(dx)*1.5)return false;
 return dy>=92||(dy>=48&&elapsed<=320);
}
