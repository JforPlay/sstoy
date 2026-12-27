/**
 * 미네르바 (132): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character132BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '132:lb1',
    event: 'light-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 13296111, recipient: 'target' }],
  },
  {
    id: '132:lb2',
    event: 'own-ultimate-start',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13296211 }],
  },
  {
    id: '132:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('132_Ultra')),
    effects: [{ kind: 'add-buff', id: 13296311, recipient: 'target' }],
  },
  {
    id: '132:lb4',
    event: 'party-skill-cast',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13296411 }],
  },
  {
    id: '132:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13296511 }],
  },
];
