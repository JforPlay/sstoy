import {describe,it,expect} from 'vitest';
import {createCombatRuntime,type CombatScenario} from '../core/combat-runtime';
import {combatActionStatus,normalAttackPending,attackReleasePending} from '../core/combat-action-status';
import {makeCyclePolicy} from '../core/combat-optimizer';
import type {CombatTimelineEvent,CompiledCombo} from '../core/combat-timeline';
const hit={type:1} as CombatTimelineEvent;
const combo:CompiledCombo={duration:1,activationEnd:.5,phases:[{time:0,execute:255,break:255,executeSkills:[],breakSkills:[]}],events:[{time:.2,event:hit,occurrence:0},{time:.4,event:hit,occurrence:1}]};
function setup(automatic=false,completeAttackEvents=false){
  const scenario:CombatScenario={fps:60,recordActions:true,completeAttackEvents,actors:[{id:'main',main:true,spCapacity:10000,efficiency:1}],
    actions:[{id:'main:normal',actor:'main',flag:2,automatic,cooldown:0,cooldownTiming:'start',spCost:0,skillKey:null,spBudget:null,combo},
      {id:'main:skill',actor:'main',flag:4,cooldown:10,cooldownTiming:'start',spCost:0,skillKey:null,spBudget:null,combo:{...combo,events:[]}}],
    ...(automatic?{automatic:()=> 'main:normal'}:{}),
    onEvent:(_state,event,api)=>{if(event.kind==='combo')api.damage(10);}};
  return createCombatRuntime(scenario);
}
describe('action ending details',()=>{
  it('compares completing all releases against an early cancel, without waiting for projectile impacts',()=>{
    const model=setup(false,true);
    let state=model.cast(model.initial(),'main:normal',0).state;
    state=model.advance(state,.3).state;
    expect(state.damage).toBe(10);
    expect(attackReleasePending(state,'main')).toBe(true);
    expect(model.actions(state,.3)).not.toContain('main:skill');
    state=model.advance(state,.4).state;
    expect(state.damage).toBe(20);
    expect(attackReleasePending(state,'main')).toBe(false);
    state.queue.push({kind:'impact',actor:'main',tick:60,sequence:999,hitId:1});
    expect(model.actions(state,.4)).toContain('main:skill');
    state=model.cast(state,'main:skill',.4).state;
    expect(state.actionLog![0]!.cancelledAttackEvents).toBe(0);
    expect(state.queue.some(event=>event.kind==='impact')).toBe(true);
  });
  it('also protects pending releases from automatic action transitions',()=>{
    const model=setup(true,true);
    const state=model.advance(model.initial(),.3).state;
    expect(state.counts['main:normal']).toBe(1);
    expect(state.damage).toBe(10);
    expect(attackReleasePending(state,'main')).toBe(true);
  });
  it.each([[.1,'발동 전 취소',0,2],[.3,'일부 발동 취소',1,1],[.6,'후딜 캔슬',2,0]] as const)('classifies an interruption at %s seconds', (time,label,released,cancelled)=>{
    const model=setup();let state=model.cast(model.initial(),'main:normal',0).state;
    state=model.advance(state,time).state;state=model.cast(state,'main:skill',time).state;
    const row=state.actionLog![0]!;
    expect(combatActionStatus(row)).toBe(label);
    expect(row.attackEvents).toBe(released);expect(row.cancelledAttackEvents).toBe(cancelled);
    expect(state.damage).toBe(released*10);
  });
  it('keeps normal completion distinct from interruption',()=>{
    const model=setup(),state=model.advance(model.cast(model.initial(),'main:normal',0).state,1).state;
    expect(combatActionStatus(state.actionLog![0]!)).toBe('종료');
    expect(state.damage).toBe(20);
  });
  it('does not repeatedly restart an automatic normal before its first release',()=>{
    const model=setup(true),state=model.advance(model.initial(),.18).state;
    expect(state.counts['main:normal']).toBe(1);
    expect(normalAttackPending(state,'main')).toBe(true);
    const policy=makeCyclePolicy({hotaruHold:0,tiliaHold:0,ultimateHold:0,mainHold:0,supportsFirst:false},'main',[]);
    expect(policy.choose(state,['main:skill'],.18)).toBeNull();
    const next=model.advance(state,.2).state;
    expect(next.damage).toBe(10);
    expect(policy.choose(next,['main:skill'],.2)).toBe('main:skill');
  });
  it('does not relabel old unclassified logs as failed attacks',()=>{
    expect(combatActionStatus({interrupted:true} as any)).toBe('동작 전환');
    expect(combatActionStatus({interrupted:false,endReason:'battle-end'} as any)).toBe('전투 종료');
  });
});
