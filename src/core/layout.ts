export interface TargetLayout {left:number;width:number;gap:number;y:number;height:number}
export function targetLayout(w:number,h:number,count:number):TargetLayout {
  const width=w*(count===1?0.42:count===2?0.30:0.24),gap=w*(count===2?0.12:0.07);
  return {left:(w-(count*width+(count-1)*gap))/2,width,gap,y:h*0.55,height:h*0.28};
}
export function targetIndexAt(x:number,y:number,layout:TargetLayout,count:number):number|null {
  if(y<layout.y||y>layout.y+layout.height)return null;
  for(let i=0;i<count;i++)if(x>=layout.left+i*(layout.width+layout.gap)&&x<=layout.left+i*(layout.width+layout.gap)+layout.width)return i;
  return null;
}
export function coverScale(w:number,h:number,imageW:number,imageH:number):number {return Math.max(w/imageW,h/imageH);}
