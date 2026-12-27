/**
 * 시아 (155): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character155BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '155:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => context.tags.includes(combatTagHash('155_Ultra')),
    effects: [{ kind: 'add-buff', id: 15596111 }],
  },
  {
    id: '155:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.includes(combatTagHash('155_Ultra')) &&
      procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 15596211 }],
  },
  {
    id: '155:lb3',
    event: 'own-light-mark',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 15596311 }],
  },
  {
    id: '155:lb4:on',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => procFact(context, 'slot') === 2,
    effects: [{ kind: 'add-buff', id: 15596411 }],
  },
  {
    id: '155:lb4:off',
    event: 'own-ultimate-end',
    breakthrough: 4,
    effects: [{ kind: 'remove-buff', id: 15596411 }],
  },
  {
    id: '155:lb5',
    event: 'player-light-buff',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 15596511 }],
  },
];
