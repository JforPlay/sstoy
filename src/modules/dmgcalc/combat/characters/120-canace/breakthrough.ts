/**
 * 카나체 (120): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character120BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '120:lb1',
    event: 'before-party-hit',
    breakthrough: 1,
    when: (context) => Number(procFact(context, 'huaWeaponCount')) > 0,
    effects: [{ kind: 'once', id: 12096111 }],
  },
  {
    id: '120:lb2',
    event: 'own-killing-hit',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 12096211 }],
  },
  {
    id: '120:lb3',
    event: 'before-own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('120_UltraHitTag')),
    uniqueBy: 'target',
    resetOn: 'own-ultimate-cast',
    effects: [{ kind: 'add-buff', id: 12096311, recipient: 'party' }],
  },
  {
    id: '120:lb4',
    event: 'wind-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 12096411 }],
  },
  {
    id: '120:lb5',
    event: 'before-party-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'boss') === false,
    effects: [{ kind: 'once', id: 12096511 }],
  },
];
