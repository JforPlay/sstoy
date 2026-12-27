/**
 * 샤통 (114): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character114BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '114:lb1',
    event: 'player-fire-buff-added',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11496111 }],
  },
  {
    id: '114:lb2',
    event: 'own-crit',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11496211 }],
  },
  {
    id: '114:lb3',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11496311 }],
  },
  {
    id: '114:lb4',
    event: 'before-own-hit',
    breakthrough: 4,
    when: (context) =>
      context.tags.includes(combatTagHash('Ultra')) &&
      context.buffs.count(context.actor, 11440003) > 0,
    effects: [{ kind: 'once', id: 11496411 }],
  },
  {
    id: '114:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 11496511 }],
  },
];
