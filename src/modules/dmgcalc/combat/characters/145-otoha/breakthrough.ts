/**
 * 오토하 (145): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character145BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '145:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 14596111, recipient: 'target' }],
  },
  {
    id: '145:lb2',
    event: 'party-ultimate-cast',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14596211 }],
  },
  {
    id: '145:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'damageType') === 3,
    effects: [{ kind: 'add-buff', id: 14596311, recipient: 'group:dark-players' }],
  },
  {
    id: '145:lb4',
    event: 'dark-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 14596411 }],
  },
  {
    id: '145:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14596511 }],
  },
];
