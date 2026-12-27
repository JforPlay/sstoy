/**
 * 세이나(기원) (162): Breakthrough
 * Combat effects unlocked by breakthroughs
 */

import { procFact, type CombatProcRule } from '../../effects/procs';
import { combatTagHash } from '../../common/tags';

export const character162BreakthroughRules: readonly CombatProcRule[] = [
  {
    id: '162:lb1:once',
    event: 'before-own-hit',
    breakthrough: 1,
    when: (context) => procFact(context, 'burstUltraBuff') === true,
    effects: [{ kind: 'once', id: 16296111 }],
  },
  {
    id: '162:lb1:burst',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) =>
      !context.buffs.count(context.actor, 16296111) &&
      procFact(context, 'burstPotential43') === false,
    effects: [
      { kind: 'add-buff', id: 16296111 },
      { kind: 'add-buff', id: 16290003 },
    ],
  },
  {
    id: '162:lb1:burst43',
    event: 'own-hit',
    breakthrough: 1,
    when: (context) =>
      !context.buffs.count(context.actor, 16296111) &&
      procFact(context, 'burstPotential43') === true,
    effects: [
      { kind: 'add-buff', id: 16296111 },
      { kind: 'add-buff', id: 16243011 },
    ],
  },
  {
    id: '162:lb2:init',
    event: 'initialize',
    breakthrough: 2,
    effects: [{ kind: 'add-buff', id: 16296211 }],
  },
  {
    id: '162:lb2:rapier',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.includes(combatTagHash('QingSuper')) && procFact(context, 'glimmer') === true,
    effects: [{ kind: 'once', id: 16296211 }],
  },
  {
    id: '162:lb2:claymore',
    event: 'before-own-hit',
    breakthrough: 2,
    when: (context) =>
      context.tags.includes(combatTagHash('ZhongSuper')) && procFact(context, 'glimmer') === true,
    effects: [{ kind: 'once', id: 16296221 }],
  },
  {
    id: '162:lb3',
    event: 'before-own-hit',
    breakthrough: 3,
    when: (context) => procFact(context, 'eliteOrBoss') === true,
    effects: [{ kind: 'once', id: 16296311 }],
  },
  {
    id: '162:lb4',
    event: 'own-light-mark',
    breakthrough: 4,
    effects: [{ kind: 'add-buff', id: 16296411 }],
  },
  {
    id: '162:lb5:rapier',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      context.tags.includes(combatTagHash('QingAndQi')) &&
      Number(procFact(context, 'hpFraction')) >= 0.2,
    effects: [{ kind: 'once', id: 16296511 }],
  },
  {
    id: '162:lb5:claymore',
    event: 'before-own-hit',
    breakthrough: 5,
    when: (context) =>
      context.tags.includes(combatTagHash('Zhong')) &&
      Number(procFact(context, 'hpFraction')) >= 0.2,
    effects: [{ kind: 'once', id: 16296521 }],
  },
];
