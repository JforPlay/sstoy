import {expect,it} from 'vitest';
import {combatSkillSlotFromFlags} from '../core/combat-skill-slots';
it('uses native feature-bit precedence for casts and action endings',()=>{
  for(const [flags,slot] of [[0,0],[1,0],[2,5],[4,2],[8,3],[16,1],[32,4],[64,0],[66,5],[36,2],[48,4]])
    expect(combatSkillSlotFromFlags(flags!)).toBe(slot);
});
