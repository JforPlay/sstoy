/**
 * 엘리 (139): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character139BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '139:lb1:skill',
    event: 'before-own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'once', id: 13996111 }],
  },
  {
    id: '139:lb1:stage',
    event: 'before-own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'firstStageUltraBuff') === true,
    effects: [{ kind: 'once', id: 13996121 }],
  },
  {
    id: '139:lb2:first',
    event: 'own-ultimate-first-stage-start',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13996221 }],
  },
  {
    id: '139:lb2:second',
    event: 'own-ultimate-second-stage-start',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 13996211 }],
  },
  {
    id: '139:lb3',
    event: 'player-water-buff-added-to-monster',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 13996311 }],
  },
  {
    id: '139:lb4:cast',
    event: 'own-ultimate-cast',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13996411 }],
  },
  {
    id: '139:lb4:mark',
    event: 'before-own-water-mark-2',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13996411 }],
  },
  {
    id: '139:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13996511 }],
  },
];
