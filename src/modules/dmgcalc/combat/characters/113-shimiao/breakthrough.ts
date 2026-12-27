/**
 * 시먀오 (113): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character113BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '113:lb1',
    event: 'own-ultimate-cast',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11396111 }],
  },
  {
    id: '113:lb2',
    event: 'own-water-mark-1',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11396211 }],
  },
  {
    id: '113:lb3:on',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) =>
      context.tags.some((tag) => [combatTagHash('MC'), combatTagHash('SS')].includes(tag)),
    effects: [{ kind: 'add-buff', id: 11396311 }],
  },
  {
    id: '113:lb3:off',
    event: 'own-ultimate-end',
    breakthrough: 3,
    effects: [{ kind: 'remove-buff', id: 11396311 }],
  },
  {
    id: '113:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => context.tags.includes(combatTagHash('NA')),
    effects: [{ kind: 'add-buff', id: 11396411 }],
  },
  {
    id: '113:lb5',
    event: 'own-killing-hit',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 11396511 }],
  },
];
