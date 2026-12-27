/**
 * 프리지아 (125): Support
 * Combat rules when used as a support
 */

import { combatTagHash as hash } from '../../common/tags';
import type { SupportCombatAdapter, SupportCombatApi } from '../adapter';

// =============================================================================
// TYPES
// =============================================================================

interface FreesiaState extends Record<string, unknown> {
  rage: number;
  generation: number;
  stage: number;
  normalAt: number;
  p24: number;
  p28: number;
  p41: boolean;
  exit: boolean;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const SUPPORT = hash('125_Support_Damage');
const ULT = hash('125_Ultra');
const RAGE = hash('125_NormalAttack_Rage');

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Three flower rays share native attack IDs: overlap is one hit per phase.
 */
export function freesiaFlowers(extended: boolean): { x: number; z: number; delay: number }[] {
  const points = [{ x: 1, z: 0, delay: 0 }];
  const n = extended ? 8 : 6;
  const spacing = extended ? 3 : 4;

  for (let i = 1; i < n; i++) {
    for (const angle of [-22.5, 0, 22.5]) {
      points.push({
        x: 1 + i * spacing * Math.cos((angle * Math.PI) / 180),
        z: i * spacing * Math.sin((angle * Math.PI) / 180),
        delay: (i * 3) / 60,
      });
    }
  }

  return points;
}

/**
 * Create the combat rules for the selected potentials
 */
export function createSupport125(
  potentials: Record<number, number>,
): SupportCombatAdapter<FreesiaState> {
  const has = (index: number) => Boolean(potentials[512500 + index]);
  const cold = (api: SupportCombatApi) =>
    api.hasBuffTag('boss', 'Cold') || api.hasBuffTag('boss', 'Frozen');
  const flowerHit = (api: SupportCombatApi, id: number) =>
    api.hit(id, undefined, { buffIdsForTarget: [4011] });

  function flowers(api: SupportCombatApi) {
    const points = freesiaFlowers(has(22));
    const end = ((has(22) ? 8 : 6) * 3 + 15) / 60;
    const covered = (radius: number) =>
      points
        .filter((p) => Math.hypot(api.distance - p.x, p.z) <= radius)
        .sort((a, b) => a.delay - b.delay);
    const first = covered(has(21) ? 2.5 : 2)[0];

    if (first) {
      api.schedule('flower-hit', first.delay, { id: 125320001 });
    }
    if (covered(has(21) ? 4.5 : 3).length) {
      api.schedule('flower-hit', end + 4 / 60, { id: 125320002 });
    }

    if (has(27)) {
      for (const point of points) {
        api.schedule('flower-area', end + 0.5, point);
      }
    }
  }

  return {
    potentials: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43].map(
      (n) => 512500 + n,
    ),
    actions: (cinematics) => [
      { kind: 'normal', skill: 12510000, tag: 'Attack_Rage_1', normal: true, automatic: true },
      { kind: 'rage-exit', skill: 12500002, tag: 'Rage_End', flag: 64, automatic: true },
      { kind: 'skill', skill: 12532000, tag: 'B2_Skill', cooldownTiming: 'end' },
      { kind: 'ultimate', skill: 12540000, tag: cinematics ? 'Ultra_TL' : 'Ultra_NoTL' },
    ],

    initialize(api) {
      if (has(29)) {
        api.schedule('p29', 61 / 60);
      }

      if (has(31) && api.party.every((id) => api.actorInfo(id).element === 1)) {
        for (const id of api.party) {
          api.buffs.add(id, 12531011, api.actor);
        }
      }

      return {
        rage: 0,
        generation: 0,
        stage: 0,
        normalAt: -10,
        p24: -1,
        p28: -1,
        p41: false,
        exit: false,
      };
    },

    automatic: (state) => (state.exit ? 'rage-exit' : state.rage > 0 ? 'normal' : null),
    canCast: (state, _api, key) =>
      key === 'normal' ? state.rage > 0 : key === 'rage-exit' ? state.exit : true,
    comboTag: (state, api, key) =>
      key === 'normal'
        ? `Attack_Rage_${api.time - state.normalAt > 1 ? 1 : state.stage + 1}`
        : key === 'skill' && state.rage > 0
          ? 'B2_Skill_Rage'
          : null,

    cast(state, api, key) {
      if (key === 'ultimate') {
        state = { ...state, p41: false };
      }

      if (key === 'skill') {
        if (has(23)) {
          api.buffs.add(api.actor, 12523011, api.actor);
        }

        if (state.rage > 0 && has(30)) {
          const count = Math.round(api.parameter(12530011));

          for (let i = 0; i < count; i++) {
            api.buffs.add(api.actor, 12500002, api.actor);
          }
          api.buffs.add(api.actor, 12530011, api.actor);
          state = { ...state, rage: api.buffs.count(api.actor, 12500002) };
        }

        if (state.rage > 0 && has(42)) {
          api.buffs.add(api.actor, 12542011, api.actor);
        }

        if (has(33) && api.randomPercent() <= api.parameter(12533001)) {
          for (const id of api.party) {
            api.buffs.add(id, 12533011, api.actor);
          }
        }
      }

      return state;
    },

    phase: (state, api, key, phase) =>
      key === 'normal' && phase === 'anticipation'
        ? {
            ...state,
            stage: (api.time - state.normalAt > 1 ? 1 : state.stage + 1) % 3,
            normalAt: api.time,
          }
        : state,

    end(state, api, key) {
      if (key === 'ultimate' && has(43)) {
        api.buffs.add(api.actor, 12543011, api.actor);
      }
      return key === 'rage-exit' ? { ...state, exit: false } : state;
    },

    custom(state, api, name) {
      if (name === 'Start_Hurt') {
        flowers(api);
      }

      if (name === 'StartRage') {
        for (let i = 0; i < 20; i++) {
          api.buffs.add(api.actor, 12500002, api.actor);
        }
        api.buffs.add(api.actor, 12594001, api.actor);
        api.emitProc?.('own-berserk-enter');
        const generation = state.generation + 1;

        api.schedule('rage-tick', 61 / 60, { generation });

        return {
          ...state,
          rage: api.buffs.count(api.actor, 12500002),
          generation,
          stage: 0,
          exit: false,
        };
      }

      return state;
    },

    event(state, api, name, data) {
      if (name === 'p29') {
        api.buffs.add(api.actor, 12529011, api.actor);
        api.schedule(name, 61 / 60);
      }

      if (name === 'flower-hit') {
        flowerHit(api, Number(data.id));
      }

      if (name === 'flower-area') {
        api.area(
          has(21)
            ? 'AreaEffect_125_Main_P27P21_IceFlower_Large'
            : 'AreaEffect_125_Main_P27_IceFlower',
          api.actor,
          { x: Number(data.x), z: Number(data.z) },
        );
      }

      if (name === 'p23') {
        flowerHit(api, 125322301);
        api.schedule('flower-hit', 34 / 60, { id: 125322302 });
        if (has(27)) {
          api.schedule('flower-area', 1, { x: api.distance, z: 0 });
        }
      }

      if (name === 'p24') {
        api.area('AreaEffect_125_Main_P24_IceAOE', 'boss');
      }

      if (name === 'rage-tick' && data.generation === state.generation) {
        api.removeStacks(api.actor, 12500002, 1);
        const rage = api.buffs.count(api.actor, 12500002);

        if (rage > 0) {
          api.schedule(name, 61 / 60, data);
        } else {
          api.buffs.remove(api.actor, 12594001);
          api.buffs.remove(api.actor, 12541011);
          api.emitProc?.('own-berserk-exit');
        }

        return { ...state, rage, exit: rage === 0, stage: rage === 0 ? 0 : state.stage };
      }

      return state;
    },

    attacked(state, api, tags) {
      state = { ...state };

      if (
        has(23) &&
        tags.includes(hash('125_P23')) &&
        api.buffs.count(api.actor, 12523011) &&
        api.randomPercent() <= 30
      ) {
        api.schedule('p23', 0.2);
      }

      if (
        has(24) &&
        tags.includes(hash('125_P24')) &&
        cold(api) &&
        (state.p24 < 0 || api.time - state.p24 > 1)
      ) {
        state.p24 = api.time;
        api.schedule('p24', 1 / 60);
      }

      if (has(25) && tags.includes(SUPPORT)) {
        api.buffs.add('boss', 12525001, api.actor);
      }

      if (
        has(28) &&
        tags.includes(RAGE) &&
        cold(api) &&
        (state.p28 < 0 || api.time - state.p28 > 1)
      ) {
        state.p28 = api.time;
        api.buffs.add(api.actor, 12528011, api.actor);
      }

      if (has(32) && tags.includes(ULT)) {
        api.buffs.add('boss', 4011, api.actor);
      }

      if (has(41) && tags.includes(ULT) && !state.p41) {
        state.p41 = true;
        api.buffs.add(api.actor, 12541011, api.actor);
      }

      return state;
    },

    beforeHit(state, api, tags) {
      const result: { id: number; count: number }[] = [];

      if (tags.includes(SUPPORT)) {
        for (const n of [21, 22]) {
          if (has(n)) {
            result.push({ id: n === 21 ? 12521011 : 12522011, count: 1 });
          }
        }

        if (has(26)) {
          result.push({ id: 12526001, count: api.buffs.count('boss', 12526011) });
        }
      }

      if (has(32) && tags.includes(ULT)) {
        result.push({ id: 12532001, count: 1 });
      }

      if (has(41)) {
        if (tags.includes(ULT)) {
          result.push({ id: 12541002, count: 1 });
        }
        if (state.rage > 0) {
          result.push({ id: 12541001, count: api.buffs.count(api.actor, 12541011) });
        }
      }

      if (
        has(43) &&
        tags.includes(RAGE) &&
        cold(api) &&
        api.randomPercent() <= api.parameter(12543011)
      ) {
        result.push({ id: 12543001, count: 1 });
      }

      return result;
    },

    afterHit(state, api, tags) {
      if (has(26) && tags.includes(SUPPORT)) {
        api.buffs.add('boss', 12526011, api.actor);
      }
      if (has(43) && tags.includes(hash('125_Ultra_Frozen'))) {
        api.buffs.add('boss', 4100, api.actor);
      }

      return state;
    },

    mark: (tags) =>
      tags.includes(hash('125_WaterTag_Trigger'))
        ? { element: 1, variant: 1, area: 'AreaEffect_125_WaterTag1_Boom', applyBuff: 4021 }
        : null,

    markTriggered(state, api, element) {
      if (element === 1 && (api.buffTagCount?.('boss', 'Cold') ?? 0) >= 3) {
        api.removeBuffTag?.('boss', 'Cold');
        api.buffs.add('boss', 4100, api.actor);
      }

      return state;
    },
  };
}
