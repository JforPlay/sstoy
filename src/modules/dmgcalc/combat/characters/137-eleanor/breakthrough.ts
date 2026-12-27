/**
 * 엘레노어 (137): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character137BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '137:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) =>
      context.tags.some((tag) =>
        [combatTagHash('137NrmAtk'), combatTagHash('137UAVAllAtk')].includes(tag),
      ),
    effects: [{ kind: 'add-buff', id: 13796111, recipient: 'target' }],
  },
  {
    id: '137:lb2',
    event: 'player-wind-mark-triggered',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13796211 }],
  },
  {
    id: '137:lb3',
    event: 'player-wind-buff-added',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 13796311, recipient: 'group:wind-players' }],
  },
  {
    id: '137:lb4',
    event: 'own-skill-cast',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13796411 }],
  },
  {
    id: '137:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13796511 }],
  },
];
