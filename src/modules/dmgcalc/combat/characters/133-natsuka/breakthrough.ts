/**
 * 나츠카 (133): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character133BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '133:lb1:on',
    event: 'qualified-ultra-tornado-spawned',
    breakthrough: 1,
    when: (context) => procFact(context, 'ultraTornadoCount') === 1,
    effects: [{ kind: 'add-buff', id: 13396111, recipient: 'party' }],
  },
  {
    id: '133:lb1:off',
    event: 'qualified-ultra-tornado-finished',
    breakthrough: 1,
    when: (context) => procFact(context, 'ultraTornadoCount') === 0,
    effects: [{ kind: 'remove-buff', id: 13396111, recipient: 'party' }],
  },
  {
    id: '133:lb2:count',
    event: 'own-hit',
    breakthrough: 2,
    when: (context) => context.tags.includes(combatTagHash('133_TalentSkill')),
    counters: [{ key: '133:skill-hits', add: 1 }],
    effects: [],
  },
  {
    id: '133:lb2:cast',
    event: 'own-skill-cast',
    breakthrough: 2,
    when: (context, state) =>
      context.time > 0 && (state.counters['133:skill-hits'] ?? 0) >= context.parameter(13396212),
    cooldown: { parameter: 13396211 },
    counters: [{ key: '133:skill-hits', set: 0 }],
    effects: [{ kind: 'add-buff', id: 13396211 }],
  },
  {
    id: '133:lb3',
    event: 'own-hit',
    breakthrough: 3,
    when: (context) => context.tags.includes(combatTagHash('133_TalentSkill')),
    effects: [{ kind: 'add-buff', id: 13396311, recipient: 'target' }],
  },
  {
    id: '133:lb4',
    event: 'wind-mark-triggered',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 13396411 }],
  },
  {
    id: '133:lb5',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      context.tags.includes(combatTagHash('133Hit')) && procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 13396511 }],
  },
];
