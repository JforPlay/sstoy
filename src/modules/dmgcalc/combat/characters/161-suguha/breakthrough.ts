/**
 * 스구하 (161): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

/**
 * 11/13 client ParallelScript: note the legacy m2/m4 field names do not
 * match their final talent levels. Keep the actual initialized buff IDs.
 */
export const character161BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '161:lb1',
    event: 'player-earth-buff-added',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 16196111, recipient: 'target' }],
  },
  {
    id: '161:lb2',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => procFact(context, 'damageType') === 1,
    effects: [{ kind: 'add-buff', id: 16196212 }],
  },
  {
    id: '161:lb3',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 16196311, recipient: 'group:earth-players' }],
  },
  {
    id: '161:lb4:party',
    event: 'earth-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 16196211, recipient: 'party' }],
  },
  {
    id: '161:lb4:self',
    event: 'earth-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 16196411 }],
  },
  {
    id: '161:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      procFact(context, 'damageType') === 1 && procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 16196511 }],
  },
];
