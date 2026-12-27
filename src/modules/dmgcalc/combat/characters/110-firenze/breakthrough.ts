/**
 * 피렌 (110): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

/**
 * _11001/Parallel.cs explicitly maintains fsEntitys. These avatar recipients
 * are mandatory facts, not all party members or arbitrary friendly summons.
 */
export const character110BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '110:lb1',
    event: 'before-own-dark-mark',
    breakthrough: 1,
    effects: [
      { kind: 'add-buff', id: 11096111 },
      { kind: 'add-buff', id: 11096121, recipient: 'group:avatars' },
    ],
  },
  {
    id: '110:lb2',
    event: 'own-avatar-spawned',
    breakthrough: 2,
    effects: [
      { kind: 'add-buff', id: 11096211 },
      { kind: 'add-buff', id: 11096221, recipient: 'group:avatars' },
    ],
  },
  {
    id: '110:lb3',
    event: 'own-skill-cast',
    breakthrough: 3,
    effects: [
      { kind: 'add-buff', id: 11096311 },
      { kind: 'add-buff', id: 11096321, recipient: 'group:avatars' },
    ],
  },
  {
    id: '110:lb4',
    event: 'monster-dark-buff-added',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11096411 }],
  },
  {
    id: '110:lb5',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => procFact(context, 'allDark') === true,
    effects: [{ kind: 'add-buff', id: 11096511 }],
  },
];
