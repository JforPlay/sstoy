/**
 * 나즈나(이브) (166): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

const bell166 = combatTagHash('166MainSkillBell');
const cream166 = combatTagHash('166P3');
const fall166 = combatTagHash('166QiEFall');
const clamp166 = combatTagHash('P3CakeAtk');

/**
 * AIScript.Character._16601.ParallelScript talents. LB1 also raises the
 * P5 flying shark chance (adapter); LB4 needs a resident assist on field.
 */
export const character166BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '166:lb1',
    event: 'wind-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 16696112 }],
  },
  {
    id: '166:lb2:init',
    event: 'initialize',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 16696111 }],
  },
  {
    id: '166:lb2:bell',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) => context.tags.includes(bell166),
    effects: [{ kind: 'once', id: 16696211 }],
  },
  {
    id: '166:lb2:cream',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) => context.tags.includes(cream166),
    effects: [{ kind: 'once', id: 16696212 }],
  },
  {
    id: '166:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 16696311 }],
  },
  {
    id: '166:lb4',
    event: 'before-own-hit',
    breakthrough: 4,
    when: (context) =>
      (context.tags.includes(fall166) || context.tags.includes(clamp166)) &&
      procFact(context, 'assistResident') === true,
    effects: [{ kind: 'once', id: 16696411 }],
  },
  {
    id: '166:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 16696511 }],
  },
];
