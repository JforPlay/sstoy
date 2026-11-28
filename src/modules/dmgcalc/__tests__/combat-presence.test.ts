import {expect,it} from 'vitest';
import {combatActorPresent,combatActorResident} from '../core/combat-presence';
import type {CombatRuntimeState} from '../core/combat-runtime';

it('keeps resident supports present between motions and clears presence on exit',()=>{
  const state={motions:{},supportScripts:{'160':{resident:true,onField:true},'158':{resident:true},'140':{residentUntil:20}}} as unknown as CombatRuntimeState;
  for(const actor of ['139','160','158','140']){
    expect(combatActorResident(state,actor,'139',10)).toBe(true);
    expect(combatActorPresent(state,actor,'139',10)).toBe(true);
  }
  state.supportScripts!['160']={resident:false,onField:false};
  expect(combatActorResident(state,'160','139',10)).toBe(false);
  expect(combatActorPresent(state,'160','139',10)).toBe(false);
  expect(combatActorResident(state,'140','139',21)).toBe(false);
});
it('does not confuse a transient support cast with residency',()=>{
  const state={motions:{'130':{}},supportScripts:{}} as unknown as CombatRuntimeState;
  expect(combatActorPresent(state,'130','139',0)).toBe(true);
  expect(combatActorResident(state,'130','139',0)).toBe(false);
});
