/**
 * 크루니스(새해) (159): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';

export const character159BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '159:lb1',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'damageType') === 2,
    effects: [{ kind: 'add-buff', id: 15996111, recipient: 'target' }],
  },
  {
    id: '159:lb2:on',
    event: 'player-earth-buff-added',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 15996211 }],
  },
  {
    id: '159:lb2:once',
    event: 'before-party-hit',
    breakthrough: 2,
    when: (context) => context.buffs.count(context.actor, 15996211) > 0,
    effects: [{ kind: 'once', id: 15996211 }],
  },
  {
    id: '159:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'damageType') === 3,
    effects: [{ kind: 'add-buff', id: 15996311, recipient: 'target' }],
  },
  {
    id: '159:lb4',
    event: 'own-skill-cast',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 15996411 }],
  },
  {
    id: '159:lb5',
    event: 'before-party-hit',
    breakthrough: 5,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 15996511 }],
  },
];
