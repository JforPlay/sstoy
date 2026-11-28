import {describe,it,expect} from 'vitest';
import {HousingWander} from '../housing-wander';
import type {Furniture,Placement} from '../housing-layout';
const box={Id:1,L:2,W:2,H:2,Tab:1,CanIn:[1]} satisfies Furniture;
describe('housing autonomous navigation',()=>{
  it('caps turning at 81 degrees per second and faces the path before walking',()=>{
    const wander=new HousingWander(()=>.8);wander.setLayout({L:20,W:20},[],{});
    let turns=0,moves=0;
    for(let i=0;i<2400;i++){
      const heading=wander.heading,position={...wander.position!};const moving=wander.update(1/60);
      expect(Math.abs(wander.heading-heading)).toBeLessThanOrEqual(Math.PI*.45/60+1e-9);
      if(Math.abs(wander.heading-heading)>.001)turns++;
      if(moving){moves++;const dx=wander.position!.x-position.x,dy=wander.position!.y-position.y;
        if(Math.hypot(dx,dy)>.0001){const angle=Math.atan2(-dx,dy);expect(Math.abs(Math.atan2(Math.sin(angle-wander.heading),Math.cos(angle-wander.heading)))).toBeLessThanOrEqual(.12+1e-9);}
      }
    }
    expect(turns).toBeGreaterThan(1);expect(moves).toBeGreaterThan(50);
  });
  it.each([{L:20,W:20},{L:12,W:10}])('walks and pauses inside indoor/outdoor bounds %j',size=>{
    const wander=new HousingWander(()=>.3);wander.setLayout(size,[],{});
    const start={...wander.position!};let moving=0,idle=0;
    for(let i=0;i<3000;i++){if(wander.update(1/60))moving++;else idle++;expect(wander.walkable(wander.position!)).toBe(true);}
    expect(moving).toBeGreaterThan(100);expect(idle).toBeGreaterThan(100);expect(wander.position).not.toEqual(start);
  });
  it('routes around furniture and never teleports through a partition',()=>{
    const wall={...box,L:1,W:10},placements:Placement[]=[{uid:'wall',furnitureId:1,x:9,y:0,rotation:0}];
    const wander=new HousingWander(()=>.9);wander.setLayout({L:20,W:10},placements,{1:wall});
    const left=wander.position!.x<9;
    for(let i=0;i<5000;i++){const old={...wander.position!};wander.update(1/60);expect(wander.walkable(wander.position!)).toBe(true);expect(wander.position!.x<9).toBe(left);expect(Math.hypot(old.x-wander.position!.x,old.y-wander.position!.y)).toBeLessThan(.02);}
  });
  it('moving furniture updates obstacles and chooses a safe spawn',()=>{
    const wander=new HousingWander(()=>.2);wander.setLayout({L:10,W:10},[],{});
    const p=wander.position!;wander.setLayout({L:10,W:10},[{uid:'box',furnitureId:1,x:p.x-1,y:p.y-1,rotation:90}],{1:box});
    expect(wander.walkable(wander.position!)).toBe(true);
    for(let i=0;i<1000;i++){wander.update(.1);expect(wander.walkable(wander.position!)).toBe(true);}
  });
  it('rugs and wall ornaments do not block walking',()=>{
    const wander=new HousingWander();wander.setLayout({L:10,W:10},[{uid:'rug',furnitureId:1,x:0,y:0,rotation:0}],{1:{...box,L:10,W:10,PutType:2}});
    expect(wander.walkable({x:5,y:5})).toBe(true);
  });
  it('fully occupied rooms have no invalid position and zero delta never moves',()=>{
    const wander=new HousingWander();wander.setLayout({L:2,W:2},[{uid:'box',furnitureId:1,x:0,y:0,rotation:0}],{1:box});
    expect(wander.position).toBeUndefined();expect(wander.update(1)).toBe(false);
    wander.setLayout({L:10,W:10},[],{});const p={...wander.position!};expect(wander.update(0)).toBe(false);expect(wander.position).toEqual(p);
  });
});
