import {footprint,furnitureKind} from './housing-layout';
import type {Furniture,Placement,RoomSize} from './housing-layout';

export interface WanderPoint {x:number;y:number}
const STEP=.5,RADIUS=.55;
/** Navigation uses the planner's floor footprints, not decorative mesh bounds.
 * Four-way edges cannot cut diagonally through a furniture corner. */
export class HousingWander {
  position?:WanderPoint;
  heading=0;
  private size:RoomSize={L:0,W:0};
  private blocked:{x:number;y:number;L:number;W:number}[]=[];
  private route:WanderPoint[]=[];
  private pause=.5;
  private columns=0;
  private rows=0;
  private free=new Set<number>();
  private layoutKey='';

  constructor(private readonly random:()=>number=Math.random){}

  setLayout(size:RoomSize,placements:Placement[],furniture:Record<string,Furniture>):void{
    const layoutKey=JSON.stringify([size,placements.map(p=>[p.furnitureId,p.x,p.y,p.rotation,furniture[p.furnitureId]])]);
    if(layoutKey===this.layoutKey)return;this.layoutKey=layoutKey;
    this.size=size;this.columns=Math.floor(size.L/STEP);this.rows=Math.floor(size.W/STEP);
    this.blocked=placements.flatMap(p=>{
      const item=furniture[p.furnitureId];if(!item)return [];
      const kind=furnitureKind(item);if((kind!=='floor'&&kind!=='fixture')||item.PutType===2)return [];
      return [{x:p.x,y:p.y,...footprint(item,p.rotation)}];
    });
    this.free.clear();
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.columns;x++)if(this.walkable(this.point(y*this.columns+x)))this.free.add(y*this.columns+x);
    const current=this.position??{x:size.L/2,y:size.W/2};
    if(!this.walkable(current))this.position=this.nearest(current);
    else this.position=current;
    this.route=[];this.pause=.5;
  }

  walkable(p:WanderPoint):boolean{
    return p.x>=RADIUS&&p.y>=RADIUS&&p.x<=this.size.L-RADIUS&&p.y<=this.size.W-RADIUS&&
      this.blocked.every(b=>p.x<=b.x-RADIUS||p.x>=b.x+b.L+RADIUS||p.y<=b.y-RADIUS||p.y>=b.y+b.W+RADIUS);
  }
  private point(id:number):WanderPoint{return {x:(id%this.columns+.5)*STEP,y:(Math.floor(id/this.columns)+.5)*STEP};}
  private nearest(p:WanderPoint):WanderPoint|undefined{
    let best:number|undefined,distance=Infinity;
    for(const id of this.free){const q=this.point(id),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<distance){best=id;distance=d;}}
    return best===undefined?undefined:this.point(best);
  }
  private segment(a:WanderPoint,b:WanderPoint):boolean{
    const count=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/.1);
    for(let i=0;i<=count;i++){const t=count?i/count:0;if(!this.walkable({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}))return false;}return true;
  }
  private chooseRoute():void{
    if(!this.position)return;
    const start=this.nearest(this.position);if(!start||!this.segment(this.position,start))return;
    const first=Math.floor(start.y/STEP)*this.columns+Math.floor(start.x/STEP),queue=[first],parents=new Map<number,number>([[first,-1]]);
    for(let i=0;i<queue.length;i++){
      const id=queue[i]!,x=id%this.columns,y=Math.floor(id/this.columns);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx!,ny=y+dy!,next=ny*this.columns+nx;
        if(nx<0||ny<0||nx>=this.columns||ny>=this.rows||!this.free.has(next)||parents.has(next)||!this.segment(this.point(id),this.point(next)))continue;
        parents.set(next,id);queue.push(next);
      }
    }
    const candidates=queue.filter(id=>{const q=this.point(id),d=Math.hypot(q.x-this.position!.x,q.y-this.position!.y);return d>=2&&d<=6;});
    if(!candidates.length)return;
    let id=candidates[Math.min(candidates.length-1,Math.floor(this.random()*candidates.length))]!;
    const route:WanderPoint[]=[];while(id!==-1){route.unshift(this.point(id));id=parents.get(id)!;}
    // Follow the farthest visible waypoint instead of turning at every grid
    // corner (or first taking a tiny step back to the nearest cell centre).
    this.route=[];let origin=this.position,index=0;
    while(index<route.length){
      let next=index;for(let i=index;i<route.length;i++)if(this.segment(origin,route[i]!))next=i;
      const point=route[next]!;if(Math.hypot(point.x-origin.x,point.y-origin.y)>.001)this.route.push(point);
      origin=point;index=next+1;
    }
  }
  update(delta:number):boolean{
    if(!this.position||delta<=0)return false;
    const dt=Math.min(delta,.1);
    if(this.pause>0){this.pause-=dt;if(this.pause<=0)this.chooseRoute();return false;}
    const target=this.route[0];if(!target){this.pause=2+this.random()*4;return false;}
    const dx=target.x-this.position.x,dy=target.y-this.position.y,distance=Math.hypot(dx,dy),step=Math.min(distance,dt*1.05);
    if(distance<.001){this.route.shift();return this.route.length>0;}
    const angle=Math.atan2(-dx,dy),difference=Math.atan2(Math.sin(angle-this.heading),Math.cos(angle-this.heading));
    const turn=Math.min(Math.abs(difference),dt*Math.PI*.45);
    this.heading+=Math.sign(difference)*turn;
    // Turn on the spot before walking. Never slide sideways while the model
    // is still facing the previous segment.
    if(Math.abs(difference)-turn>.12)return false;
    const next={x:this.position.x+dx/distance*step,y:this.position.y+dy/distance*step};
    if(!this.segment(this.position,next)){this.route=[];this.pause=1;return false;}
    this.position=next;
    if(step===distance)this.route.shift();return true;
  }
}
