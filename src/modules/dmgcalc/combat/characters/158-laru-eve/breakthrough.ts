/**
 * 라루(이브) (158): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character158BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '158:lb1:on',
    event: 'owned-minion-count-changed',
    breakthrough: 1,
    when: (context) => Number(procFact(context, 'ownedMinionCount')) > 0,
    effects: [{ kind: 'add-buff', id: 15896111, recipient: 'group:fire-players' }],
  },
  {
    id: '158:lb1:off',
    event: 'owned-minion-count-changed',
    breakthrough: 1,
    when: (context) => procFact(context, 'ownedMinionCount') === 0,
    effects: [{ kind: 'remove-buff', id: 15896111, recipient: 'group:fire-players' }],
  },
  {
    id: '158:lb2',
    event: 'fire-mark-triggered',
    breakthrough: 2,
    effects: [
      { kind: 'add-buff', id: 15896211 },
      { kind: 'add-buff', id: 15896221, recipient: 'group:owned-minions' },
    ],
  },
  // Native numbering intentionally differs: talent three uses OnceId 15896511.
  {
    id: '158:lb3',
    event: 'before-own-or-minion-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 15896511 }],
  },
  {
    id: '158:lb4:on',
    event: 'own-shield-state-changed',
    breakthrough: 4,
    when: (context) => procFact(context, 'hasShield') === true,
    effects: [
      { kind: 'add-buff', id: 15896411 },
      { kind: 'add-buff', id: 15896411, recipient: 'group:owned-minions' },
    ],
  },
  {
    id: '158:lb4:off',
    event: 'own-shield-state-changed',
    breakthrough: 4,
    when: (context) => procFact(context, 'hasShield') === false,
    effects: [
      { kind: 'remove-buff', id: 15896411 },
      { kind: 'remove-buff', id: 15896411, recipient: 'group:owned-minions' },
    ],
  },
  {
    id: '158:lb5',
    event: 'own-transform-skill-created',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 15896311, recipient: 'group:fire-players' }],
  },
];
