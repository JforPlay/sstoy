/**
 * 미스티 (135): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { type CombatProcRule } from '../../effects/procs';

export const character135BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '135:lb1',
    event: 'qualified-summon-spawned',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 13596111, recipient: 'group:friends' }],
  },
  {
    id: '135:lb2',
    event: 'qualified-summon-spawned',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13596211, recipient: 'target' }],
  },
  {
    id: '135:lb3',
    event: 'qualified-summon-died',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 13596311, recipient: 'group:friends' }],
  },
  {
    id: '135:lb4',
    event: 'qualified-summon-attack',
    breakthrough: 4,
    effects: [
      { kind: 'add-buff', id: 13596411 },
      { kind: 'add-buff', id: 13596411, recipient: 'attacker' },
    ],
  },
  {
    id: '135:lb5:buff',
    event: 'qualified-summon-spawned',
    breakthrough: 5,
    when: (context) => context.buffs.count(context.actor, 13596521) > 0,
    effects: [{ kind: 'add-buff', id: 13596511, recipient: 'target' }],
  },
  {
    id: '135:lb5:count',
    event: 'qualified-summon-spawned',
    breakthrough: 5,
    when: (context) => !context.buffs.count(context.actor, 13596521),
    counters: [{ key: '135:summons', add: 1 }],
    effects: [],
  },
  {
    id: '135:lb5:mark',
    event: 'qualified-summon-spawned',
    breakthrough: 5,
    when: (_context, state) => (state.counters['135:summons'] ?? 0) >= 5,
    cooldown: { parameter: 13596511, zeroIsUnset: true },
    counters: [{ key: '135:summons', set: 0 }],
    effects: [{ kind: 'add-buff', id: 13596521 }],
  },
];
