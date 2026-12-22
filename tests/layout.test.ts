import {describe,expect,it} from 'vitest';
import {TREE_ANCHORS,choiceRects,journeyPosition,sceneTransform,sourcePoint,targetRectAt,treePoint} from '../src/core/layout';
describe('responsive forest scene geometry',()=>{
  it.each([[1280,720],[820,1180],[390,844]])('keeps 2/3 targets large, separated and hittable at %ix%i',(w,h)=>{
    for(const count of [2,3]){
      const rects=choiceRects(w,h,count,0);
      expect(rects).toHaveLength(count);
      for(let i=0;i<count;i++){
        const r=rects[i];expect(r.width/w).toBeGreaterThanOrEqual(.2);
        expect(r.x).toBeGreaterThanOrEqual(0);expect(r.x+r.width).toBeLessThanOrEqual(w);
        expect(targetRectAt(r.x+r.width/2,r.y+r.height/2,rects)).toBe(i);
        expect(r.x+r.width/2).toBeCloseTo(treePoint(w,h,r.tree,'canopy').x,1);
        if(i)expect((r.x-rects[i-1].x-rects[i-1].width)/w).toBeGreaterThanOrEqual(.05);
      }
      expect(targetRectAt((rects[0].x+rects[0].width+rects[1].x)/2,rects[0].y+rects[0].height/2,rects)).toBeNull();
    }
  });
  it('letterboxes without stretching and shares the image transform with every tree',()=>{
    for(const [w,h] of [[1280,720],[820,1180],[390,844]]){
      const t=sceneTransform(w,h);
      expect(t.width).toBeLessThanOrEqual(w+1e-6);expect(t.height).toBeLessThanOrEqual(h+1e-6);
      expect(t.width/t.height).toBeCloseTo(1344/756);
      TREE_ANCHORS.forEach((tree,i)=>expect(treePoint(w,h,i,'path')).toEqual(sourcePoint(w,h,tree.x,tree.pathY)));
    }
  });
  it('moves Bear from path start to the selected tree over a calm travel interval',()=>{
    const from={x:90,y:620},to={x:TREE_ANCHORS[4].x,y:620};
    expect(journeyPosition(from,to,0)).toEqual(from);
    expect(journeyPosition(from,to,275).x).toBeGreaterThan(from.x);
    expect(journeyPosition(from,to,550)).toEqual(to);
  });
});
