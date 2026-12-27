/**
 * 레이스 (143): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character143BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '143:lb1',
    event: 'own-wind-mark',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 14396111 }],
  },
  {
    id: '143:lb2',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 14396211 }],
  },
  {
    id: '143:lb3',
    event: 'player-or-summon-wind-buff-added-to-monster',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 14396311 }],
  },
  {
    id: '143:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => procFact(context, 'damageType') === 1,
    effects: [{ kind: 'add-buff', id: 14396411 }],
  },
  {
    id: '143:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      procFact(context, 'element') === 4 && procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 14396511 }],
  },
];
