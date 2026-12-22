export interface Point {x:number;y:number}
export interface TargetRect {x:number;y:number;width:number;height:number;tree:number}
export interface SceneTransform {scale:number;left:number;top:number;width:number;height:number}
export const BACKGROUND_WIDTH=1344, BACKGROUND_HEIGHT=756;
// Measured on the supplied 1344×756 image. All five trees are scene anchors.
export const TREE_ANCHORS:readonly {x:number;canopyY:number;pathY:number}[]=[
  {x:175,canopyY:285,pathY:620},{x:460,canopyY:295,pathY:620},
  {x:710,canopyY:280,pathY:620},{x:940,canopyY:295,pathY:620},
  {x:1170,canopyY:280,pathY:620},
];
export function coverScale(w:number,h:number,imageW:number,imageH:number):number {return Math.max(w/imageW,h/imageH);}
export function sceneTransform(w:number,h:number):SceneTransform {
  // Letterboxing keeps the edge trees visible on tall screens.
  const scale=Math.min(w/BACKGROUND_WIDTH,h/BACKGROUND_HEIGHT);
  const width=BACKGROUND_WIDTH*scale,height=BACKGROUND_HEIGHT*scale;
  return {scale,left:(w-width)/2,top:(h-height)/2,width,height};
}
export function sourcePoint(w:number,h:number,x:number,y:number):Point {
  const t=sceneTransform(w,h);return {x:t.left+x*t.scale,y:t.top+y*t.scale};
}
export function treePoint(w:number,h:number,index:number,part:'canopy'|'path'):Point {
  const tree=TREE_ANCHORS[index];return sourcePoint(w,h,tree.x,part==='canopy'?tree.canopyY:tree.pathY);
}
export function choiceTreeIndex(count:number,_round:number,slot:number):number {
  const trees=count===2?[1,3]:count===1?[2]:[0,2,4];
  return trees[slot];
}
export function choiceRects(w:number,h:number,count:number,round:number):TargetRect[] {
  const t=sceneTransform(w,h),width=w*(count===1?.42:count===2?.27:.22);
  const height=Math.min(h*.28,t.height*.34),y=t.top+t.height*.28;
  return Array.from({length:count},(_,slot)=>{
    const tree=choiceTreeIndex(count,round,slot),center=treePoint(w,h,tree,'canopy');
    return {x:Math.max(0,Math.min(w-width,center.x-width/2)),y,width,height,tree};
  });
}
export function targetRectAt(x:number,y:number,rects:readonly TargetRect[]):number|null {
  for(let i=0;i<rects.length;i++){const r=rects[i];if(x>=r.x&&x<=r.x+r.width&&y>=r.y&&y<=r.y+r.height)return i;}
  return null;
}
export function journeyPosition(from:Point,to:Point,elapsed:number,duration=550):Point {
  const p=Math.max(0,Math.min(1,elapsed/duration)),eased=p*p*(3-2*p);
  return {x:from.x+(to.x-from.x)*eased,y:from.y+(to.y-from.y)*eased};
}
