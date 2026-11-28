import {describe,it,expect} from 'vitest';
import {Bone,BufferGeometry,Float32BufferAttribute,Group,MeshBasicMaterial,Skeleton,SkinnedMesh,Uint16BufferAttribute,Vector3} from 'three';
import {HousingGrounding} from '../housing-grounding';

describe('animated housing sole height',()=>{
  function rig(){
    const model=new Group(),bone=new Bone(),geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute([-.1,0,0,.1,0,0,0,1,0],3));
    geometry.setAttribute('skinIndex',new Uint16BufferAttribute([0,0,0,0,0,0,0,0,0,0,0,0],4));
    geometry.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
    const mesh=new SkinnedMesh(geometry,new MeshBasicMaterial());mesh.name='body_0';
    model.add(mesh,bone);model.updateMatrixWorld(true);mesh.bind(new Skeleton([bone]));
    return {model,bone,mesh};
  }
  function sole(mesh:SkinnedMesh){mesh.updateWorldMatrix(true,false);mesh.skeleton.update();return mesh.getVertexPosition(0,new Vector3()).applyMatrix4(mesh.matrixWorld).y;}
  it('compensates animated root height every frame, not just bind bounds',()=>{
    const {model,bone,mesh}=rig(),grounding=new HousingGrounding(model);
    for(const height of [1.2,1.5,.9,1.7,1.2]){bone.position.y=height;grounding.settle(.015);expect(sole(mesh)).toBeCloseTo(.015,6);}
  });
  it('uses the current floor height under rotated/translated room placement',()=>{
    const {model,bone,mesh}=rig(),wrapper=new Group();wrapper.add(model);wrapper.position.set(-8,0,9);wrapper.rotation.y=2;
    const grounding=new HousingGrounding(model);bone.position.y=.8;grounding.settle(.3);expect(sole(mesh)).toBeCloseTo(.3,6);
    grounding.settle(-.2);expect(sole(mesh)).toBeCloseTo(-.2,6);
  });
  it('leaves non-character objects alone',()=>{
    const object=new Group();object.position.y=3;new HousingGrounding(object).settle(0);expect(object.position.y).toBe(3);
  });
  it('ignores unused vertices in a shared material position buffer',()=>{
    const {model,mesh}=rig();
    mesh.geometry.setAttribute('position',new Float32BufferAttribute([-.1,0,0,.1,0,0,0,1,0,0,-20,0],3));
    mesh.geometry.setAttribute('skinIndex',new Uint16BufferAttribute(Array(16).fill(0),4));
    mesh.geometry.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],4));
    mesh.geometry.setIndex([0,1,2]);new HousingGrounding(model).settle(.015);expect(sole(mesh)).toBeCloseTo(.015);
  });
  it('re-evaluates the lowest animated vertex instead of choosing bind-pose feet',()=>{
    const {model,mesh,bone}=rig(),other=new Bone();model.add(other);model.updateMatrixWorld(true);
    mesh.geometry.setAttribute('skinIndex',new Uint16BufferAttribute([0,0,0,0,0,0,0,0,1,0,0,0],4));
    mesh.bind(new Skeleton([bone,other]));const grounding=new HousingGrounding(model);
    other.position.y=-2;grounding.settle(.015);model.updateMatrixWorld(true);mesh.skeleton.update();
    expect(mesh.getVertexPosition(2,new Vector3()).applyMatrix4(mesh.matrixWorld).y).toBeCloseTo(.015);
  });
});
