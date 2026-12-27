/**
 * 틸리아 (107): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const tiliaBreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '107:lb1',
    event: 'marked-target-hit',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 10796111, recipient: 'attacker' }],
  },
  {
    id: '107:lb2',
    event: 'main-ultimate',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 10796211, recipient: 'main' }],
  },
  {
    id: '107:lb3',
    event: 'own-light-mark-applied',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 10796311, recipient: 'party' }],
  },
  {
    id: '107:lb4',
    event: 'light-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 10796411, recipient: 'main' }],
  },
  {
    id: '107:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => Number(procFact(context, 'lightCount')) >= 3,
    effects: [{ kind: 'add-buff', id: 10796511, recipient: 'party' }],
  },
];
