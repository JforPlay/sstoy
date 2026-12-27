/**
 * 스구하 (161): Support
 * Combat rules when used as a support
 */

import { combatTagHash as hash } from '../../common/tags';
import type { SupportCombatAdapter, SupportCombatApi } from '../adapter';

// =============================================================================
// TYPES
// =============================================================================

interface Beacon {
  id: number;
  expires: number;
  weapons: number[];
}

interface SuguhaState extends Record<string, unknown> {
  level: number;
  sequence: number;
  beacons: Beacon[];
  pending: { id: number; name: string }[];
  detonation: number;
  timer: boolean;
  lastMain: number | null;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const SOURCE = 'char_16101_combos_summon.unity3d';
const MAPPING = hash('16101_Camp_Sup_CeHui');
const PROBE = hash('16101_Camp_Sup_TanCha');
const STRONG = hash('16101_Camp_Sup_TanChaAddTag');
const MARK = hash('16101_FWB_Mark');
const CHA = hash('16101_Camp_Sup_TanChaTag');
const DAMAGE = hash('16101_Camp_Sup_TanChaTag_Damage');
const ULT = hash('16101_Ultra');

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Create the combat rules for the selected potentials
 */
export function createSupport161(
  potentials: Record<number, number>,
): SupportCombatAdapter<SuguhaState> {
  const has = (index: number) => Boolean(potentials[516100 + index]);
  const earth = (api: SupportCombatApi) => api.actorsByElement(3);
  const allEarth = (api: SupportCombatApi) => earth(api).length === api.party.length;
  const group = (api: SupportCombatApi, id: number, count = 1) => {
    for (const actor of api.party) {
      for (let i = 0; i < count; i++) {
        api.buffs.add(actor, id, api.actor);
      }
    }
  };

  function detonate(state: SuguhaState, api: SupportCombatApi, remove = 0) {
    const stacks = api.buffs.count('boss', 16123011);
    const count = remove ? Math.min(remove, stacks) : stacks;

    for (let i = 0; i < count; i++) {
      api.hit(161320003);
    }
    api.removeStacks('boss', 16123011, count);

    return { ...state, timer: false, detonation: state.detonation + 1 };
  }

  function attach(state: SuguhaState, api: SupportCombatApi, count = 1): SuguhaState {
    for (let i = 0; i < count; i++) {
      api.buffs.add('boss', 16123011, api.actor);
    }
    if (has(24) && api.buffs.count('boss', 16123011) >= 3) return detonate(state, api, 3);

    if (!state.timer) {
      const generation = state.detonation + 1;
      api.schedule('detonate', 3, { generation });

      return { ...state, timer: true, detonation: generation };
    }

    return state;
  }

  function retire(state: SuguhaState, api: SupportCombatApi, id: number): SuguhaState {
    const beacon = state.beacons.find((b) => b.id === id);

    if (!beacon) return state;
    for (const weapon of beacon.weapons) {
      api.stopWeapon?.(weapon);
    }
    api.independentLease!(`beacon:${id}`, 0);
    // Native death TanCe area attaches one aiming mark on enemy entry.
    if (has(23) && Math.abs(api.distance - 3) <= api.areaRadius('AreaEffect_161_Summon_Sup_P23')) {
      state = attach(state, api);
    }

    return {
      ...state,
      beacons: state.beacons.filter((b) => b.id !== id),
      pending: state.pending.filter((p) => p.id !== id),
    };
  }

  function area(
    state: SuguhaState,
    api: SupportCombatApi,
    id: number,
    name: string,
    duration?: number,
    disableGeneratedAreas = false,
  ): SuguhaState {
    api.area(name, api.actor, { x: 3, z: 0, duration, disableGeneratedAreas });
    return { ...state, pending: [...state.pending, { id, name }] };
  }

  function tier(state: SuguhaState) {
    return state.level >= 4 ? 2 : state.level >= 2 ? 1 : 0;
  }

  function spawnName(state: SuguhaState) {
    const t = tier(state);
    return (
      'AreaEffect_161_Summon_Sup_Spawn' +
      (has(24)
        ? t
          ? `_P24P22Lv${t}`
          : '_P24'
        : has(21)
          ? t
            ? `_P21P22_Lv${t}`
            : '_P21'
          : t
            ? `_P22_Lv${t}`
            : '')
    );
  }

  function mappingName(state: SuguhaState) {
    const t = tier(state);
    return (
      'AreaEffect_161_Summon_Sup_Area' +
      (has(21) ? (t ? `_P21P22_Lv${t}` : '_P21') : t ? `_P22_Lv${t}` : '')
    );
  }

  return {
    potentials: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43].map(
      (n) => 516100 + n,
    ),
    actions: (cinematics) => [
      { kind: 'skill', skill: 16132000, tag: '161_Skill_Sup' },
      { kind: 'ultimate', skill: 16140000, tag: cinematics ? '161_Ultra_TL' : '161_Ultra_NoTL' },
    ],
    comboArea: (name) =>
      name.startsWith('AreaEffect_161_Summon_Sup_Attack_') ? { x: 3, z: 0 } : undefined,

    initialize(api) {
      if (has(33)) {
        if (allEarth(api)) {
          group(api, 16133011);
        } else if (earth(api).length === 1) {
          const n = api.party.length - 1;
          group(api, 16133012, n);
          for (let i = 0; i < n; i++) {
            api.buffs.add(api.actor, 16133013, api.actor);
          }
        }
      }

      return {
        level: 0,
        sequence: 0,
        beacons: [],
        pending: [],
        detonation: 0,
        timer: false,
        lastMain: null,
      };
    },

    cast(state, _api, key) {
      return key === 'skill' && has(22)
        ? { ...state, level: Math.min(4, state.level + (has(27) ? 2 : 1)) }
        : state;
    },

    custom(state, api, name, data) {
      if (name === 'SummonEvt') {
        while (state.beacons.length >= (has(21) ? 2 : 1)) {
          state = retire(state, api, state.beacons[0]!.id);
        }
        const id = state.sequence + 1;
        const life = has(23) ? 11.5 : 11.5 + (has(21) ? 10 : 0);
        const expires = api.time + life;

        api.independentLease!(`beacon:${id}`, expires);
        const birth = api.independentCombo!('Sup_Brith', { source: SOURCE, lease: `beacon:${id}` });

        // Spawn_FangWeiBiao starts Action only after birth; its controller
        // then waits another 0.5 seconds before attempting the first attack.
        api.schedule('expire', life, { id });
        if (has(23)) {
          api.schedule('probe', birth + 0.5 + 1 / 60, { id });
        }

        return {
          ...state,
          sequence: id,
          beacons: [...state.beacons, { id, expires, weapons: [] }],
        };
      }

      if (name === 'Area' && data?.independentLease) {
        const id = Number(String(data.independentLease).split(':')[1]);

        if (!state.beacons.some((b) => b.id === id)) return state;
        state = area(state, api, id, spawnName(state), undefined, true);
        if (!has(24)) {
          api.schedule('mapping', 0.5, { id });
        }
      }

      if (
        name === 'P25DebuffEvt' &&
        has(25) &&
        allEarth(api) &&
        state.beacons.length &&
        Math.abs(api.distance - 3) <= 6
      ) {
        api.buffs.add('boss', 16125011, api.actor);
      }

      if (name === 'UltraArea') {
        api.area(has(42) ? 'AreaEffect_161_Ultra_P42' : 'AreaEffect_161_Ultra');
        if (has(43)) {
          api.area('AreaEffect_161_Ultra_P43');
        }
      }

      return state;
    },

    event(state, api, name, data) {
      const id = Number(data.id);
      const beacon = state.beacons.find((b) => b.id === id);

      if (name === 'detonate') {
        return state.timer && state.detonation === data.generation ? detonate(state, api) : state;
      }
      if (!beacon) return state;
      if (name === 'expire') return retire(state, api, id);
      if (name === 'mapping') {
        return area(state, api, id, mappingName(state), Math.max(0, beacon.expires - api.time));
      }

      if (name === 'probe') {
        const tag = has(24) ? 'Sup_Attack_P24' : 'Sup_Attack';
        const duration = api.independentCombo!(tag, { source: SOURCE, lease: `beacon:${id}` });

        api.schedule('probe', duration + 1 / 60, { id });

        return {
          ...state,
          pending: [
            ...state.pending,
            {
              id,
              name: has(24)
                ? 'AreaEffect_161_Summon_Sup_Attack_P23P24'
                : 'AreaEffect_161_Summon_Sup_Attack_P23',
            },
          ],
        };
      }

      return state;
    },

    weaponBegin(state, _api, name, id) {
      const index = state.pending.findIndex((p) => p.name === name);

      if (index < 0 || id === undefined) return state;
      const owner = state.pending[index]!.id;

      return {
        ...state,
        pending: state.pending.filter((_, i) => i !== index),
        beacons: state.beacons.map((b) =>
          b.id === owner ? { ...b, weapons: [...b.weapons, id] } : b,
        ),
      };
    },

    beforeHit(state, api, tags) {
      const once: { id: number; count: number }[] = [];

      if (tags.includes(MAPPING)) {
        if (has(22) && state.level) {
          once.push({ id: 16122011, count: state.level });
        }
        if (has(26) && state.level >= 2) {
          once.push({ id: 16126001, count: 1 });
        }
        if (has(27)) {
          once.push({ id: 16127001, count: api.buffs.count(api.actor, 16127011) });
        }
      }

      if (tags.includes(DAMAGE)) {
        once.push({ id: 16123011, count: api.buffs.count(api.actor, 16123012) });
      }

      if (tags.includes(DAMAGE)) {
        for (const [n, id] of [
          [24, 16124011],
          [28, 16128001],
          [30, 16130001],
        ]) {
          if (has(n!)) {
            once.push({ id: id!, count: 1 });
          }
        }
      }

      if (has(42) && tags.includes(ULT)) {
        once.push({ id: 16142001, count: 1 });
      }

      return once;
    },

    afterHit(state, api, tags) {
      if (tags.includes(MARK) || (has(32) && tags.includes(ULT))) {
        api.buffs.add('boss', 6011, api.actor);
      }
      if (tags.includes(MARK) && has(31)) {
        api.buffs.add(api.actor, 16131011, api.actor);
      }

      if (tags.includes(MAPPING)) {
        if (has(21) && allEarth(api)) {
          api.buffs.add('boss', 16121011, api.actor);
        }
        if (has(27)) {
          api.buffs.add(api.actor, 16127011, api.actor);
        }
      }

      if (tags.includes(PROBE) && has(23)) {
        api.buffs.add(api.actor, 16123012, api.actor);
      }
      if (tags.includes(STRONG) && (has(24) || has(30))) {
        state = attach(state, api, has(30) ? 2 : 1);
      }

      if (tags.includes(CHA) && has(29)) {
        if (allEarth(api)) {
          api.buffs.add('boss', 16129011, api.actor);
        } else if (earth(api).length === 1) {
          group(api, 16129012);
          api.buffs.add('boss', 16129013, api.actor);
        }
      }

      if (tags.includes(ULT)) {
        if (has(41)) {
          api.buffs.add(api.actor, 16141011, api.actor);
        }
        if (has(32)) {
          api.buffs.add(api.actor, 16132011, api.actor);
        }
      }

      return state;
    },

    partyHit(state, api, hit) {
      if (
        has(28) &&
        hit.actor === api.main &&
        api.actorInfo(api.main).job === 1 &&
        api.buffs.count('boss', 16123011) > 0 &&
        (state.lastMain === null || api.time - state.lastMain > 1)
      ) {
        return attach({ ...state, lastMain: api.time }, api);
      }

      return state;
    },

    tick(state, api) {
      if (has(43)) {
        for (const actor of earth(api).filter((id) => [1, 2].includes(api.actorInfo(id).job))) {
          const notReady = !api.ultimateReady();

          if (notReady && !api.buffs.count(actor, 16143012)) {
            api.buffs.add(actor, 16143012, api.actor);
          }
          if (!notReady) {
            api.buffs.remove(actor, 16143012);
          }
          const inside = api.areaContains?.('16101_Ultra_P43', api.main);

          if (inside && !api.buffs.count(actor, 16143011)) {
            api.buffs.add(actor, 16143011, api.actor);
          }
          if (!inside) {
            api.buffs.remove(actor, 16143011);
          }
        }
      }

      return state;
    },
  };
}
