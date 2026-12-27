/**
 * 카에데 (121): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

/**
 * Shared _12101/ParallelScript.cs CheckTalentLevel(1..5) hooks. LB2 reads
 * the controlled member's shield (adapter fact mainHasShield). LB5: any fire
 * player's crit.
 */
export const character121BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '121:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 12196111, recipient: 'target' }],
  },
  {
    id: '121:lb2',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) => procFact(context, 'mainHasShield') === true,
    effects: [{ kind: 'once', id: 12196211 }],
  },
  {
    id: '121:lb3',
    event: 'player-fire-buff-added',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 12196311, recipient: 'group:fire-players' }],
  },
  {
    id: '121:lb4',
    event: 'before-own-hit',
    breakthrough: 4,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 12196411 }],
  },
  {
    id: '121:lb5',
    event: 'party-crit',
    breakthrough: 5,
    when: (context) => procFact(context, 'element') === 2,
    effects: [{ kind: 'add-buff', id: 12196511, recipient: 'target' }],
  },
];
