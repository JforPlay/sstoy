/**
 * 나즈나 (156): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character156BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '156:lb5:initial',
    event: 'initialize',
    breakthrough: 5,
    when: (context) => procFact(context, 'allEarth') === true,
    effects: [{ kind: 'add-buff', id: 15696511, recipient: 'group:friends' }],
  },
  {
    id: '156:lb1',
    event: 'earth-mark-triggered',
    breakthrough: 1,
    effects: [{ kind: 'add-buff', id: 15696111, recipient: 'group:friends' }],
  },
  {
    id: '156:lb2:hit',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => context.tags.includes(combatTagHash('156UltraAtk')),
    effects: [{ kind: 'add-buff', id: 15696211, recipient: 'target' }],
  },
  {
    id: '156:lb2:once',
    event: 'before-party-hit',
    breakthrough: 2,
    when: (context) =>
      context.attacker === context.main && context.buffs.count(context.target, 15696211) > 0,
    effects: [{ kind: 'once', id: 15696211 }],
  },
  {
    id: '156:lb3',
    event: 'own-earth-mark-1-applied',
    breakthrough: 3,
    effects: [{ kind: 'add-buff', id: 15696311, recipient: 'target' }],
  },
  {
    id: '156:lb4',
    event: 'own-hit',
    breakthrough: 4,
    when: (context) => context.tags.includes(combatTagHash('SkillType')),
    effects: [{ kind: 'add-buff', id: 15696411, recipient: 'main' }],
  },
  {
    id: '156:lb5',
    event: 'player-minion-spawned',
    breakthrough: 5,
    when: (context) => procFact(context, 'allEarth') === true,
    effects: [{ kind: 'add-buff', id: 15696511, recipient: 'target' }],
  },
];
