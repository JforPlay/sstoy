/**
 * 카에데 (121): Support
 * Combat rules when used as a support
 */

import type { SupportCombatAdapter, SupportCombatApi } from '../adapter';
import type { SupportFactoryContext } from '../registry';
import {
  T121,
  P31_JOBS,
  fireVanguard121,
  teamBuff121,
  teamFireOr316,
  trackShield121,
  ultraBullet121,
  ultraEvent121,
  type Kaede121Shared,
} from './main';

// =============================================================================
// TYPES
// =============================================================================

/**
 * Kaede (121) support. Source: AIScript.Character._12101:
 * SkillScript_Skill_Support, SkillScript_StrongStab_Support,
 * ParallelScript_Support, ActionScript_Support (P23), plus the shared
 * ParallelScript base (ultimate, breakthrough hooks).
 */
interface KaedeSupportState extends Kaede121Shared, Record<string, unknown> {
  stab: boolean;
  supShooting: boolean;
  markGeneration: number;
  boomerang: number;
  shots: number[];
  lastYangYi: number | null;
  residentUntil: number;
  lastStabEnd: number | null;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const YANG_YI = 12121001;
const YANG_YI_P25 = 12121002;
const BUFF = 12100101;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Create the combat rules for the selected potentials
 */
export function createSupport121(
  potentials: Record<number, number>,
  _context?: SupportFactoryContext,
): SupportCombatAdapter<KaedeSupportState> {
  const has = (index: number) => Boolean(potentials[512100 + index]);
  const yangYi = (api: SupportCombatApi) =>
    api.buffs.count(api.actor, YANG_YI) + api.buffs.count(api.actor, YANG_YI_P25);
  const full = (api: SupportCombatApi) => api.buffs.count(api.actor, YANG_YI_P25) >= 10;
  const stabTag = (api: SupportCombatApi) =>
    has(28) && api.buffs.count(api.actor, 12128001) > 0
      ? 'Skill_Sup_Pierce_P28'
      : 'Skill_Sup_Pierce';

  /** RefreshYangYiFullBuff_P25 (YangYi / main buff gain and removal). */
  function refreshFull(api: SupportCombatApi) {
    if (!has(25)) return;
    const want = api.buffs.count(api.main, BUFF) > 0 && full(api);
    const present = api.buffs.count(api.main, 12121101) > 0;

    if (want && !present) {
      api.buffs.add(api.main, 12121101, api.actor);
    } else if (!want && present) {
      api.buffs.remove(api.main, 12121101);
    }
  }

  function boomerang(state: KaedeSupportState, api: SupportCombatApi): KaedeSupportState {
    const name =
      state.boomerang % 2 ? 'Bullet_12101_Skill_Sup_P22_Right' : 'Bullet_12101_Skill_Sup_P22_Left';
    api.projectile(name);

    return { ...state, boomerang: state.boomerang + 1 };
  }

  /** OnGetBuff for a YangYi stack gained by Kaede. */
  function gainYangYi(state: KaedeSupportState, api: SupportCombatApi): KaedeSupportState {
    api.buffs.add(api.actor, has(25) ? YANG_YI_P25 : YANG_YI, api.actor);
    refreshFull(api);

    if (has(22)) {
      // ShootBoomerangIfAllowed_P22: at most 4 in any 1s window; P25 full
      // stacks add one more boomerang that is not counted in the window.
      const shots = state.shots.filter((time) => time >= api.time - 1 - 1e-9);
      if (shots.length < 4) {
        state = boomerang({ ...state, shots: [...shots, api.time] }, api);
        if (has(25) && full(api)) {
          state = boomerang(state, api);
        }
      } else {
        state = { ...state, shots };
      }
    }

    if (has(27) && full(api)) {
      api.buffs.add(api.actor, 12127001, api.actor);
    }

    return state;
  }

  function pierce(api: SupportCombatApi) {
    api.hit(121320002);

    if (has(29) && fireVanguard121(api)) {
      for (const actor of api.party) {
        api.buffs.add(actor, 12129001, api.actor);
      }
    }
  }

  const resident = (state: KaedeSupportState, api: SupportCombatApi) =>
    has(23) && state.residentUntil > api.time && api.buffs.count(api.main, BUFF) > 0;
  // ActionScript_Support.CanCastStab: 0.9s after the previous P23 stab ended.
  const stabReady = (state: KaedeSupportState, api: SupportCombatApi) =>
    state.lastStabEnd === null || api.time - state.lastStabEnd >= 0.9 - 1e-9;

  return {
    potentials: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43].map(
      (n) => 512100 + n,
    ),
    actions: (cinematics) => [
      { kind: 'skill', skill: 12132000, tag: 'Skill_Sup' },
      { kind: 'ultimate', skill: 12140000, tag: cinematics ? 'Ultra_TL' : 'Ultra_NoTL' },
      // P23 resident loop (target within StabRange 3.5m, or teleport-stab).
      ...(has(23)
        ? [
            { kind: 'resident-stab', skill: 12133000, tag: 'Skill_Sup_Pierce', automatic: true },
            {
              kind: 'resident-normal',
              skill: 12110000,
              tag: 'Normal_Attack_Sup',
              automatic: true,
              normal: true,
              flag: 2,
            },
          ]
        : []),
    ],

    initialize(api) {
      if (has(31) && teamFireOr316(api)) {
        teamBuff121(api, 12131001, 12131101, P31_JOBS);
      }

      return {
        stab: false,
        supShooting: false,
        markGeneration: 0,
        boomerang: 0,
        shots: [],
        lastYangYi: null,
        residentUntil: 0,
        lastStabEnd: null,
        ultGeneration: 0,
        mainShields: [],
      };
    },

    procFacts: (state) => ({ mainHasShield: state.mainShields.length > 0 }),
    shieldChanged: (state, api, shield, added) => trackShield121(state, api, shield, added),

    automatic(state, api) {
      if (!resident(state, api) || api.activeAction()) return null;
      return stabReady(state, api) ? 'resident-stab' : 'resident-normal';
    },

    canCast: (state, api, key) =>
      !key.startsWith('resident-') ||
      (resident(state, api) && (key === 'resident-normal' || stabReady(state, api))),
    comboTag: (_state, api, key) => (key === 'resident-stab' ? stabTag(api) : null),
    cast(state, _api, key) {
      return key === 'skill' ? { ...state, stab: true } : state;
    },

    // OnSup1Finish -> CreateSkill(12133000): Skill_Sup_Pierce(_P28).
    continuation(state, api, key) {
      return key === 'skill' && state.stab
        ? { state: { ...state, stab: false }, tag: stabTag(api) }
        : null;
    },

    end(state, api, key) {
      if (key === 'skill') return { ...state, stab: false };
      if (key === 'resident-stab') return { ...state, lastStabEnd: api.time };

      return state;
    },

    custom(state, api, name) {
      if (name === '121_Skill_Sup_Buff') {
        api.buffs.add(api.main, BUFF, api.actor);
        api.shield(12120001, api.main);
        refreshFull(api);
        // P23: resident while the controlled member keeps 12100101.
        if (has(23)) {
          state = { ...state, residentUntil: api.time + (api.buffDuration?.(BUFF) ?? 12) };
        }

        // ShootSupBullets: immediately, then every 1.5s while 12100101 lasts.
        if (!state.supShooting) {
          api.schedule('sup-bullet', 0);
          state = { ...state, supShooting: true };
        }

        return state;
      }

      if (name === '121_Skill_Sup_Buff_Mark_P22' && has(22)) {
        api.buffs.add(api.actor, 12122001, api.actor);
        const markGeneration = state.markGeneration + 1;

        api.schedule('p22-yangyi', 1, { generation: markGeneration });

        return { ...state, markGeneration };
      }

      // The Skill_Sup_Buff bullet only flies to the controlled member.
      if (name === '121_Skill_Sup_PierceAtk') {
        pierce(api);
      }
      if (name === '121_Skill_Sup_ExPierceAtk' && has(24)) {
        pierce(api);
      }
      if (name === '121_Skill_Sup_PierceAtk_P28_Finish') {
        api.buffs.remove(api.actor, 12128001);
      }
      if (name === '121_Buff_Skill_Sup_P23' && has(23)) {
        api.buffs.add(api.actor, 12123001, api.actor);
      }
      if (name === '121_Ultra_Buff_P41' && has(41)) {
        api.buffs.add(api.actor, 12141001, api.actor);
      }

      if (name === '121_Ultra_Buff_P42' && has(42)) {
        for (const actor of api.party) {
          api.buffs.add(actor, 12142011, api.actor);
        }
      }

      if (name === '121_Ultra_Bullet') return ultraBullet121(state, api);

      return state;
    },

    event(state, api, name, data) {
      if (name === 'sup-bullet') {
        if (!api.buffs.count(api.main, BUFF)) return { ...state, supShooting: false };
        api.projectile(has(21) ? 'Bullet_12101_Skill_Sup_P21' : 'Bullet_12101_Skill_Sup');
        api.schedule('sup-bullet', 1.5);

        return state;
      }

      if (
        name === 'p22-yangyi' &&
        data.generation === state.markGeneration &&
        api.buffs.count(api.actor, 12122001) > 0
      ) {
        api.schedule('p22-yangyi', 1, data);
        return gainYangYi(state, api);
      }

      return ultraEvent121(state, api, name, data, has(43));
    },

    tick(state, api) {
      refreshFull(api);
      return state;
    },

    beforeHit(_state, api, tags) {
      const once: { id: number; count: number }[] = [];

      if (has(24) && tags.includes(T121.PIERCE)) {
        once.push({ id: 12124001, count: 1 });
      }
      if (has(26) && yangYi(api) > 0 && tags.includes(T121.FLOWER)) {
        once.push({ id: 12126101, count: 1 });
      }
      if (has(28) && tags.includes(T121.PIERCE)) {
        once.push({ id: 12128001, count: 1 });
      }

      return once;
    },

    afterHit(state, api, tags, hit) {
      // Bullet_12101_Skill_Sup_P21 WeaponFeatureHitTriggerArea (maxTriggerCount 1).
      if (hit.weapon === 'Bullet_12101_Skill_Sup_P21') {
        api.area('AreaEffect_121_ExtraHit_P21');
      }
      if (has(42) && tags.includes(T121.P42)) {
        api.buffs.add('boss', 12142001, api.actor);
      }
      if (has(25) && tags.includes(T121.P25)) {
        api.buffs.add('boss', 12125001, api.actor);
      }
      if (has(26) && tags.includes(T121.P25) && full(api)) {
        api.buffs.add('boss', 12126001, api.actor);
      }
      if (has(28) && tags.includes(T121.PIERCE)) {
        api.buffs.add('boss', 12128101, api.actor);
      }
      if (has(30) && api.buffs.count(api.actor, 12130001) > 0 && tags.includes(T121.NORMAL)) {
        api.buffs.add('boss', 12130101, api.actor);
      }

      return state;
    },

    crit(state, api, hit) {
      // P21: a crit with 121_Flower_Damage while the controlled member has
      // 12100101, at least 0.75s apart.
      if (
        has(21) &&
        api.buffs.count(api.main, BUFF) > 0 &&
        hit.tags.includes(T121.FLOWER) &&
        (state.lastYangYi === null || api.time - state.lastYangYi >= 0.75 - 1e-9)
      ) {
        return gainYangYi({ ...state, lastYangYi: api.time }, api);
      }

      return state;
    },

    partyCrit(state, api, hit) {
      // P30: the controlled member's NORMAL-slot crit while Kaede is on field.
      if (has(30) && hit.actor === api.main && hit.slot === 5 && api.actorActive?.(api.actor)) {
        api.buffs.add(api.actor, 12130001, api.actor);
      }
      return state;
    },

    markTriggered(state, api, element, _tags, source, variant) {
      if (element !== 2) return state;
      if (has(33)) {
        api.buffs.add(api.actor, 12133001, api.actor);
      }
      if (has(28) && source === api.main) {
        api.buffs.add(api.actor, 12128001, api.actor);
      }

      // P27: FireElementTriggerType2 by the controlled member, Kaede off field.
      if (has(27) && source === api.main && variant === 2 && !api.actorActive?.(api.actor)) {
        for (const actor of api.party) {
          api.buffs.add(actor, 12127101, api.actor);
        }
      }

      return state;
    },
  };
}
