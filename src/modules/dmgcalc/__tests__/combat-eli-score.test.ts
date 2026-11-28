import {readFileSync,writeFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {loadExampleCombatTables} from '../core/combat-data';
import {createExampleCombatModel} from '../core/combat-example-model';
import {createCombatRuntime} from '../core/combat-runtime';
import {evaluateCombatPolicies} from '../core/combat-policy-search';
import {makeCyclePolicy,optimizeExampleCycles} from '../core/combat-optimizer';
import {resolveCombatHit} from '../core/combat-hit';
import {prepareLiveCombatBuild} from '../core/combat-live-build';
import {readCombatAttribute,readScopedCombatAttribute} from '../core/combat-attributes';
import {getCombatValue} from '../core/rotation-values';
const read=async(name:string)=>JSON.parse(readFileSync(`public/data/${name}.json`,'utf8'));
it.runIf(process.env.ELI_COMPLETION_COMPARE==='1')('compares generic attack completion with early transitions on the recorded party',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  input.badgeOptions[8][1]=4902;
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true});
  const selectedPolicy=process.env.ELI_WINNER_REPLAY==='1'?JSON.parse(readFileSync('reports/private-combat-record/search-complete.json','utf8')).candidates[0].policy:
    {hotaruHold:2,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:true};
  const results=[];
  for(const completeAttackEvents of [false,true]){
    const [result]=evaluateCombatPolicies(createCombatRuntime({...profile.scenario,completeAttackEvents,recordActions:true}),[
      makeCyclePolicy({...selectedPolicy,completeAttackEvents},'139',['160','130'])],180,60,profile.boss.switchRate);
    results.push({completeAttackEvents,score:result!.damageScore,counts:result!.state.counts,hits:result!.state.hitCounts,
      cancelled:result!.state.actionLog?.filter(row=>row.endReason==='partial-cancel').length});
  }
  writeFileSync('reports/private-combat-record/completion-comparison.json',JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
  expect(results[1]!.hits!['139:139310002']).toBeGreaterThan(results[0]!.hits!['139:139310002']!);
  if(process.env.ELI_WINNER_REPLAY==='1')expect(results[1]!.score).toBe(JSON.parse(readFileSync('reports/private-combat-record/search-complete.json','utf8')).candidates[0].damageScore);
},60000);
it.runIf(process.env.ELI_RECORDED_POLICY==='1')('compares the full recorded cast sequence against simulator action legality',async()=>{
  const input=JSON.parse(readFileSync('reports/private-combat-record/native-input.json','utf8'));
  const casts=JSON.parse(readFileSync('reports/private-combat-record/casts.json','utf8')) as {actor:string;skill:number;time:number}[];
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true,diagnostics:true});
  const skipped:any[]=[],delays:any[]=[];
  const scheduled=casts.flatMap(cast=>{
    const action=profile.scenario.actions.find(action=>action.actor===cast.actor&&action.skillKey===String(cast.skill)&&!action.automatic);
    return action?[{...cast,action:action.id,done:false}]:[];
  });
  const [result]=evaluateCombatPolicies(createCombatRuntime({...profile.scenario,recordActions:true}),[{name:'recorded casts',choose(_state,legal,time){
    for(const cast of scheduled){
      if(cast.done||cast.time>time+1e-6)continue;
      if(time-cast.time>1){cast.done=true;skipped.push(cast);continue;}
      if(legal.includes(cast.action)){cast.done=true;delays.push({action:cast.action,requested:cast.time,actual:time,delay:time-cast.time});return cast.action;}
    }
    return null;
  }}],180,60,profile.boss.switchRate);
  const report={mapped:scheduled.length,total:casts.length,score:result!.damageScore,skipped,delays,counts:result!.state.counts,hitCounts:result!.state.hitCounts,actions:result!.state.actionLog};
  writeFileSync('reports/private-combat-record/cast-audit.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({mapped:report.mapped,total:report.total,score:report.score,skipped:skipped.slice(0,12),skippedCount:skipped.length,counts:report.counts}));
  expect(result!.damage).toBeGreaterThan(0);
},60000);
it('dispatches the common boss mark debuff for all six elements, but not support marks',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true});
  for(const element of [1,2,3,4,5,6])for(const actor of ['139','160']){
    const runtime=createCombatRuntime({...profile.scenario,initialize(state,api){
      profile.scenario.initialize?.(state,api);
      api.schedule({kind:'support-mark-triggered',actor,data:{element,own:1}},0);
    }});
    const {state}=runtime.advance(runtime.initial(),1/60);
    expect(Object.values(state.buffs).some(buff=>buff.owner==='boss'&&buff.id===631027010),`element ${element}, actor ${actor}`).toBe(actor==='139');
  }
});
it.runIf(process.env.ELI_TAIL_SEARCH==='1')('compares preserving the skill tail before the soul replacement',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true});
  const policies=[];
  for(const hold of [0,2,4])for(const supportsFirst of [false,true]){
    const base=makeCyclePolicy({hotaruHold:hold,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst},'139',['160','130']);
    policies.push({...base,name:`tail ${hold}/${supportsFirst}`,choose(state:any,legal:string[],time:number){
      const motion=state.motions['139'];
      const pending=motion?.action==='139:skill'&&state.queue.some((event:any)=>event.token===motion.token&&event.kind==='combo'&&event.tick>state.tick&&event.comboEvent&&[1,2,5].includes(event.comboEvent.type));
      return base.choose(state,pending?legal.filter(id=>id!=='139:soul-ultimate'):legal,time);
    }});
  }
  const results=evaluateCombatPolicies(createCombatRuntime(profile.scenario),policies,180,60,profile.boss.switchRate,6);
  console.log('TAIL_RESULTS',JSON.stringify(results.map(row=>({name:row.name,score:row.damageScore,hits:row.state.hitCounts?.['139:139310002'],counts:row.state.counts}))));
  expect(results.length).toBeGreaterThan(0);
},120000);
it.runIf(process.env.ELI_NATIVE_INPUT==='1')('compares the recorded build without stale UI defaults',async()=>{
  const submitted=process.env.ELI_SUBMITTED_INPUT==='1';
  const input=JSON.parse(readFileSync(submitted?'src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json':'reports/private-combat-record/native-input.json','utf8'));
  if(submitted)for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  if(process.env.ELI_TONA_BADGE==='1'){
    const options=input.badgeOptions[8];
    if(!options.includes(4902))options[options.findIndex((id:number)=>id===0)]=4902;
  }
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true,diagnostics:true});
  const runtime=createCombatRuntime({...profile.scenario,recordActions:true});
  const result=evaluateCombatPolicies(runtime,[makeCyclePolicy({hotaruHold:2,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:true},'139',['160','130'])],180,60,profile.boss.switchRate)[0]!;
  console.log('NATIVE_INPUT',JSON.stringify({score:result.damageScore,counts:result.state.counts,skills:profile.build.actors.map(actor=>actor.context.skillSlots)}));
  writeFileSync('reports/private-combat-record/simulator-factors.json',JSON.stringify(Object.fromEntries(Object.entries(result.state.script).filter(([key])=>key.startsWith('diagnostic:factors:')))));
  writeFileSync('reports/private-combat-record/simulator-replay.json',JSON.stringify({inputSource:submitted?'submitted':'partial-record-reconstruction',score:result.damageScore,damage:result.damage,hitCounts:result.state.hitCounts,actions:result.state.actionLog,
    rank:profile.build.rank,actors:profile.build.actors.map(actor=>({id:actor.id,levels:actor.context.skillSlots,potentials:actor.context.potentials,base:actor.base,
      attributes:Object.fromEntries([1,2,3,6,8,17,23,56,57,85].map(id=>[id,readCombatAttribute(actor.base.attributes,id,tables.attributeLimits)]))}))}));
  expect(result.damage).toBeGreaterThan(0);
},60000);
it('replays the supplied Eli, summer Willow and Tona build',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  // The supplied export predates the native-slot fix: 2=normal, 4=skill,
  // 5=ultimate. Keep that fixture unchanged and migrate its semantic levels.
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  const example=await read('../guides/rotation-example');
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  for(const cinematics of [true,false]){
  const profile=createExampleCombatModel({...example,live:input},tables,{boss:28,distance:2,cinematics});
  expect(profile.contexts['139']!.skillSlots).toEqual({2:13,4:8,5:4});
  expect(profile.contexts['160']!.skillSlots).toEqual({2:13,4:9,5:8});
  expect(resolveCombatHit(tables.hits[139100101]!,profile.contexts['139']!).percentRaw).toBe(300000);
  expect(resolveCombatHit(tables.hits[139310001]!,profile.contexts['139']!).percentRaw).toBe(8410000);
  expect(resolveCombatHit(tables.hits[139400101]!,profile.contexts['139']!).percentRaw).toBe(10280000);
  const model=createCombatRuntime({...profile.scenario,recordActions:true});
  const [result]=evaluateCombatPolicies(model,[makeCyclePolicy({hotaruHold:2,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:true},'139',['160','130'])],180,60,profile.boss.switchRate);
  expect(result!.damageScore).toBeGreaterThan(cinematics?410000:380000);
  expect(result!.state.counts['139:soul-ultimate']).toBe(cinematics?27:28);
  }
},60000);
it.runIf(process.env.ELI_FULL_SEARCH==='1')('searches every deep policy for the supplied build',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const result=optimizeExampleCycles({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true,searchDepth:'deep'});
  console.log(JSON.stringify({tested:result.tested,best:result.candidates.map(row=>({score:row.damageScore,policy:row.policy}))}));
  expect(result.candidates[0]!.damageScore).toBeGreaterThanOrEqual(401717);
},300000);
it('audits selected support buffs and all nine badges in the supplied build',async()=>{
  const input=JSON.parse(readFileSync('src/modules/dmgcalc/__tests__/fixtures/eli-willow-tona.json','utf8'));
  for(const actor of input.actors){const old=actor.skillSlots;actor.skillSlots={2:old[4],4:old[5],5:old[2]};}
  const tables=await loadExampleCombatTables(read,[139,160,130]);
  const build=prepareLiveCombatBuild(input,tables);
  const correctedInput=structuredClone(input);
  correctedInput.badgeOptions[8][1]=4902;
  const correctedBuild=prepareLiveCombatBuild(correctedInput,tables);
  expect(correctedBuild.actors[2]!.context.potentials[513026]).toBe(8);
  expect(Number(getCombatValue(13026001,tables.effects,tables.effectValues,correctedBuild.actors[2]!.context).EffectTypeParam1)).toBeCloseTo(.095);
  const empty=prepareLiveCombatBuild({...input,badgeOptions:input.badgeOptions.map(()=>[0,0,0,0])},tables);
  const badgeAudit=build.actors.map((actor,index)=>({actor:actor.id,slots:actor.context.skillSlots,potentials:actor.context.potentials,
    mainSpBonus:actor.mainSpBonus,supportSpBonus:actor.supportSpBonus,
    options:input.badgeOptions.slice(index*3,index*3+3).map((ids:number[])=>ids.filter(Boolean).map(id=>tables.badges![id])),
    attributes:Object.fromEntries(Object.keys(actor.base.attributes).map(Number).map(id=>[id,
      readCombatAttribute(actor.base.attributes,id,tables.attributeLimits)-readCombatAttribute(empty.actors[index]!.base.attributes,id,tables.attributeLimits)]).filter(([,delta])=>delta!==0))}));
  const profile=createExampleCombatModel({...await read('../guides/rotation-example'),live:input},tables,{boss:28,distance:2,cinematics:true,diagnostics:true});
  if(process.env.ELI_INITIAL_AUDIT==='1'){
    const initial=createCombatRuntime(profile.scenario).initial();
    console.log('INITIAL',JSON.stringify(profile.build.actors.map(actor=>({id:actor.id,base:Object.fromEntries([1,3,6,8,17,56,57,85].map(id=>[id,readCombatAttribute(actor.base.attributes,id,tables.attributeLimits)])),attributes:Object.fromEntries([1,3,6,8,17,56,57,85].map(id=>[id,readCombatAttribute(profile.attributes(initial,String(actor.id)).attributes,id,tables.attributeLimits)])),rank:actor.context.buildLevel}))));
  }
  const uptime:Record<string,{seconds:number;maximum:number}>= {};
  const contributions:Record<string,Record<string,number>>={};
  const bossDebuffs={waterTaken:1,skillTaken:1,generalSkillTaken:1};
  const observedBuffs:Record<string,Set<number>>={};
  const settlement={breaks:[] as number[],brokenSamples:0,seasonalSamples:0,brokenDamage:0,normalDamage:0,brokenMultiplier:[] as number[],events:{} as Record<string,number>,actors:{} as Record<string,number>};
  const model=createCombatRuntime({...profile.scenario,recordActions:true,onEvent(state,event,api){
    const before=state.damage,wasBroken=state.boss!.brokenUntil>state.tick/60;
    profile.scenario.onEvent(state,event,api);
    for(const buff of Object.values(state.buffs))(observedBuffs[buff.owner]??=new Set()).add(buff.id);
    const delta=state.damage-before;
    if(delta>0)settlement.actors[event.actor]=(settlement.actors[event.actor]??0)+delta;
    if(delta>0){if(wasBroken)settlement.brokenDamage+=delta;else settlement.normalDamage+=delta;}
    if(!wasBroken&&state.boss!.brokenUntil>state.tick/60)settlement.breaks.push(state.tick/60);
    settlement.events[event.kind]=(settlement.events[event.kind]??0)+1;
    if(event.kind!=='profile-tick'||state.tick%60!==0||state.tick===0)return;
    const bossEffects=profile.attributes(state,'boss',2);
    bossDebuffs.waterTaken=Math.max(bossDebuffs.waterTaken,readCombatAttribute(bossEffects.attributes,35,tables.attributeLimits,false));
    bossDebuffs.skillTaken=Math.max(bossDebuffs.skillTaken,readScopedCombatAttribute(bossEffects.attributes,bossEffects.scoped,61,'element',1));
    bossDebuffs.generalSkillTaken=Math.max(bossDebuffs.generalSkillTaken,readCombatAttribute(bossEffects.attributes,53,tables.attributeLimits,false));
    if(Object.values(state.buffs).some(buff=>buff.id===631027010&&buff.owner==='boss'&&(buff.expires===null||buff.expires>state.tick/60)))settlement.seasonalSamples++;
    if(state.boss!.brokenUntil>state.tick/60){settlement.brokenSamples++;settlement.brokenMultiplier.push(readCombatAttribute(profile.attributes(state,'boss').attributes,86,tables.attributeLimits,false));}
    for(const buff of Object.values(state.buffs))if(['160','130'].includes(buff.source)&&['139','boss'].includes(buff.owner)){
      if(buff.expires!==null&&buff.expires<=state.tick/60)continue;
      const key=`${buff.source}:${buff.owner}:${buff.id}`;
      const row=uptime[key]??={seconds:0,maximum:0};row.seconds++;row.maximum=Math.max(row.maximum,buff.stacks);
    }
    for(const owner of ['139','boss'])for(const source of ['160','130']){
      const current=profile.attributes(state,owner).attributes;
      const without=profile.attributes({...state,buffs:Object.fromEntries(Object.entries(state.buffs).filter(([,buff])=>buff.source!==source))},owner).attributes;
      const bucket=contributions[`${source}:${owner}`]??={};
      for(const id of new Set([...Object.keys(current),...Object.keys(without)])){
        const delta=readCombatAttribute(current,Number(id),tables.attributeLimits)-readCombatAttribute(without,Number(id),tables.attributeLimits);
        if(delta)bucket[id]=(bucket[id]??0)+delta/180;
      }
    }
  }});
  const [result]=evaluateCombatPolicies(model,[makeCyclePolicy({hotaruHold:2,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:true},'139',['160','130'])],180,60,profile.boss.switchRate);
  if(process.env.ELI_BUFF_AUDIT==='1')console.log(JSON.stringify({settlement,diagnostics:Object.fromEntries(Object.entries(result!.state.script).filter(([key])=>key.startsWith('diagnostic:'))),boss:{level:result!.state.boss!.level,hp:result!.state.boss!.hp,maxHp:result!.state.boss!.maxHp,environment:result!.state.boss!.attributes[96],toughness:profile.boss.toughness,brokenDuration:profile.boss.brokenDuration},score:result!.damageScore}));
  expect(result!.damageScore).toBe(506090);
  if(process.env.ELI_NATIVE_COMPARE==='1')writeFileSync('reports/private-combat-record/simulator-buffs.json',JSON.stringify(Object.fromEntries(Object.entries(observedBuffs).map(([actor,ids])=>[actor,[...ids]]))));
  expect(settlement.seasonalSamples).toBeGreaterThan(100);
  expect(bossDebuffs.waterTaken).toBeCloseTo(2.103);
  expect(bossDebuffs.skillTaken).toBeCloseTo(1.324);
  expect(bossDebuffs.generalSkillTaken).toBeCloseTo(1.4);
  if(process.env.ELI_ACTION_AUDIT==='1')console.log(JSON.stringify({actions:result!.state.actionLog?.filter(row=>row.actor==='139'&&row.action==='139:skill').slice(0,5),combo:profile.scenario.actions.find(row=>row.id==='139:skill')?.combo.events.filter(row=>row.event.hitDamageId===139310002).map(row=>row.time)}));
  expect(build.actors.map(actor=>actor.context.skillSlots)).toEqual([{2:13,4:8,5:4},{2:13,4:9,5:8},{2:13,4:8,5:8}]);
  expect(build.actors.map(actor=>actor.supportSpBonus)).toEqual([0,.4,.17]);
  expect(build.actors[0]!.context.potentials[513913]).toBe(7);
  expect(build.actors[0]!.context.potentials[513943]).toBe(7);
  expect(build.actors[1]!.context.potentials[516029]).toBe(6);
  expect(build.actors[2]!.context.potentials[513025]).toBe(7);
  expect(badgeAudit.map(actor=>actor.attributes[23])).toEqual([150,53,93]);
  expect(badgeAudit[0]!.attributes[17]).toBeCloseTo(.12);
  expect(uptime['160:139:16033011']?.maximum).toBe(3);
  expect(uptime['130:139:13033011']?.maximum).toBe(1);
  for(const id of [16000008,16000009,16023011,16028011,16029011,16030011,16030012,16094011,16096111])
    expect(uptime[`160:139:${id}`]?.seconds,`Willow buff ${id}`).toBeGreaterThan(100);
  expect(uptime['130:boss:13026011']?.maximum).toBe(9);
  expect(uptime['160:boss:16096211']?.seconds).toBe(180);
  expect(contributions['160:139']!['1']).toBeGreaterThan(27000);
  expect(contributions['130:139']!['1']).toBeGreaterThan(11088);
  expect(contributions['160:boss']!['35']).toBeGreaterThan(.4);
  expect(contributions['130:boss']!['35']).toBeGreaterThan(.4);
  expect(settlement.breaks).toHaveLength(8);
  expect(settlement.brokenSamples).toBe(80);
  expect(new Set(settlement.brokenMultiplier)).toEqual(new Set([1.5]));
  expect(Object.keys(result!.state.script).filter(key=>key.startsWith('diagnostic:miss:'))).toEqual([]);
  expect(Number(result!.state.script['diagnostic:hit:139:2:critChance'])/Number(result!.state.script['diagnostic:hit:139:2:count'])).toBeCloseTo(.87273,4);
  // Same party and policy, with only season 100025 disabled: the missing
  // water-mark callback reproduces the previous underprediction exactly.
  profile.boss.ability=0;
  const [withoutSeason]=evaluateCombatPolicies(createCombatRuntime(profile.scenario),[makeCyclePolicy({hotaruHold:2,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:true},'139',['160','130'])],180,60,profile.boss.switchRate);
  expect(result!.damageScore-withoutSeason!.damageScore).toBeGreaterThan(50000);
},60000);
