/**
 * 그레이 (149): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const grayBreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '149:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => context.tags.includes(combatTagHash('149_Skill')),
    cooldown: { seconds: 1 },
    effects: [{ kind: 'add-buff', id: 14996111 }],
  },
  {
    id: '149:lb2',
    event: 'own-earth-mark',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14996211 }],
  },
  {
    id: '149:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('149_Ultra')),
    effects: [{ kind: 'add-buff', id: 14996311 }],
  },
  {
    id: '149:lb4',
    event: 'earth-buff-added',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 14996411 }],
  },
  {
    id: '149:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14996511 }],
  },
];
