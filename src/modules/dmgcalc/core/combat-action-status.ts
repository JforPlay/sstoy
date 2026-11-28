import type {CombatActionLog,CombatRuntimeState} from './combat-runtime';
import type {CombatTimelineEvent} from './combat-timeline';

// Direct hitboxes, projectiles and areas. Custom callbacks can launch attacks
// too; keep those separate rather than claiming that a callback was a hit.
export const isAttackEvent=(event:CombatTimelineEvent)=>[1,2,5].includes(event.type);
export const isActionEffectEvent=(event:CombatTimelineEvent)=>[0,1,2,3,5,7].includes(event.type);
/** Only unreleased, animation-bound attacks are lost to an interruption.
 * Independent projectiles/areas have no matching motion token. */
export function attackReleasePending(state:CombatRuntimeState,actor:string):boolean{
  const motion=state.motions[actor];
  return Boolean(motion&&state.queue.some(event=>event.actor===actor&&event.token===motion.token
    &&event.kind==='combo'&&event.tick>=state.tick&&event.comboEvent&&isAttackEvent(event.comboEvent)));
}
export function normalAttackPending(state:CombatRuntimeState,actor:string,fps=60):boolean{
  const motion=state.motions[actor];
  if(!motion||motion.flag!==2)return false;
  const first=motion.combo.events.find(row=>isAttackEvent(row.event))??motion.combo.events.find(row=>row.event.type===0);
  return Boolean(first&&(state.tick-motion.started)/fps+1e-9<first.time);
}
export function combatActionStatus(row:CombatActionLog):string{
  if(row.endReason==='battle-end')return '전투 종료';
  if(!row.interrupted)return '종료';
  if(row.endReason==='recovery-cancel')return '후딜 캔슬';
  if(row.endReason==='before-attack-cancel')return '발동 전 취소';
  if(row.endReason==='partial-cancel')return '일부 발동 취소';
  return '동작 전환';
}
