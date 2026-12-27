/**
 * 캐러멜 (147): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character147BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '147:lb1',
    event: 'own-dark-mark',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 14796111 }],
  },
  {
    id: '147:lb2',
    event: 'own-ultimate-end',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 14796211 }],
  },
  {
    id: '147:lb3:on',
    event: 'own-killing-hit',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 14796311 }],
  },
  {
    id: '147:lb3:off',
    event: 'own-ultimate-end',
    breakthrough: 3,
    effects: [{ kind: 'remove-buff', id: 14796311 }],
  },
  {
    id: '147:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) =>
      context.tags.some((tag) =>
        [combatTagHash('147NrmAtk'), combatTagHash('147NrmAtkP1')].includes(tag),
      ),
    effects: [{ kind: 'add-buff', id: 14796411 }],
  },
  {
    id: '147:lb5',
    event: 'own-skill-end',
    breakthrough: 5,
    effects: [{ kind: 'add-buff', id: 14796511 }],
  },
];
