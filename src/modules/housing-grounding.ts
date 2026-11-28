import {SkinnedMesh,Vector3} from 'three';
import type {Object3D} from 'three';

/** Track rendered body vertices, not the bind-pose bounding box. The animation may
 * translate the hips/root vertically even though the room pivot stays put. */
export class HousingGrounding {
  private readonly soles:{mesh:SkinnedMesh;indices:number[]}[]=[];
  private readonly point=new Vector3();

  constructor(private readonly model:Object3D){
    model.updateWorldMatrix(true,true);
    model.traverse(node=>{
      if(!(node instanceof SkinnedMesh)||!node.name.startsWith('body_'))return;
      const count=node.geometry.getAttribute('position').count;
      // GLTF material primitives can share a position buffer. Ignore vertices
      // not referenced by this primitive, and do not select feet from the
      // static bind pose: their position changes when the idle pose is applied.
      const index=node.geometry.index;
      const indices=index?[...new Set<number>(Array.from({length:index.count},(_,i)=>index.getX(i)))]:Array.from({length:count},(_,i)=>i);
      this.soles.push({mesh:node,indices});
    });
  }

  settle(height:number):void{
    if(!this.soles.length)return;
    this.model.updateWorldMatrix(true,true);let bottom=Infinity;
    for(const {mesh,indices} of this.soles){
      mesh.skeleton.update();
      for(const index of indices){mesh.getVertexPosition(index,this.point).applyMatrix4(mesh.matrixWorld);bottom=Math.min(bottom,this.point.y);}
    }
    if(Number.isFinite(bottom))this.model.position.y+=height-bottom;
  }
}
