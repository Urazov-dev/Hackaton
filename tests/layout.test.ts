import {describe,expect,it} from 'vitest';
import {coverScale,targetIndexAt,targetLayout} from '../src/core/layout';
describe('responsive forest scene geometry',()=>{
  it.each([[1280,720],[820,1180],[390,844]])('keeps 2/3 targets large, separated and hittable at %ix%i',(w,h)=>{
    for(const count of [2,3]){
      const l=targetLayout(w,h,count);
      expect(l.width/w).toBeGreaterThanOrEqual(0.2);expect(l.gap/w).toBeGreaterThanOrEqual(0.05);
      expect(l.left).toBeGreaterThan(0);
      expect(l.left+count*l.width+(count-1)*l.gap).toBeLessThan(w);
      for(let i=0;i<count;i++)expect(targetIndexAt(l.left+i*(l.width+l.gap)+l.width/2,l.y+l.height/2,l,count)).toBe(i);
      expect(targetIndexAt(l.left+l.width+l.gap/2,l.y+l.height/2,l,count)).toBeNull();
    }
  });
  it('covers each viewport without stretching the 1344x756 supplied image',()=>{
    for(const [w,h] of [[1280,720],[820,1180],[390,844]]){
      const scale=coverScale(w,h,1344,756);
      expect(1344*scale).toBeGreaterThanOrEqual(w);
      expect(756*scale).toBeGreaterThanOrEqual(h);
      expect((1344*scale)/(756*scale)).toBeCloseTo(1344/756);
    }
  });
});
