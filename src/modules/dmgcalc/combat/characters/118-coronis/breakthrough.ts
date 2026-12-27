/**
 * 크루니스 (118): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character118BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '118:lb1',
    event: 'dark-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 11896111, recipient: 'party' }],
  },
  {
    id: '118:lb2:single',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.some((tag) =>
        [combatTagHash('118_Sup_Atk'), combatTagHash('118_Main_Atk')].includes(tag),
      ) && Number(procFact(context, 'hitTargetCount')) <= 1,
    effects: [{ kind: 'once', id: 11896221 }],
  },
  {
    id: '118:lb2:multi',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.some((tag) =>
        [combatTagHash('118_Sup_Atk'), combatTagHash('118_Main_Atk')].includes(tag),
      ) && Number(procFact(context, 'hitTargetCount')) > 1,
    effects: [{ kind: 'once', id: 11896211 }],
  },
  {
    id: '118:lb3',
    event: 'own-ultimate-cast',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 11896311, recipient: 'party' }],
  },
  {
    id: '118:lb4',
    event: 'dark-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 11896411 }],
  },
  {
    id: '118:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 11896511 }],
  },
];
