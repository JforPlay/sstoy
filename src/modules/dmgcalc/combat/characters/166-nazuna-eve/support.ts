/**
 * 나즈나(이브) (166): Support
 * Combat rules when used as a support
 */

import { combatTagHash as hash } from '../../common/tags';
import type { SupportCombatAdapter } from '../adapter';
import type { SupportFactoryContext } from '../registry';
import {
  T166,
  initialCream166,
  tickCream166,
  cakeBuff166,
  windMark166,
  perkReady166,
  type Cream166State,
} from './main';

// =============================================================================
// TYPES
// =============================================================================

interface Nazuna166SupportState extends Cream166State, Record<string, unknown> {
  cd: Record<string, number>;
  ocean: boolean;
  buff42: boolean;
  p42Next: number;
}

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Nazuna (Eve) (166) support. Source: AIScript.Character._16601
 * (ParallelScript, ParallelScript_Support, SkillScript_Support, CreamShoot).
 */
const IMPACT = hash('SkillSupDashBoom');
const OCEAN = hash('SkillSupCakeOcean');
const OCEAN_TAG = 'AreaEffect_166_SkillSup_CreamOcean';
const WIND = 4;
const SUPPORT = 3;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Create the combat rules for the selected potentials
 */
export function createSupport166(
  potentials: Record<number, number>,
  _context?: SupportFactoryContext,
): SupportCombatAdapter<Nazuna166SupportState> {
  const has = (index: number) => Boolean(potentials[516600 + index]);
  // SkillScript_Support: mount until anticipation ends, then each charge
  // runs until it collides and rebounds until recovery; the dismount plays
  // in full. The point boss is inside the 2m collision circle, so the
  // collision lands on 166SupDashAtkStart (0.55s into Skill_Sup_Dash).
  const charges = 1 + (has(21) ? 3 : 0);
  const dash = [
    ...Array.from({ length: charges }, () => [
      { tag: 'Skill_Sup_Dash', enterEvent: '166-dash-start', until: 0.55 },
      { tag: 'Skill_Sup_Dash_Back', enterEvent: '166-dash-hit', until: 'activation' as const },
    ]).flat(),
  ];
  const ocean = `${OCEAN_TAG}${has(23) && has(28) ? '_P23P28' : has(28) ? '_P28' : has(23) ? '_P23' : ''}`;

  return {
    potentials: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43].map(
      (n) => 516600 + n,
    ),
    actions: () => [
      {
        kind: 'skill',
        skill: 16632000,
        tag: 'Skill_Sup_Dash_Ready',
        chain: [
          { tag: 'Skill_Sup_Dash_Ready', until: 'anticipation' },
          ...dash,
          { tag: 'Skill_Sup_Dash_End' },
        ],
      },
      { kind: 'ultimate', skill: 16640000, tag: 'Ultra' },
    ],

    initialize(api) {
      const supports = api.party.filter((actor) => api.actorInfo(actor).job === SUPPORT).length;

      if (has(31) && api.party.every((actor) => api.actorInfo(actor).element === WIND)) {
        for (const actor of api.party) {
          api.buffs.add(actor, 16631011, api.actor);
        }
        api.buffs.add(api.actor, 16631012, api.actor);
      }

      if (has(33) && supports === 1) {
        api.buffs.add(api.actor, 16633011, api.actor);
      }

      return { ...initialCream166(), cd: {}, ocean: false, buff42: false, p42Next: 0 };
    },

    custom(state, api, name) {
      if (name === '166-dash-start') {
        if (!state.ocean) {
          api.buffs.add(api.actor, 16600012, api.actor);
        }
        if (has(26)) {
          api.buffs.add(api.actor, 16626011, api.actor);
        }
      }

      if (name === '166-dash-hit') {
        api.area(
          has(25) ? 'AreaEffect_166_SkillSup_DashBoom_P25' : 'AreaEffect_166_SkillSup_DashBoom',
          'boss',
        );

        // The first collision releases the cream ocean at the actor.
        if (!state.ocean) {
          api.buffs.remove(api.actor, 16600012);
          api.area(ocean, 'boss');

          return { ...state, ocean: true };
        }
      }

      if (name === '166_Ultra_Cake') {
        api.schedule('cake', 2);
      }

      return state;
    },

    cast(state, api, key) {
      if (key === 'ultimate' && potentials[516643]) {
        api.buffs.add(api.actor, 16643011, api.actor);
      }
      return key === 'skill' ? { ...state, ocean: false } : state;
    },

    end(state, api, key) {
      if (key === 'skill') {
        api.buffs.remove(api.actor, 16600012);
      }
      return state;
    },

    event(state, api, name, data) {
      if (name === 'cake') {
        cakeBuff166(api, false);
      }
      if (name === 'cream-land') {
        api.area(String(data.area), 'boss');
      }

      return state;
    },

    tick(state, api) {
      let next = tickCream166(state, api, false, Boolean(potentials[516641]));
      if (potentials[516642] && api.time + 1e-9 >= next.p42Next) {
        const ult = Boolean(api.ultimateCooling!(api.actor));
        if (ult !== next.buff42) {
          if (ult) {
            api.buffs.add(api.actor, 16642011, api.actor);
          } else {
            api.buffs.remove(api.actor, 16642011);
          }
        }

        next = { ...next, buff42: ult, p42Next: next.p42Next + 0.5 };
      }

      return next;
    },

    beforeHit(_state, _api, tags) {
      const once: { id: number; count: number }[] = [];

      if (has(25) && (tags.includes(IMPACT) || tags.includes(T166.FLY))) {
        once.push({ id: 16625001, count: 1 });
      }
      // P27: the impact hit only one target (the single raid boss).
      if (has(27) && tags.includes(IMPACT)) {
        once.push({ id: 16627001, count: 1 });
      }
      if (has(28) && tags.includes(OCEAN)) {
        once.push({ id: 16628001, count: 1 });
      }
      if (has(29) && tags.includes(OCEAN)) {
        once.push({ id: 16629001, count: 1 });
      }

      return once;
    },

    afterHit(state, api, tags) {
      if (has(22) && tags.includes(IMPACT)) {
        api.projectile('Bullet_166_P22_QiE_Fly');
      }
      return state;
    },

    partyHit(state, api, hit) {
      // P24: the controlled member hits a monster inside the cream ocean.
      if (!has(24) || hit.actor !== api.main || !api.areaContains?.(OCEAN_TAG, 'boss')) {
        return state;
      }
      const next = { ...state, cd: { ...state.cd } };

      if (perkReady166(next.cd, api, 'p24', 1)) {
        api.area('AreaEffect_166_P24_CreamBoom', 'boss');
      }

      return next;
    },

    mark: (tags) => windMark166(tags),

    markTriggered(state, api, element) {
      if (element === WIND && has(30)) {
        api.buffs.add(api.actor, 16630011, api.actor);
      }
      return state;
    },
  };
}
