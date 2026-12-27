/**
 * 세이나 (112): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character112BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '112:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) =>
      context.tags.includes(combatTagHash('UltraAtk')) &&
      !context.buffs.count(context.actor, 11296111),
    effects: [{ kind: 'add-buff', id: 11296111 }],
  },
  {
    id: '112:lb2',
    event: 'own-wind-mark-1',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 11296211 }],
  },
  {
    id: '112:lb3',
    event: 'own-hit',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11296311 }],
  },
  {
    id: '112:lb4',
    event: 'own-killing-hit',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11296411 }],
  },
  {
    id: '112:lb5',
    event: 'own-hit',
    breakthrough: 5,
    when: (context) =>
      context.tags.includes(combatTagHash('NrmAtk')) &&
      !context.buffs.count(context.actor, 11296511),
    effects: [{ kind: 'add-buff', id: 11296511 }],
  },
];
