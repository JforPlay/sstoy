/**
 * 플로라 (126): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character126BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '126:lb1',
    event: 'before-party-settlement',
    breakthrough: 1,
    when: (context) => procFact(context, 'fireMark') === true,
    effects: [{ kind: 'add-buff', id: 12696111, recipient: 'attacker' }],
  },
  {
    id: '126:lb2',
    event: 'before-party-hit',
    breakthrough: 2,
    when: (context) =>
      context.attacker === context.main && Number(procFact(context, 'mainHpFraction')) >= 0.5,
    effects: [{ kind: 'once', id: 12696211, source: 'main' }],
  },
  {
    id: '126:lb3',
    event: 'own-fire-mark-1-applied',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 12696311, recipient: 'party' }],
  },
  {
    id: '126:lb4',
    event: 'fire-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 12696411, recipient: 'main' }],
  },
  {
    id: '126:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => procFact(context, 'allFire') === true,
    effects: [{ kind: 'add-buff', id: 12696511, recipient: 'party' }],
  },
];
