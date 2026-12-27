/**
 * 호타루 (115): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const hotaruBreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '115:lb1',
    event: 'light-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11596111, recipient: 'target' }],
  },
  {
    id: '115:lb2',
    event: 'entry-end',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11596211 }],
  },
  {
    id: '115:lb3',
    event: 'own-hit',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11596311, recipient: 'target' }],
  },
  {
    id: '115:lb4',
    event: 'player-light-buff',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11596411 }],
  },
  {
    id: '115:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 11596511 }],
  },
];
