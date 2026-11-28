import {expect,it} from 'vitest';
import {applyBuildPassives} from '../core/combat-passives';
import {readCombatAttribute} from '../core/combat-attributes';
import type {CombatBuildTables} from '../core/combat-build';

it('opens ordinary nodes before their breakthrough key, following PreGroup rather than background art',()=>{
  const tables={talentGroups:{1:{Id:1,CharId:139,Background:99},2:{Id:2,CharId:139,Background:1,PreGroup:1},3:{Id:3,CharId:139,Background:1,PreGroup:2}},
    talents:{1:{GroupId:1,Type:2,EffectId:[10]},2:{GroupId:2,Type:2,EffectId:[20]},3:{GroupId:3,Type:2,EffectId:[30]}},effects:{},
    effectValues:Object.fromEntries([10,20,30].map(id=>[id,{Id:id,EffectType:12,EffectTypeFirstSubtype:1,EffectTypeSecondSubtype:1,EffectTypeParam1:String(id)}])),notes:{}} as unknown as CombatBuildTables;
  for(const [limitBreak,expected] of [[0,10],[1,30],[2,60],[5,60]]){
    const result=applyBuildPassives({attributes:{},scoped:[]},139,{characterLevel:90,ascension:8,limitBreak:limitBreak!,potentials:{},skillSlots:{},concertos:{},notes:{},buildLevel:1},tables);
    expect(readCombatAttribute(result.attributes,1,{})).toBe(expected);
  }
});
