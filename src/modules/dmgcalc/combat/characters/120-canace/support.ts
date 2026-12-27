/**
 * 카나체 (120): Support
 * Combat rules when used as a support
 */

import { combatTagHash as hash } from '../../common/tags';
import { combatFixed } from '../../weapons/weapons';
import type { SupportCombatAdapter } from '../adapter';

// =============================================================================
// TYPES
// =============================================================================

interface KanacheState extends Record<string, unknown> {
  rings: { id: number; name: string }[];
  generation: number;
  turns: number;
  hits: number;
  hitAt: number;
  bossBroken: boolean;
  ultTarget: boolean;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const SKILL = hash('120_B2');
const RING = hash('120_B2_Skill');
const ULT = hash('120_UltraHitTag');
const DELIVERY = 'Bullet_12001_B2_Skill_Projectile';

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Create the combat rules for the selected potentials
 */
export function createSupport120(
  potentials: Record<number, number>,
): SupportCombatAdapter<KanacheState> {
  const has = (index: number) => Boolean(potentials[512000 + index]);
  const ring = () =>
    has(21)
      ? has(22)
        ? 'Bullet_12001_B2P21P22_Skill_Corolla_Strength'
        : 'Bullet_12001_B2P21_Skill_Corolla_Strength'
      : has(22)
        ? 'Bullet_12001_B2P22_Skill_Corolla'
        : 'Bullet_12001_B2_Skill_Corolla';

  return {
    procFacts: (state) => ({ huaWeaponCount: state.rings.length }),
    potentials: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43].map(
      (n) => 512000 + n,
    ),
    actions: (cinematics) => [
      { kind: 'skill', skill: 12032000, tag: '120_B2' },
      {
        kind: 'ultimate',
        skill: 12040000,
        tag: `120_Ultra_${cinematics ? 'TL' : 'NoTL'}${has(41) ? '_41' : ''}`,
        loopSeconds: 361 / 60,
      },
    ],

    initialize(api) {
      if (has(33)) {
        for (const _ of api.actorsByElement(4)) {
          api.buffs.add(api.actor, 12033011, api.actor);
        }
      }

      return {
        rings: [],
        generation: 0,
        turns: 0,
        hits: 0,
        hitAt: -1,
        bossBroken: false,
        ultTarget: false,
      };
    },

    cast(state, api, key) {
      if (key === 'skill') {
        for (const r of state.rings) {
          api.stopWeapon?.(r.id);
        }
        return { ...state, rings: [], generation: state.generation + 1, turns: 0, hits: 0 };
      }

      if (key === 'ultimate') {
        api.buffs.add(api.actor, 12000011, api.actor);
        if (has(43)) {
          api.buffs.add(api.actor, 12043011, api.actor);
        }

        return { ...state, ultTarget: false };
      }

      return state;
    },

    end(state, api, key) {
      if (key === 'ultimate') {
        api.buffs.remove(api.actor, 12000011);
      }
      return state;
    },

    custom(state, api, name) {
      if (name === '120_ShootEvent') {
        api.projectile(DELIVERY, api.main, 1);
      }
      return state;
    },

    weaponEnd(state, api, name, id) {
      return { ...state, rings: state.rings.filter((r) => r.id !== id) };
    },

    projectileEnd(state, api, name) {
      if (name === DELIVERY) {
        api.projectile(ring());
        if (has(24)) {
          api.projectile(has(23) ? 'Bullet_12001_B2P24P23_Wreath' : 'Bullet_12001_B2P24_Wreath');
        }
      }

      return state;
    },

    weaponBegin(state, api, name, id) {
      if (!name.startsWith('Bullet_12001_B2') || name === DELIVERY) return state;
      const rings = [...state.rings, { id: id!, name }];

      if (name === ring()) {
        const data = api.weaponData!(name, 'AdventureRotateWeapon');
        const speed = has(23) ? 360 : Math.abs(combatFixed(data.rotateSpeed));
        api.schedule('ring-turn', Math.floor((360 / speed) * 60) / 60 + 1 / 60, {
          generation: state.generation,
          period: 360 / speed,
        });
      }

      return { ...state, rings };
    },

    beforePartyHit(state, _api, hit) {
      const result: { id: number; count: number; source?: string }[] = [];

      if (hit.tags.includes(RING)) {
        if (has(23)) {
          result.push({ id: 12052311, count: 1 });
        }
        if (has(28) && state.hits > 0) {
          result.push({ id: 12052801, count: state.hits });
        }
        if (has(29) && state.turns > 0) {
          result.push({ id: 12052901, count: state.turns });
        }
      }

      if (hit.tags.includes(SKILL)) {
        for (const [n, id] of [
          [21, 12052111],
          [22, 12052211],
          [26, 12052601],
          [27, 12052701],
        ]) {
          if (has(n!)) {
            result.push({ id: id!, count: 1 });
          }
        }
      }

      return result.map((x) => ({ ...x, source: x.source ?? hit.actor }));
    },

    beforeHit: (_state, _api, tags) =>
      has(31) && tags.includes(ULT) ? [{ id: 12053101, count: 1 }] : [],

    prepareHit(state, api, tags) {
      if (tags.includes(ULT) && !state.ultTarget) {
        api.emitProc?.('own-ultimate-new-target');
        return { ...state, ultTarget: true };
      }

      return state;
    },

    partyHit(state, api, hit) {
      if (hit.actor !== api.actor && hit.actor !== api.main) return state;
      state = { ...state };

      if (hit.tags.includes(ULT)) {
        if (has(31)) {
          api.buffs.add('boss', 2011, api.actor);
        }
        if (has(42)) {
          api.buffs.add(api.actor, 12042011, api.actor);
        }
      }

      if (hit.tags.includes(SKILL)) {
        if (has(25)) {
          api.buffs.add('boss', 12025011, api.actor);
        }

        if (has(28) && (state.hitAt < 0 || api.time - state.hitAt > 1)) {
          state.hits++;
          state.hitAt = api.time;
        }

        const broken = api.bossBroken?.() ?? false;

        if (has(27) && broken && !state.bossBroken) {
          api.buffs.add('boss', 12027011, hit.actor);
        }
        state.bossBroken = broken;
      }

      return state;
    },

    event(state, api, name, data) {
      if (
        name === 'ring-turn' &&
        data.generation === state.generation &&
        state.rings.some((r) => r.name === ring())
      ) {
        if (has(30)) {
          api.buffs.add(api.main, 12030011, api.actor);
        }
        if (has(24)) {
          api.area('AreaEffect_12001_B2P24_Wreath', api.main, { x: 0, z: 0 });
        }
        api.schedule(name, Number(data.period), data);

        return { ...state, turns: state.turns + 1 };
      }

      return state;
    },

    mark: (tags) =>
      tags.includes(hash('120WindTagBoom'))
        ? { element: 4, variant: 2, area: 'AreaEffect_120_WindMark1_Bloom' }
        : null,

    markTriggered(state, api, element) {
      if (element === 4) {
        api.emitProc?.('wind-mark-triggered');
      }
      return state;
    },
  };
}
