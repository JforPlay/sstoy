/**
 * 라루 (150): Main
 * Combat rules when used as the main character
 */

import { combatTagHash as hash } from '../../common/tags';
import type { SupportCombatAdapter, SupportCombatApi, SupportCombatAction } from '../adapter';

// =============================================================================
// TYPES
// =============================================================================

interface LaruState extends Record<string, unknown> {
  stage: number;
  normalAt: number;
  p4: number;
  p8: number;
  p9: number;
  p9Generation: number;
  p42: number;
  bossSeen: boolean;
  dotGeneration: number;
  rushStart: number;
  rushAt: number;
  rushEnabled: boolean;
}

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Create the combat rules for the selected potentials
 */
export function createMain150(potentials: Record<number, number>): SupportCombatAdapter<LaruState> {
  const has = (index: number) => Boolean(potentials[515000 + index]);

  function boom(api: SupportCombatApi) {
    const count = api.buffs.count('boss', 15002012);
    if (count > 0) {
      api.buffs.remove('boss', 15002012);
      api.area(
        count >= 20
          ? 'AreaEffect_150_Main_Skill_P02_Boom_Big'
          : 'AreaEffect_150_Main_Skill_P02_Boom_Small',
        'boss',
      );
    }
  }

  return {
    potentials: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 41, 42, 43].map((n) => 515000 + n),
    actions: (cinematics) => [
      { kind: 'normal', skill: 15010000, tag: 'Attack_1', normal: true, automatic: true },
      ...Array.from({ length: has(3) ? 3 : 1 }, (_, i): SupportCombatAction => {
        const n = i + 1;
        const laser = has(4) && n >= 3 ? `150_Main_Skill_2_C${n}` : `150_Main_Skill_B${n}`;

        return {
          kind: n === 1 ? 'skill' : `skill:${n}`,
          skill: 15031000,
          cooldownKey: 'skill',
          tag: has(6) ? '150_Main_Skill_P06_A1' : '150_Main_Skill_A1',
          chain: [
            ...Array.from({ length: n }, (_, j) => ({
              tag: `150_Main_Skill_${has(6) ? 'P06_' : ''}A${j + 1}`,
              until: 'activation' as const,
              enterEvent: 'laru-sweep',
            })),
            { tag: laser, enterEvent: 'laru-laser' },
            ...(has(4) && n >= 3
              ? [
                  { tag: laser, index: 1, repeatSeconds: 4 },
                  { tag: laser, index: 2 },
                ]
              : []),
          ],
        };
      }),
      { kind: 'ultimate', skill: 15040000, tag: cinematics ? '150_Ultra_TL' : '150_Ultra_NoTL' },
      {
        kind: 'rush',
        skill: 15070000,
        tag: [3, 11],
        flag: 8,
        automatic: true,
        loopSeconds: 2,
        spBudget: null,
      },
    ],
    initialize: () => ({
      stage: 0,
      normalAt: -10,
      p4: 0,
      p8: 0,
      p9: 0,
      p9Generation: 0,
      p42: -1,
      bossSeen: false,
      dotGeneration: 0,
      rushStart: 0,
      rushAt: -1,
      rushEnabled: false,
    }),
    automatic: (state, api) => 'normal',
    comboTag: (state, api, key) =>
      key === 'normal' ? `Attack_${api.time - state.normalAt > 1 ? 1 : state.stage + 1}` : null,

    phase(state, api, key, phase) {
      if (key === 'normal' && phase === 'anticipation') {
        return {
          ...state,
          stage: (api.time - state.normalAt > 1 ? 1 : state.stage + 1) % 5,
          normalAt: api.time,
        };
      }

      return state;
    },

    cast(state, api, key) {
      if (key === 'rush') {
        return {
          ...state,
          rushStart: api.time,
          rushEnabled:
            has(11) && (state.rushAt < 0 || api.time - state.rushAt > api.parameter(15011011)),
        };
      }

      if (key.startsWith('skill')) {
        const p8 = api.buffs.count(api.actor, 15008011);
        api.buffs.remove(api.actor, 15008011);

        return { ...state, stage: 0, p4: 0, p8 };
      }

      if (key === 'ultimate') {
        api.emitProc?.('own-ultimate-start');
        return { ...state, stage: 0 };
      }

      return state;
    },

    custom(state, api, name) {
      if (name === 'laru-sweep' && has(4)) {
        api.buffs.add(api.actor, 15004011, api.actor);
        return { ...state, p4: api.buffs.count(api.actor, 15004011) };
      }

      if (name === 'laru-laser' && has(4)) {
        api.buffs.remove(api.actor, 15004011);
        if (state.p4 >= 3) {
          api.buffs.add(api.actor, 15004012, api.actor);
        }
      }

      if (name === 'ElectricGrid_Start' && has(1)) {
        api.area('AreaEffect_150_Main_Skill_P01_ElectricGrid', 'boss');
      }

      if (name === '150_Ultra_Attack') {
        api.area('AreaEffect_150_Ultra', api.actor, { x: 7, z: 0 });
        if (has(41)) {
          api.area('AreaEffect_150_Ultra_P41', api.actor, { x: 7, z: 0 });
        }
      }

      return state;
    },

    end(state, api, key) {
      if (key.startsWith('skill')) {
        api.buffs.remove(api.actor, 15004012);
        if (has(5)) {
          api.buffs.add(api.actor, 15005011, api.actor);
        }

        return { ...state, p4: 0, p8: 0 };
      }

      if (key === 'rush' && state.rushEnabled && api.time - state.rushStart >= 2 - 1e-9) {
        api.area('AreaEffect_150_Main_Skill_P11_Boom', api.actor, { x: 0, z: 0 });
        return { ...state, rushAt: api.time, rushEnabled: false };
      }

      return state;
    },

    attacked(state, api, tags) {
      if (has(8) && tags.includes(tagHash('Attack')) && api.hasBuffTag('boss', 'LightMark1')) {
        api.buffs.add(api.actor, 15008011, api.actor);
      }
      if (has(43) && tags.includes(tagHash('Ultra'))) {
        api.buffs.add(api.actor, 15043011, api.actor);
      }

      if (has(13) && !state.bossSeen) {
        api.buffs.add(api.actor, 15013011, api.actor);
        return { ...state, bossSeen: true };
      }

      return state;
    },

    beforeHit(state, api, tags) {
      const result: { id: number; count: number }[] = [];

      if (has(4) && tags.includes(tagHash('P04'))) {
        result.push({ id: 15004011, count: state.p4 });
      }
      if (has(7)) {
        result.push({ id: 15007001, count: api.buffs.count('boss', 15007011) });
      }
      if (has(8) && tags.includes(tagHash('Skill'))) {
        result.push({ id: 15008001, count: state.p8 });
      }
      if (has(10) && tags.includes(tagHash('P10_2'))) {
        result.push({ id: 15010001, count: api.buffs.count('boss', 15010011) });
      }
      if (has(42) && tags.includes(tagHash('Ultra_P42'))) {
        result.push({ id: 15042001, count: 1 });
      }

      return result;
    },

    afterHit(state, api, tags) {
      state = { ...state };

      if (has(2)) {
        if (tags.includes(tagHash('P02_Hurt_Trigger')) && api.buffs.count('boss', 15002011)) {
          api.hit(150310201, undefined, { buffIdsForTarget: [15002012] });
        }

        if (tags.includes(tagHash('P02_DoT_Trigger'))) {
          api.buffs.add('boss', 15002011, api.actor);
          state.dotGeneration++;
          api.schedule('dot-expire', api.buffDuration!(15002011) + 1 / 60, {
            generation: state.dotGeneration,
          });
        }
      }

      if (has(7) && tags.includes(tagHash('P07'))) {
        api.buffs.add('boss', 15007011, api.actor);
      }
      if (has(10) && tags.includes(tagHash('P10_1'))) {
        api.buffs.add('boss', 15010011, api.actor);
      }

      if (
        has(42) &&
        tags.includes(tagHash('Ultra_P42')) &&
        (state.p42 < 0 || api.time - state.p42 > api.parameter(15042012))
      ) {
        api.directSp(api.actor, api.parameter(15042011) * 10000);
        state.p42 = api.time;
      }

      return state;
    },

    event(state, api, name, data) {
      if (
        name === 'dot-expire' &&
        data.generation === state.dotGeneration &&
        !api.buffs.count('boss', 15002011)
      ) {
        boom(api);
      }

      if (name === 'electric-check' && api.buffs.count('boss', 15002012) >= 20) {
        boom(api);
        api.buffs.remove('boss', 15002011);
      }

      if (name === 'p9') {
        api.hit(150310901);
      }
      if (name === 'p9-reset' && data.generation === state.p9Generation) return { ...state, p9: 0 };

      return state;
    },

    partyHit(state, api, hit) {
      if (has(2) && hit.actor === api.actor && hit.tags.includes(tagHash('P02_Hurt_Trigger'))) {
        api.schedule('electric-check', 0);
      }
      return state;
    },

    mark: (tags) =>
      tags.includes(tagHash('LightMark_Trigger'))
        ? { element: 5, variant: 1, area: 'AreaEffect_150_LightTag_Boom' }
        : null,

    markTriggered(state, api, element, tags, source) {
      if (element !== 5 || source !== api.actor) return state;
      api.emitProc?.('own-light-mark-1');
      if (has(12) && tags.includes(tagHash('Skill'))) {
        api.buffs.add(api.actor, 15012011, api.actor);
      }

      if (has(9) && tags.includes(tagHash('P09')) && state.p9 < 3) {
        let generation = state.p9Generation;

        if (state.p9 === 0) {
          generation++;
          api.schedule('p9-reset', 1, { generation });
        }

        api.schedule('p9', 0.5);

        return { ...state, p9: state.p9 + 1, p9Generation: generation };
      }

      return state;
    },
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Get the hash of a character tag
 */
function tagHash(text: string) {
  return hash(`150_${text}`);
}
