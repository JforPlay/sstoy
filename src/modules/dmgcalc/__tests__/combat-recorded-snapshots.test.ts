import {readFileSync,writeFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {calculateResolvedCombatHit,combatCalculationRules} from '../core/combat-calculator';
import type {CombatLevelContext} from '../core/rotation-values';
import type {ResolvedCombatAttributes} from '../core/combat-effects';

it.runIf(process.env.COMBAT_RECORDED_SNAPSHOTS==='1')('replays every captured hit through the production attribute and damage pipeline',()=>{
  const read=(name:string)=>JSON.parse(readFileSync(`public/data/${name}.json`,'utf8'));
  const rows=JSON.parse(readFileSync('reports/private-combat-record/snapshots.json','utf8'));
  const definitions=read('HitDamage');
  const rules=combatCalculationRules(read('Config'),read('AttributeLimit'),read('AttributeSetLimit'));
  const context:CombatLevelContext={characterLevel:90,ascension:8,limitBreak:0,potentials:{0:1},skillSlots:{},concertos:{},notes:{},buildLevel:1};
  const errors:any[]=[];
  const factorErrors:Record<string,{count:number;maximum:number}>={};
  let damage=0,prediction=0,expectedDamage=0;
  const actors:Record<string,{damage:number;expectedDamage:number;hits:number;criticals:number;expectedCriticals:number}>={};
  for(const row of rows){
    const a=row.attacker,d=row.defender;
    const source:ResolvedCombatAttributes=row.source;
    // Replay settled coefficients and critical outcome, while deriving all
    // numeric factors from the native attribute snapshots through production.
    source.attributes[48]={origin:1,base:0,percent:0,absolute:0};
    const definition={...definitions[row.hit],levelTypeData:1,LevelData:0,
      SkillPercentAmend:[a[5]+a[6]],SkillAbsAmend:[a[7]+a[8]],
      AdditionalType:0,PerkIntensity:[a[9]*10000]};
    const result=calculateResolvedCombatHit(definition,context,source,row.target,rules);
    expectedDamage+=result.average;
    const actor=actors[row.actor]??={damage:0,expectedDamage:0,hits:0,criticals:0,expectedCriticals:0};
    actor.damage+=row.damage;actor.expectedDamage+=result.average;actor.hits++;actor.criticals+=Number(a[14]>1);actor.expectedCriticals+=result.critChance;
    const factors=result.factors;
    for(const [name,actual] of Object.entries({scalingValue:a[4],skillIntensity:a[32],slotDamage:a[10],elementDamage:a[11],generalDamage:a[12],
      damagePlus:a[13],slotTaken:d[8],elementTaken:d[9],generalTaken:d[10],toughnessMultiplier:d[21],environmentMultiplier:d[22]})){
      const difference=Math.abs(factors[name as keyof typeof factors] as number-Number(actual));
      if(difference>Math.max(.001,Math.abs(Number(actual))*.00001)){
        const entry=factorErrors[name]??={count:0,maximum:0};entry.count++;entry.maximum=Math.max(entry.maximum,difference);
      }
    }
    // The actual critical roll is known, rather than replaced by expected crit.
    const critPower=source.attributes[8];
    source.attributes[8]={origin:a[14],base:0,percent:0,absolute:0};
    const categoryPower=({1:77,2:78,3:79,4:83,5:80,6:82,7:81} as Record<number,number>)[definition.DamageType]!;
    source.attributes[categoryPower]={origin:0,base:0,percent:0,absolute:0};
    source.scoped=source.scoped.filter(attribute=>attribute.type!==categoryPower);
    const replay=calculateResolvedCombatHit(definition,context,source,row.target,rules).crit;
    if(critPower)source.attributes[8]=critPower;else delete source.attributes[8];
    damage+=row.damage;prediction+=replay;
    const error=Math.abs(replay-row.damage)/Math.max(1,row.damage);
    if(error>.0001)errors.push({actor:row.actor,frame:row.frame,hit:row.hit,actual:row.damage,replay,error,factors});
  }
  writeFileSync('reports/private-combat-record/snapshot-audit.json',JSON.stringify({hits:rows.length,damage,prediction,expectedDamage,actors,factorErrors,errors},null,2));
  console.log(JSON.stringify({hits:rows.length,damage,prediction,expectedDamage,actors,factorErrors,errorCount:errors.length,firstErrors:errors.slice(0,3)}));
  expect(rows.length).toBe(2491);
  expect(errors).toEqual([]);
});
