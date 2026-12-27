/**
 * 나노하 (119): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character119BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '119:lb1:on',
    event: 'own-summon-event',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11996111 }],
  },
  {
    id: '119:lb1:off',
    event: 'own-summon-died',
    breakthrough: 1,
    when: (context) => procFact(context, 'remainingOwnedSummons') === 0,
    effects: [{ kind: 'remove-buff', id: 11996111 }],
  },
  {
    id: '119:lb2',
    event: 'own-wind-mark-2',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11996211 }],
  },
  {
    id: '119:lb3:skill',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11996311 }],
  },
  {
    id: '119:lb3:ult',
    event: 'own-ultimate-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11996311 }],
  },
  {
    id: '119:lb4',
    event: 'before-own-settlement',
    breakthrough: 4,
    when: (context) => context.tags.includes(combatTagHash('119NrmAtk')),
    effects: [{ kind: 'add-buff', id: 11996411 }],
  },
  {
    id: '119:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 11996511 }],
  },
];
