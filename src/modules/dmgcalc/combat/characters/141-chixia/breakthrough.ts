/**
 * 치시아 (141): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character141BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '141:lb1',
    event: 'before-player-or-minion-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'fireMark') === true,
    effects: [{ kind: 'once', id: 14196111 }],
  },
  {
    id: '141:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) => context.tags.includes(combatTagHash('141_Ultra_Hurt')),
    effects: [{ kind: 'once', id: 14196211 }],
  },
  {
    id: '141:lb3',
    event: 'own-ultimate-start',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 14196311, recipient: 'group:friends' }],
  },
  {
    id: '141:lb4',
    event: 'fire-mark-triggered',
    breakthrough: 4,
    effects: [
      { kind: 'add-buff', id: 14196411 },
      { kind: 'add-buff', id: 14196411, recipient: 'group:owned-minions' },
    ],
  },
  {
    id: '141:lb5',
    event: 'before-own-or-minion-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14196511 }],
  },
];
