/**
 * 카시미라 (108): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

const ultra108 = combatTagHash('108_Ultra');
const skill108 = combatTagHash('108_Skill');

export const kasimiraBreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '108:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => context.tags.includes(ultra108),
    probability: { parameter: 10896111 },
    effects: [{ kind: 'add-buff', id: 10896111, recipient: 'party' }],
  },
  {
    id: '108:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.includes(skill108) && context.buffs.count(context.target, 1011) > 0,
    effects: [{ kind: 'once', id: 10896211 }],
  },
  {
    id: '108:lb3',
    event: 'own-hit',
    breakthrough: 3,
    probability: { parameter: 10896311 },
    effects: [{ kind: 'add-buff', id: 10896311, recipient: 'party' }],
  },
  {
    id: '108:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => context.tags.includes(skill108),
    cooldown: { parameter: 10896411, zeroIsUnset: true },
    effects: [{ kind: 'add-buff', id: 10896411 }],
  },
  {
    id: '108:lb5:on',
    event: 'other-ultimate',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 10896511 }],
  },
  {
    id: '108:lb5:off',
    event: 'own-ultimate-end',
    breakthrough: 5,
    effects: [{ kind: 'remove-buff', id: 10896511 }],
  },
];
